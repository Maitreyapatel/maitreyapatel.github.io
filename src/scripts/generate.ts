/*
 * "Generated as you scroll." Every block inside a [data-gen] region (a
 * paragraph, list item, heading...) is sampled once, when it first scrolls
 * into view:
 *   - its tokens resolve by masked diffusion (token i shows once ᾱ_t >= u_i),
 *   - its images run Gaussian diffusion from pure noise (x_t, cosine schedule),
 *   - a section heading's dotted rule settles from scattered samples.
 * Blocks visible on load wait for the hero to finish, then cascade.
 * Nothing here runs with reduced motion; any failure just shows the content.
 */
import { alphaBar, gaussians, GaussianCanvas } from "../lib/diffusion";
import { randomSource } from "../lib/text";

const DURATION = 1000; // per block
const STAGGER = 35; // between blocks that enter together (top to bottom)
const MAX_STAGGER = 300;
const BLOCK = "p, li, h2, h3, h4, summary, figcaption, dt, dd, blockquote";

interface Unit {
  el: Element;
  toks: HTMLElement[];
  u: number[];
  frames: ((t: number) => void)[];
  done: (() => void)[];
  ready?: () => Promise<void>; // e.g. wait for an image to decode
  start?: number;
}

export function initGenerate() {
  const regions = [...document.querySelectorAll<HTMLElement>("[data-gen]")];
  const live = () => regions.forEach((r) => r.classList.add("gen-live"));
  if (!regions.length) return;
  if (!document.documentElement.classList.contains("motion-ok") || !("IntersectionObserver" in window)) return live();

  const rand = randomSource(2026);
  const units = new Map<Element, Unit>();
  const unitFor = (el: Element) => {
    let unit = units.get(el);
    if (!unit) units.set(el, (unit = { el, toks: [], u: [], frames: [], done: [] }));
    return unit;
  };

  for (const region of regions) {
    // Text: group tokens by their nearest block, all masked to start.
    for (const tok of region.querySelectorAll<HTMLElement>(".tok")) {
      const block = tok.closest(BLOCK);
      const unit = unitFor(block && region.contains(block) ? block : region);
      unit.toks.push(tok);
      unit.u.push(rand());
      tok.classList.add("m");
    }

    // Section rules: dots start scattered and settle onto their resting place.
    region.querySelectorAll<HTMLElement>(".section-head").forEach((head, h) => {
      const heading = head.querySelector("h2, h3");
      const dots = [...head.querySelectorAll<SVGCircleElement>("circle")];
      const line = head.querySelector<HTMLElement>(".line");
      if (!heading || !dots.length) return;
      const rest = dots.map((d) => Number(d.getAttribute("cy")));
      const kick = gaussians(dots.length, 77 + h);
      const set = (t: number) => {
        const s = Math.sqrt(1 - alphaBar(t));
        dots.forEach((d, i) => d.setAttribute("cy", Math.max(0.6, Math.min(11.4, rest[i] + kick[i] * 3.2 * s)).toFixed(2)));
        if (line) line.style.transform = `scaleX(${alphaBar(t).toFixed(3)})`;
      };
      set(1);
      const unit = unitFor(heading);
      unit.frames.push(set);
      unit.done.push(() => line?.style.removeProperty("transform"));
    });

    // Images: a canvas of pure noise over each image until its block is sampled.
    region.querySelectorAll<HTMLImageElement>("img").forEach((img, k) => {
      const box = img.parentElement;
      if (!box) return;
      try {
        const r = { width: box.clientWidth, height: box.clientHeight }; // padding box, where the canvas sits
        if (!r.width || !r.height) return;
        const canvas = document.createElement("canvas");
        canvas.className = "gen-noise";
        canvas.setAttribute("aria-hidden", "true");
        const gc = new GaussianCanvas(canvas, r.width, r.height, 9001 + k, 480);
        gc.draw(1);
        box.classList.add("gen-box");
        box.append(canvas);
        const unit = unitFor(box);
        unit.ready = async () => {
          img.loading = "eager";
          await img.decode();
          gc.capture((ctx, w, h) => paintBox(ctx, w, h, box, img));
        };
        unit.frames.push((t) => gc.draw(t));
        unit.done.push(() => {
          canvas.classList.add("is-done");
          setTimeout(() => canvas.remove(), 500);
        });
      } catch {
        /* leave the image as it is */
      }
    });
  }
  live();

  // Animation loop over every block currently being sampled.
  const active = new Set<Unit>();
  let raf = 0;
  const tick = (now: number) => {
    for (const unit of active) {
      if (unit.start === undefined || now < unit.start) continue;
      const p = Math.min((now - unit.start) / DURATION, 1);
      // Ease-out in t: most of the block resolves early, so the fully masked
      // state is brief and never reads as a loading skeleton.
      const t = (1 - p) ** 2;
      const ab = alphaBar(t);
      unit.toks.forEach((tok, i) => tok.classList.toggle("m", unit.u[i] > ab));
      unit.frames.forEach((fn) => fn(t));
      if (p >= 1) {
        active.delete(unit);
        unit.done.forEach((fn) => fn());
      }
    }
    raf = active.size ? requestAnimationFrame(tick) : 0;
  };
  const begin = (batch: Unit[]) => {
    const now = performance.now();
    batch.forEach((unit, i) => {
      const go = () => {
        unit.start = Math.max(performance.now(), now + Math.min(i * STAGGER, MAX_STAGGER));
        active.add(unit);
        if (!raf) raf = requestAnimationFrame(tick);
      };
      if (unit.ready) unit.ready().then(go, () => finish(unit));
      else go();
    });
  };
  const finish = (unit: Unit) => {
    unit.toks.forEach((tok) => tok.classList.remove("m"));
    unit.frames.forEach((fn) => fn(0));
    unit.done.forEach((fn) => fn());
  };

  // Hold blocks that are visible on load until the hero's own denoising ends.
  let heroBusy = !!document.querySelector("[data-denoise]:not(.is-done):not(.is-static)");
  let queued: Unit[] = [];
  const release = () => {
    if (!heroBusy) return;
    heroBusy = false;
    begin(queued);
    queued = [];
  };
  window.addEventListener("diffusion:t", (e) => {
    if ((e as CustomEvent<{ t: number }>).detail.t === 0) release();
  });
  setTimeout(release, 2600);

  const io = new IntersectionObserver(
    (entries) => {
      const batch: Unit[] = [];
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        io.unobserve(entry.target);
        const unit = units.get(entry.target);
        if (unit) batch.push(unit);
      }
      // Cascade in reading order, whatever order the observer reported them in.
      batch.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      if (heroBusy) queued.push(...batch);
      else begin(batch);
    },
    { rootMargin: "0px 0px -4% 0px" },
  );
  units.forEach((_, el) => io.observe(el));
}

/** Draw a box (background + its object-fit: contain image) as it appears on screen. */
function paintBox(ctx: CanvasRenderingContext2D, w: number, h: number, box: HTMLElement, img: HTMLImageElement) {
  const b = box.getBoundingClientRect();
  const i = img.getBoundingClientRect();
  const left = b.left + box.clientLeft;
  const top = b.top + box.clientTop;
  const sx = w / box.clientWidth;
  const sy = h / box.clientHeight;
  ctx.fillStyle = getComputedStyle(box).backgroundColor || "#fff";
  ctx.fillRect(0, 0, w, h);
  const ratio = Math.min(i.width / img.naturalWidth, i.height / img.naturalHeight);
  const dw = img.naturalWidth * ratio;
  const dh = img.naturalHeight * ratio;
  const dx = i.left - left + (i.width - dw) / 2;
  const dy = i.top - top + (i.height - dh) / 2;
  ctx.drawImage(img, dx * sx, dy * sy, dw * sx, dh * sy);
}
