// Dev-only review layer: pin comments to any element, send them to Claude,
// see them resolved. Injected on every page by ./integration.mjs under
// `astro dev` only; it never reaches a production build. API: ./vite-plugin.mjs.

const style = document.createElement("style");
style.textContent = `
  .rv-root {
    font-family: var(--sans);
    font-size: 14px;
    line-height: 1.45;
    color: var(--ink);
  }
  .rv-pins {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    z-index: 900;
  }
  .rv-pin {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 26px;
    height: 26px;
    border-radius: 50% 50% 50% 4px;
    border: 2px solid #fff;
    background: var(--accent);
    color: #fff;
    font: 600 12px/1 var(--sans);
    cursor: pointer;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
  }
  .rv-pin.rv-draft {
    background: #6b6f73;
  }
  .rv-pin.rv-resolved {
    background: #1f8a4c;
    opacity: 0.75;
  }
  .rv-bar {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 1000;
    display: flex;
    gap: 6px;
    padding: 6px;
    background: var(--paper);
    border: 1px solid var(--rule-strong);
    border-radius: 10px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.14);
  }
  .rv-btn {
    padding: 6px 11px;
    border: 1px solid var(--rule-strong);
    border-radius: 7px;
    background: var(--paper);
    color: var(--ink);
    font: 500 13px/1.2 var(--sans);
    cursor: pointer;
  }
  .rv-btn:hover {
    border-color: var(--accent);
  }
  .rv-primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .rv-primary[aria-pressed="true"] {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
  }
  [data-count] {
    display: inline-block;
    min-width: 1.4em;
    padding: 0 4px;
    border-radius: 9px;
    background: var(--paper-2);
    text-align: center;
  }
  .rv-commenting body,
  .rv-commenting body * {
    cursor: crosshair !important;
  }
  .rv-commenting .rv-root,
  .rv-commenting .rv-root * {
    cursor: default !important;
  }
  .rv-hover {
    position: fixed;
    z-index: 899;
    pointer-events: none;
    outline: 2px solid var(--accent);
    outline-offset: 2px;
    background: color-mix(in srgb, var(--accent) 8%, transparent);
    border-radius: 2px;
  }
  .rv-pop {
    position: fixed;
    z-index: 1001;
    width: min(340px, calc(100vw - 16px));
    padding: 12px;
    background: var(--paper);
    border: 1px solid var(--rule-strong);
    border-radius: 10px;
    box-shadow: 0 10px 32px rgb(0 0 0 / 0.18);
  }
  .rv-pop textarea {
    width: 100%;
    margin-top: 8px;
    padding: 8px;
    border: 1px solid var(--rule-strong);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: 14px/1.45 var(--sans);
    resize: vertical;
  }
  .rv-where {
    font: 12px/1.4 var(--mono);
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .rv-body {
    margin-top: 6px;
    white-space: pre-wrap;
  }
  .rv-res {
    margin-top: 8px;
    padding: 6px 8px;
    border-left: 3px solid #1f8a4c;
    background: color-mix(in srgb, #1f8a4c 8%, transparent);
    white-space: pre-wrap;
  }
  .rv-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    margin-top: 10px;
  }
  .rv-hint {
    margin-right: auto;
    font: 11px var(--mono);
    color: var(--muted);
  }
  .rv-panel {
    position: fixed;
    right: 16px;
    bottom: 66px;
    z-index: 1000;
    width: min(380px, calc(100vw - 32px));
    max-height: min(70vh, 560px);
    overflow: auto;
    padding: 12px;
    background: var(--paper);
    border: 1px solid var(--rule-strong);
    border-radius: 10px;
    box-shadow: 0 10px 32px rgb(0 0 0 / 0.18);
  }
  .rv-panel header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    font-size: 13px;
  }
  .rv-panel ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .rv-panel li {
    padding: 8px 0;
    border-top: 1px solid var(--rule);
  }
  .rv-panel li p {
    margin-top: 4px;
    white-space: pre-wrap;
  }
  .rv-chip {
    margin: 0 6px;
    padding: 1px 6px;
    border-radius: 9px;
    font: 11px var(--mono);
    background: var(--paper-2);
  }
  li.rv-open .rv-chip {
    color: var(--accent);
  }
  li.rv-resolved .rv-chip {
    color: #1f8a4c;
  }
  .rv-page {
    font: 11px var(--mono);
    color: var(--muted);
  }
  .rv-empty {
    color: var(--muted);
  }
`;
document.head.append(style);

const host = document.createElement("div");
host.innerHTML = `<div class="rv-root" data-review hidden>
  <div class="rv-pins" data-pins></div>
  <div class="rv-bar" role="toolbar" aria-label="Review comments">
    <button type="button" class="rv-btn rv-primary" data-mode aria-pressed="false">Comment</button>
    <button type="button" class="rv-btn" data-send hidden></button>
    <button type="button" class="rv-btn" data-list aria-expanded="false">Comments <span data-count>0</span></button>
  </div>
  <section class="rv-panel" data-panel hidden aria-label="All comments">
    <header>
      <strong>Review comments</strong>
      <label><input type="checkbox" data-show-resolved checked /> show resolved</label>
    </header>
    <ol data-items></ol>
  </section>
  <form class="rv-pop" data-compose hidden>
    <p class="rv-where" data-where></p>
    <textarea data-text rows="4" placeholder="What should change here?" aria-label="Comment"></textarea>
    <div class="rv-actions">
      <span class="rv-hint">⌘/Ctrl + Enter</span>
      <button type="button" class="rv-btn" data-cancel>Cancel</button>
      <button type="submit" class="rv-btn rv-primary">Save</button>
    </div>
  </form>
  <div class="rv-pop rv-view" data-view hidden></div>
  <div class="rv-hover" data-hover hidden></div>
</div>`;
document.body.append(host.firstElementChild);


  const root = document.querySelector("[data-review]");
  const $ = (s) => root.querySelector(s);
  const pins = $("[data-pins]"), panel = $("[data-panel]"), items = $("[data-items]");
  const modeBtn = $("[data-mode]"), sendBtn = $("[data-send]");
  const listBtn = $("[data-list]"), count = $("[data-count]");
  const compose = $("[data-compose]"), text = $("[data-text]");
  const where = $("[data-where]"), view = $("[data-view]"), hover = $("[data-hover]");
  const showResolved = $("[data-show-resolved]");
  root.hidden = false;

  const API = "/__review";
  const page = location.pathname;
  let comments = [];
  let commenting = false;
  let pending = null;
  let lastJson = "";

  // ---- anchoring: a stable selector for a meaningful element -------------
  const MEANINGFUL = "img, figure, .fig, h1, h2, h3, h4, p, li, a, button, summary, time, .linkrow, article, header, footer, section";
  const isOurs = (el) => !!el?.closest("[data-review]");

  function targetAt(el) {
    return el.closest(MEANINGFUL) ?? el;
  }
  function cssPath(el) {
    const parts = [];
    let cur = el;
    while (cur && cur !== document.body && cur.parentElement) {
      if (cur.id) {
        parts.unshift(`#${CSS.escape(cur.id)}`);
        break;
      }
      const tag = cur.tagName.toLowerCase();
      const same = [...cur.parentElement.children].filter((c) => c.tagName === cur.tagName);
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(cur) + 1})` : tag);
      cur = cur.parentElement;
    }
    return parts.join(" > ");
  }
  function anchorFor(el, x, y) {
    const r = el.getBoundingClientRect();
    const section = el.closest("section")?.querySelector("h1, h2")?.textContent?.trim() ?? document.title;
    return {
      selector: cssPath(el),
      fx: r.width ? Math.min(Math.max((x - r.left) / r.width, 0), 1) : 0,
      fy: r.height ? Math.min(Math.max((y - r.top) / r.height, 0), 1) : 0,
      text: (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 140),
      section,
      tag: el.tagName.toLowerCase(),
    };
  }
  function pointFor(a) {
    let el = null;
    try {
      el = document.querySelector(a.selector);
    } catch {}
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: r.left + scrollX + r.width * a.fx, y: r.top + scrollY + r.height * a.fy };
  }

  // ---- data ---------------------------------------------------------------
  async function refresh(force = false) {
    try {
      const res = await fetch(`${API}/comments`, { cache: "no-store" });
      const data = await res.json();
      const json = JSON.stringify(data.comments);
      if (!force && json === lastJson) return;
      lastJson = json;
      comments = data.comments;
      render();
    } catch {}
  }
  async function call(method, path, body) {
    await fetch(`${API}${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    await refresh(true);
  }

  // ---- rendering ----------------------------------------------------------
  const label = { draft: "draft", open: "sent to Claude", resolved: "resolved" };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function render() {
    const here = comments.filter((c) => c.page === page && (showResolved.checked || c.status !== "resolved"));
    pins.replaceChildren(
      ...here.flatMap((c) => {
        const p = pointFor(c.anchor);
        if (!p) return [];
        const b = document.createElement("button");
        b.type = "button";
        b.className = `rv-pin rv-${c.status}`;
        b.style.left = `${p.x}px`;
        b.style.top = `${p.y}px`;
        b.textContent = c.status === "resolved" ? "✓" : String(c.n);
        b.title = `#${c.n} · ${label[c.status]}`;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          openView(c, b);
        });
        return [b];
      }),
    );
    const drafts = comments.filter((c) => c.status === "draft").length;
    const open = comments.filter((c) => c.status === "open").length;
    sendBtn.hidden = drafts === 0;
    sendBtn.textContent = `Send ${drafts} to Claude`;
    count.textContent = String(comments.filter((c) => c.status !== "resolved").length);
    listBtn.title = `${drafts} draft · ${open} with Claude · ${comments.length - drafts - open} resolved`;
    items.innerHTML = comments
      .filter((c) => showResolved.checked || c.status !== "resolved")
      .map(
        (c) => `<li class="rv-${c.status}">
          <a href="${esc(c.page)}#rv-${c.n}" data-goto="${c.n}">#${c.n}</a>
          <span class="rv-chip">${label[c.status]}</span>
          <span class="rv-page">${esc(c.page)} · ${esc(c.anchor.section)}</span>
          <p>${esc(c.body)}</p>
          ${c.resolution ? `<p class="rv-res">Claude: ${esc(c.resolution)}</p>` : ""}
        </li>`,
      )
      .join("") || `<li class="rv-empty">No comments yet. Click “Comment”, then click anything on the page.</li>`;
  }

  function place(el, x, y) {
    el.hidden = false;
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(y + 14, innerHeight - h - 8))}px`;
  }

  function openView(c, pin) {
    const r = pin.getBoundingClientRect();
    view.innerHTML = `
      <p class="rv-where">#${c.n} · ${label[c.status]} · ${esc(c.anchor.section)}</p>
      <p class="rv-body">${esc(c.body)}</p>
      ${c.resolution ? `<p class="rv-res">Claude: ${esc(c.resolution)}</p>` : ""}
      <div class="rv-actions">
        ${c.status === "draft" ? `<button type="button" class="rv-btn" data-del>Delete</button>` : ""}
        ${c.status === "resolved" ? `<button type="button" class="rv-btn" data-reopen>Reopen</button>` : ""}
        <button type="button" class="rv-btn" data-close>Close</button>
      </div>`;
    view.querySelector("[data-del]")?.addEventListener("click", () => {
      view.hidden = true;
      call("DELETE", `/comments/${c.id}`);
    });
    view.querySelector("[data-reopen]")?.addEventListener("click", () => {
      view.hidden = true;
      call("POST", `/comments/${c.id}`, { action: "reopen" });
    });
    view.querySelector("[data-close]")?.addEventListener("click", () => (view.hidden = true));
    place(view, r.left, r.bottom);
  }

  // ---- comment mode -------------------------------------------------------
  function setMode(on) {
    commenting = on;
    modeBtn.setAttribute("aria-pressed", String(on));
    modeBtn.textContent = on ? "Click anything… (Esc)" : "Comment";
    document.documentElement.classList.toggle("rv-commenting", on);
    if (!on) hover.hidden = true;
  }
  modeBtn.addEventListener("click", () => setMode(!commenting));

  document.addEventListener("mousemove", (e) => {
    if (!commenting || isOurs(e.target)) return void (hover.hidden = true);
    const r = targetAt(e.target).getBoundingClientRect();
    Object.assign(hover.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    hover.hidden = false;
  });

  document.addEventListener(
    "click",
    (e) => {
      if (!commenting || isOurs(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      const el = targetAt(e.target);
      pending = anchorFor(el, e.clientX, e.clientY);
      setMode(false);
      where.textContent = `${pending.section} · <${pending.tag}>${pending.text ? ` “${pending.text.slice(0, 60)}${pending.text.length > 60 ? "…" : ""}”` : ""}`;
      text.value = "";
      place(compose, e.clientX, e.clientY);
      text.focus();
    },
    true,
  );

  compose.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pending || !text.value.trim()) return;
    const body = { page, anchor: pending, body: text.value, viewport: `${innerWidth}x${innerHeight}` };
    compose.hidden = true;
    pending = null;
    await call("POST", "/comments", body);
  });
  text.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) compose.requestSubmit();
  });
  $("[data-cancel]").addEventListener("click", () => {
    compose.hidden = true;
    pending = null;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    setMode(false);
    compose.hidden = true;
    view.hidden = true;
  });

  sendBtn.addEventListener("click", () => call("POST", "/send"));
  listBtn.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    listBtn.setAttribute("aria-expanded", String(!panel.hidden));
  });
  showResolved.addEventListener("change", () => render());
  items.addEventListener("click", (e) => {
    const n = e.target.closest("[data-goto]")?.dataset.goto;
    const c = comments.find((x) => String(x.n) === n);
    if (!c || c.page !== page) return; // other pages: follow the link
    e.preventDefault();
    const p = pointFor(c.anchor);
    if (p) scrollTo({ top: p.y - innerHeight / 3, behavior: "smooth" });
  });

  // Arriving from the panel on another page: /cv/#rv-3
  const jump = location.hash.match(/^#rv-(\d+)$/)?.[1];

  // Keep pins on their elements as the layout settles or changes.
  new ResizeObserver(() => render()).observe(document.body);
  addEventListener("load", () => render());
  document.addEventListener("toggle", () => render(), true); // <details> opening
  setInterval(refresh, 3000);
  refresh(true).then(() => {
    const c = jump && comments.find((x) => String(x.n) === jump);
    const p = c && pointFor(c.anchor);
    if (p) setTimeout(() => scrollTo({ top: p.y - innerHeight / 3 }), 300);
  });
