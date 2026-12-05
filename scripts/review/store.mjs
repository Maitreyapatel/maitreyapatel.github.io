// Review comments: one JSON file, shared by the dev-server API (the overlay
// in the browser) and the CLI (Claude). Writes are atomic (temp file + rename).
//
// A comment: { id, n, page, anchor: { selector, fx, fy, text, section, tag },
//              body, viewport, status, created, sentAt?, resolution?, resolvedAt? }
// status: "draft" (being collected) -> "open" (sent to Claude) -> "resolved".
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const FILE = join(ROOT, "review", "comments.json");

export async function load() {
  try {
    return JSON.parse(await readFile(FILE, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return { comments: [] };
    throw e;
  }
}

let queue = Promise.resolve();
/** Read-modify-write under a simple in-process lock. */
export function update(fn) {
  const run = queue.then(async () => {
    const data = await load();
    const result = await fn(data);
    await mkdir(dirname(FILE), { recursive: true });
    const tmp = `${FILE}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(data, null, 2) + "\n");
    await rename(tmp, FILE);
    return result;
  });
  queue = run.catch(() => {});
  return run;
}
