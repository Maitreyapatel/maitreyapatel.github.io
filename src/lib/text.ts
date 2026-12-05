const ESC: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** Tiny inline formatter for data files: **bold** and [text](url) only. */
export function inline(src: string): string {
  return escapeHtml(src.trim())
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => `<a href="${href}">${text}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** YAML parses bare dates into Date objects; accept both forms. */
export function monthYear(d: string | Date): { label: string; iso: string } {
  const date = d instanceof Date ? d : new Date(`${d}T00:00:00Z`);
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  return { label: `${MONTHS[m]} ${y}`, iso: `${y}-${String(m + 1).padStart(2, "0")}` };
}

/** Deterministic PRNG (mulberry32), shared by build-time ornaments. */
export function randomSource(seed: number) {
  return () => {
    let v = (seed += 0x6d2b79f5);
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}
