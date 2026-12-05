// Dev-only API behind the review overlay (src/components/ReviewOverlay.astro).
//   GET    /__review/comments        all comments
//   POST   /__review/comments        add a draft { page, anchor, body, viewport }
//   POST   /__review/send            mark every draft as sent to Claude
//   POST   /__review/comments/:id    { action: "reopen" } a resolved comment
//   DELETE /__review/comments/:id    delete a draft
// `apply: "serve"` keeps all of this out of production builds.
import { randomUUID } from "node:crypto";
import { load, update } from "./store.mjs";

const json = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(body));
};

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64_000) throw new Error("too large");
  }
  return raw ? JSON.parse(raw) : {};
}

const clip = (v, n) => String(v ?? "").slice(0, n);

export default function reviewComments() {
  return {
    name: "review-comments",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__review", async (req, res) => {
        try {
          const url = new URL(req.url, "http://x");
          const id = url.pathname.match(/^\/comments\/([\w-]+)$/)?.[1];

          if (req.method === "GET" && url.pathname === "/comments") return json(res, 200, await load());

          if (req.method === "POST" && url.pathname === "/comments") {
            const b = await readBody(req);
            if (!clip(b.body, 4000).trim()) return json(res, 400, { error: "empty comment" });
            const comment = await update((data) => {
              const c = {
                id: randomUUID(),
                n: data.comments.reduce((m, x) => Math.max(m, x.n), 0) + 1,
                page: clip(b.page, 200),
                anchor: {
                  selector: clip(b.anchor?.selector, 600),
                  fx: Number(b.anchor?.fx) || 0,
                  fy: Number(b.anchor?.fy) || 0,
                  text: clip(b.anchor?.text, 160),
                  section: clip(b.anchor?.section, 120),
                  tag: clip(b.anchor?.tag, 20),
                },
                body: clip(b.body, 4000).trim(),
                viewport: clip(b.viewport, 20),
                status: "draft",
                created: new Date().toISOString(),
              };
              data.comments.push(c);
              return c;
            });
            return json(res, 201, comment);
          }

          if (req.method === "POST" && url.pathname === "/send") {
            const sent = await update((data) => {
              const now = new Date().toISOString();
              const drafts = data.comments.filter((c) => c.status === "draft");
              for (const c of drafts) Object.assign(c, { status: "open", sentAt: now });
              return drafts.length;
            });
            return json(res, 200, { sent });
          }

          if (id && req.method === "DELETE") {
            const ok = await update((data) => {
              const i = data.comments.findIndex((c) => c.id === id && c.status === "draft");
              if (i >= 0) data.comments.splice(i, 1);
              return i >= 0;
            });
            return json(res, ok ? 200 : 404, { ok });
          }

          if (id && req.method === "POST") {
            const b = await readBody(req);
            const ok = await update((data) => {
              const c = data.comments.find((x) => x.id === id);
              if (!c || b.action !== "reopen" || c.status !== "resolved") return false;
              Object.assign(c, { status: "open", reopenedAt: new Date().toISOString() });
              return true;
            });
            return json(res, ok ? 200 : 404, { ok });
          }

          json(res, 404, { error: "not found" });
        } catch (e) {
          json(res, 500, { error: String(e.message || e) });
        }
      });
    },
  };
}
