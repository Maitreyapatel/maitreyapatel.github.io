#!/usr/bin/env node
// Claude's side of the review loop.
//   node scripts/review/cli.mjs list           comments sent to Claude (status "open")
//   node scripts/review/cli.mjs list --all     everything, including drafts and resolved
//   node scripts/review/cli.mjs resolve <n> "what changed"
//   node scripts/review/cli.mjs watch          print each newly sent comment as it arrives
import { load, update, FILE } from "./store.mjs";

const [cmd = "list", ...args] = process.argv.slice(2);

const show = (c) =>
  [
    `#${c.n} [${c.status}] ${c.page}  ·  ${c.anchor.section || "(no section)"}  ·  <${c.anchor.tag}> ${c.anchor.selector}`,
    c.anchor.text ? `    on: "${c.anchor.text}"` : null,
    `    ${c.body.replace(/\n/g, "\n    ")}`,
    c.resolution ? `    -> ${c.resolution}` : null,
  ]
    .filter(Boolean)
    .join("\n");

if (cmd === "list") {
  const { comments } = await load();
  const rows = args.includes("--all") ? comments : comments.filter((c) => c.status === "open");
  console.log(rows.length ? rows.map(show).join("\n\n") : `No ${args.includes("--all") ? "" : "open "}comments (${FILE}).`);
} else if (cmd === "resolve") {
  const n = Number(args[0]);
  const note = args.slice(1).join(" ").trim();
  if (!n || !note) throw new Error('usage: resolve <n> "what changed"');
  const c = await update((data) => {
    const c = data.comments.find((x) => x.n === n);
    if (!c) throw new Error(`no comment #${n}`);
    Object.assign(c, { status: "resolved", resolution: note, resolvedAt: new Date().toISOString() });
    return c;
  });
  console.log(show(c));
} else if (cmd === "watch") {
  const seen = new Set((await load()).comments.filter((c) => c.status === "open").map((c) => `${c.id}:${c.sentAt}:${c.reopenedAt ?? ""}`));
  const pending = (await load()).comments.filter((c) => c.status === "open");
  if (pending.length) console.log(`${pending.length} comment(s) already waiting: ${pending.map((c) => `#${c.n}`).join(", ")}`);
  setInterval(async () => {
    try {
      const fresh = (await load()).comments.filter((c) => c.status === "open" && !seen.has(`${c.id}:${c.sentAt}:${c.reopenedAt ?? ""}`));
      for (const c of fresh) seen.add(`${c.id}:${c.sentAt}:${c.reopenedAt ?? ""}`);
      if (fresh.length) console.log(`New from review: ${fresh.map((c) => `#${c.n} (${c.page}) ${c.body.slice(0, 80).replace(/\n/g, " ")}`).join(" | ")}`);
    } catch {
      /* file mid-write; try again next tick */
    }
  }, 1500);
} else {
  console.error(`unknown command "${cmd}"`);
  process.exit(1);
}
