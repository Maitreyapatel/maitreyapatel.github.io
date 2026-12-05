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

/**
 * Split trusted inline HTML (the output of inline()) into tokens for the hero's
 * masked text diffusion: every word becomes <span class="tok">, and long plain
 * words are cut into two sub-word pieces, the way a BPE tokenizer would.
 * Tags and whitespace are left untouched, so layout is identical either way.
 */
export function tokenize(html: string): string {
  return html
    .split(/(<[^>]+>)/)
    .map((part) =>
      part.startsWith("<")
        ? part
        : part.replace(/\S+/g, (w) => subwords(w).map((p) => `<span class="tok">${p}</span>`).join("")),
    )
    .join("");
}

const SKIP = new Set(["script", "style", "svg", "button", "textarea", "pre", "code", "template", "select"]);

/**
 * tokenize() for arbitrary rendered HTML (a whole home-page section). Each
 * text run is wrapped in one <span class="tr">, so a run that sits directly in
 * a flex or grid container stays a single item, and its words become .tok spans.
 * Text inside SKIP elements, comments and tag attributes is left alone.
 */
export function tokenizeHtml(html: string): string {
  let skipTag = "";
  let depth = 0;
  return html
    .split(/(<!--[\s\S]*?-->|<[^>]+>)/)
    .map((part) => {
      if (part.startsWith("<")) {
        const m = /^<(\/?)([a-zA-Z][\w-]*)/.exec(part);
        if (m) {
          const name = m[2].toLowerCase();
          const selfClosing = part.endsWith("/>");
          if (skipTag) {
            if (name === skipTag && !selfClosing) depth += m[1] ? -1 : 1;
            if (depth === 0) skipTag = "";
          } else if (!m[1] && !selfClosing && SKIP.has(name)) {
            skipTag = name;
            depth = 1;
          }
        }
        return part;
      }
      if (skipTag || !part.trim()) return part;
      const lead = /^\s*/.exec(part)![0];
      const trail = /\s*$/.exec(part)![0];
      const core = part.slice(lead.length, part.length - trail.length);
      return `${lead}<span class="tr">${tokenize(core)}</span>${trail}`;
    })
    .join("");
}

function subwords(word: string): string[] {
  if (!/^[A-Za-z]{8,}$/.test(word)) return [word];
  let h = 0;
  for (const c of word) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const cut = 3 + (h % (word.length - 5)); // both pieces keep at least 3 letters
  return [word.slice(0, cut), word.slice(cut)];
}

const MONTHS =["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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
