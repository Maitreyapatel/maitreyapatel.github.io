import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

const PAGES = ["/", "/publications/", "/cv/"];
const bibKeys = [...readFileSync("src/data/papers.bib", "utf8").matchAll(/^@\w+\{([^,]+),/gm)].map((m) => m[1]);

function trackErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("response", (r) => {
    if (r.status() >= 400 && new URL(r.url()).hostname === "127.0.0.1") errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
}

// Let the hero finish and scroll every generated block into view, so checks
// see the page at rest. (Blocks inside a closed <details> stay masked until opened.)
async function settle(page) {
  if (await page.locator("[data-denoise]").count())
    await expect(page.locator("[data-denoise]")).toHaveClass(/is-done|is-static/, { timeout: 5000 });
  if (await page.locator("[data-gen]").count()) {
    const height = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < height; y += 400) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(60);
    }
  }
  await expect(page.locator(".tok.m:visible")).toHaveCount(0, { timeout: 5000 });
  await expect(page.locator(".gen-noise")).toHaveCount(0, { timeout: 5000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
}

async function loadLazyImages(page) {
  await page.evaluate(async () => {
    for (const img of document.querySelectorAll("img")) {
      img.loading = "eager";
      if (!img.complete) await new Promise((r) => img.addEventListener("load", r, { once: true }));
    }
  });
}

for (const path of PAGES) {
  test(`${path} renders without errors, broken images or a11y violations`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await settle(page);
    await loadLazyImages(page);
    const broken = await page.evaluate(() =>
      [...document.images].filter((i) => !i.naturalWidth).map((i) => i.currentSrc),
    );
    expect(broken).toEqual([]);
    const links = await page.evaluate(() => [...document.querySelectorAll("a")].filter((a) => !a.getAttribute("href")).length);
    expect(links).toBe(0);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const serious = axe.violations.filter((v) => ["serious", "critical"].includes(v.impact));
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test(`${path} has no horizontal overflow on a 320px phone`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test.describe("dark theme", () => {
  test.use({ colorScheme: "dark" });
  test("home page has no contrast violations in dark mode", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const axe = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
    expect(axe.violations.map((v) => v.nodes.map((n) => n.target).join(" | "))).toEqual([]);
  });
});

test.describe("denoising portrait", () => {
  test("plays once, ends at t = 0, and replays on click", async ({ page }) => {
    await page.goto("/");
    const fig = page.locator("[data-denoise]");
    await expect(fig).toHaveClass(/is-playing/);
    await expect(fig).toHaveClass(/is-done/, { timeout: 5000 });
    await expect(fig.locator("[data-t]")).toHaveText("0.00");
    await expect(fig.locator("img")).toBeVisible();
    await page.getByRole("button", { name: "Replay the denoising animation" }).click();
    await expect(fig).toHaveClass(/is-playing/);
    await expect(fig).toHaveClass(/is-done/, { timeout: 5000 });
  });

  test("the pitch text denoises on the same clock and leaves the text intact", async ({ page }) => {
    await page.goto("/");
    const pitch = page.locator("[data-textdiffuse]");
    const plain = await pitch.evaluate((el) => el.textContent.replace(/\s+/g, " ").trim());
    const masked = page.locator("[data-textdiffuse] .tok.m");
    await expect(page.locator("[data-denoise]")).toHaveClass(/is-done/, { timeout: 5000 });
    await expect(masked).toHaveCount(0);
    await page.getByRole("button", { name: "Replay the denoising animation" }).click();
    // Early in the replay most tokens are masked; by the end none are.
    await expect.poll(() => masked.count()).toBeGreaterThan(20);
    await expect(page.locator("[data-denoise]")).toHaveClass(/is-done/, { timeout: 5000 });
    await expect(masked).toHaveCount(0);
    await expect(pitch).toBeVisible();
    expect(await pitch.evaluate((el) => el.textContent.replace(/\s+/g, " ").trim())).toBe(plain);
    expect(plain).toContain("unified generative models");
  });

  test("home blocks are generated as they scroll into view", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-denoise]")).toHaveClass(/is-done/, { timeout: 5000 });
    const exp = page.locator("[data-gen]", { has: page.locator("#research") });
    // Below the fold: masked, and paper images are still noise.
    expect(await exp.locator(".tok.m").count()).toBeGreaterThan(20);
    expect(await page.locator(".gen-noise").count()).toBeGreaterThan(0);
    const before = await exp.evaluate((el) => el.textContent.replace(/\s+/g, " ").trim());
    await page.locator("#research").scrollIntoViewIfNeeded();
    await expect(page.locator("#research .tok.m")).toHaveCount(0, { timeout: 3000 });
    // Generating never changes the words themselves.
    expect(await exp.evaluate((el) => el.textContent.replace(/\s+/g, " ").trim())).toBe(before);
    await settle(page);
  });

  test("does not animate with reduced motion", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    const fig = page.locator("[data-denoise]");
    await expect(fig).toHaveClass(/is-static/);
    await expect(page.locator("html")).not.toHaveClass(/motion-ok/);
    await expect(fig.locator("canvas")).toBeHidden();
    await expect(fig.locator("img")).toBeVisible();
    await expect(page.locator("[data-textdiffuse]")).toBeVisible();
    await expect(page.locator("[data-textdiffuse]")).not.toHaveClass(/td-live/);
    await expect(page.locator(".tok.m")).toHaveCount(0);
    await expect(page.locator(".gen-noise")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Previous research papers", exact: true })).toBeVisible();
    await context.close();
  });
});

test.describe("publications", () => {
  test("lists every entry in papers.bib", async ({ page }) => {
    await page.goto("/publications/");
    for (const key of bibKeys) await expect(page.locator(`[id="${key}"]`)).toHaveCount(1);
  });

  test("topic filters show only matching papers", async ({ page }) => {
    await page.goto("/publications/");
    const all = await page.locator(".pub").count();
    await page.getByRole("button", { name: /^Speech/ }).click();
    await expect(page.getByRole("button", { name: /^Speech/ })).toHaveAttribute("aria-pressed", "true");
    const visible = page.locator(".pub:visible");
    await expect(visible).toHaveCount(5);
    for (const topics of await visible.evaluateAll((els) => els.map((e) => e.dataset.topics))) expect(topics.split(" ")).toContain("speech");
    await page.getByRole("button", { name: /^All/ }).click();
    await expect(page.locator(".pub:visible")).toHaveCount(all);
  });

  test("Representative filter shows the papers in representative.yaml", async ({ page }) => {
    const keys = [...readFileSync("src/data/representative.yaml", "utf8").matchAll(/^\s+-\s+(\S+)/gm)].map((m) => m[1]);
    await page.goto("/publications/?theme=representative");
    await expect(page.getByRole("button", { name: /^Representative/ })).toHaveAttribute("aria-pressed", "true");
    const ids = await page.locator(".pub:visible").evaluateAll((els) => els.map((e) => e.id));
    expect(ids.sort()).toEqual([...keys].sort());
  });

  test("home lifecycle stages deep-link to a filtered list", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    await page.locator("#stage-eval").getByRole("link", { name: /more/ }).click();
    await expect(page).toHaveURL(/\/publications\/\?theme=eval$/);
    await expect(page.getByRole("button", { name: /^Evaluation/ })).toHaveAttribute("aria-pressed", "true");
    const visible = page.locator(".pub:visible");
    const n = Number(await page.getByRole("button", { name: /^Evaluation/ }).locator(".n").textContent());
    await expect(visible).toHaveCount(n);
    for (const topics of await visible.evaluateAll((els) => els.map((e) => e.dataset.topics))) expect(topics.split(" ")).toContain("eval");
    // Every paper on the home page points at an entry that exists.
    await page.goto("/");
    const hrefs = await page.locator("main a[href^='/publications/#']").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(hrefs.length).toBeGreaterThan(10);
    for (const href of hrefs) expect(bibKeys).toContain(href.split("#")[1]);
  });

  test("BibTeX copies a clean entry", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/publications/");
    const entry = page.locator('[id="patel2024flowchef"]');
    await entry.getByText("BibTeX", { exact: true }).click();
    await entry.getByRole("button", { name: "Copy" }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain("@inproceedings{patel2024flowchef,");
    expect(text).toContain("International Conference on Computer Vision");
    expect(text).not.toMatch(/preview|selected|summary|featured|topic|short/);
  });
});

test("production home has no drafts, TODOs or empty media slots", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".slot")).toHaveCount(0);
  await expect(page.locator(".draft-badge")).toHaveCount(0);
  expect(await page.content()).not.toMatch(/TODO|LayerGen/);
  await expect(page.locator("article.project")).not.toHaveCount(0);
});

test("old al-folio URLs redirect", async ({ page }) => {
  await page.goto("/services/");
  await expect(page).toHaveURL(/\/cv\/#service$/);
  await expect(page.getByRole("heading", { name: "Service" })).toBeVisible();
});

test("CV PDF link resolves", async ({ request }) => {
  const res = await request.get("/assets/pdf/Maitreya_June25.pdf");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("pdf");
});
