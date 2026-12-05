import type { ImageMetadata } from "astro";
import raw from "../data/papers.bib?raw";
import themeData from "../data/themes.yaml";
import { inline } from "./text";

/*
 * papers.bib is the single source of truth for publications.
 * Standard fields: title, author, booktitle/journal, year, pages, organization.
 * Site fields: pdf, code, website, demo, data (links); preview (file in
 * src/assets/papers/); featured (home-page order); summary (one plain-language
 * line); topic (one or more lifecycle-stage keys from themes.yaml, comma-separated);
 * short (name used in lists, default: the title before its colon); venue
 * (label override).
 */

export interface Author {
  name: string;
  self: boolean;
  equal: boolean;
}

export interface Paper {
  key: string;
  type: string;
  title: string;
  authors: Author[];
  hasEqual: boolean;
  venue: string; // "NeurIPS"
  label: string; // "NeurIPS 2025"
  badge?: string; // "Spotlight"
  year: number;
  topics: string[];
  short: string; // "FlowChef"
  links: { label: string; href: string }[];
  href?: string; // primary link for the title
  preview?: ImageMetadata;
  summary?: string;
  abstract?: string;
  featured?: number;
  bibtex: string;
}

export interface Theme {
  key: string;
  label: string;
  title: string;
  need?: string;
  work: string;
  keywords?: string[];
  earlier?: boolean;
}
export const THEMES: Theme[] = themeData.themes;
export const THEMES_INTRO: string = themeData.intro;

const SELF = { first: "Maitreya", last: "Patel" };

const previews = import.meta.glob<{ default: ImageMetadata }>(
  "../assets/papers/*.{png,jpg,jpeg,webp}",
  { eager: true },
);
const previewFor = (file?: string) =>
  file ? previews[`../assets/papers/${file}`]?.default : undefined;

/* ---------- parsing ---------- */

type Fields = Record<string, string>;
interface RawEntry {
  type: string;
  key: string;
  fields: Fields;
}

function readValue(src: string, i: number): [string, number] {
  if (src[i] === "{") {
    let depth = 0;
    const start = i + 1;
    for (; i < src.length; i++) {
      if (src[i] === "\\") { i++; continue; }
      if (src[i] === "{") depth++;
      else if (src[i] === "}" && --depth === 0) return [src.slice(start, i), i + 1];
    }
    throw new Error("papers.bib: unbalanced braces");
  }
  if (src[i] === '"') {
    const end = src.indexOf('"', i + 1);
    return [src.slice(i + 1, end), end + 1];
  }
  const m = /^[^,}\s]+/.exec(src.slice(i));
  if (!m) throw new Error(`papers.bib: bad value near "${src.slice(i, i + 30)}"`);
  return [m[0], i + m[0].length];
}

export function parseBib(src: string): RawEntry[] {
  const out: RawEntry[] = [];
  const head = /@(\w+)\s*\{\s*([^,\s]+)\s*,/g;
  let m: RegExpExecArray | null;
  while ((m = head.exec(src))) {
    const fields: Fields = {};
    let i = head.lastIndex;
    for (;;) {
      while (/[\s,]/.test(src[i])) i++;
      if (src[i] === "}") break;
      const name = /^[\w-]+/.exec(src.slice(i));
      if (!name) throw new Error(`papers.bib: bad field in ${m[2]}`);
      i += name[0].length;
      while (/\s/.test(src[i])) i++;
      if (src[i] !== "=") throw new Error(`papers.bib: expected = in ${m[2]}`);
      i++;
      while (/\s/.test(src[i])) i++;
      const [value, next] = readValue(src, i);
      fields[name[0].toLowerCase()] = value.replace(/\s+/g, " ").trim();
      i = next;
    }
    head.lastIndex = i + 1;
    out.push({ type: m[1].toLowerCase(), key: m[2], fields });
  }
  return out;
}

/* ---------- normalising ---------- */

export function cleanTex(s = ""): string {
  return s
    .replace(/\\textit\{([^}]*)\}|\\emph\{([^}]*)\}|\\textbf\{([^}]*)\}/g, (_, a, b, c) => a ?? b ?? c)
    .replace(/``/g, "“")
    .replace(/''/g, "”")
    .replace(/\\&/g, "&")
    .replace(/~/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseAuthors(s: string): Author[] {
  return s.split(/\s+and\s+/).map((a) => {
    const equal = a.includes("*");
    const clean = cleanTex(a.replace(/\*/g, ""));
    if (clean === "others") return { name: "et al.", self: false, equal: false };
    const [last, first] = clean.includes(",")
      ? clean.split(",").map((p) => p.trim())
      : [clean.split(" ").pop()!, clean.split(" ").slice(0, -1).join(" ")];
    const name = first ? `${first} ${last}` : last;
    return { name, equal, self: last === SELF.last && first === SELF.first };
  });
}

function parseVenue(f: Fields): { venue: string; badge?: string } {
  let v = cleanTex(f.booktitle || f.journal || "").replace(/\s*--\s*$/, "").trim();
  let badge: string | undefined;
  if (/\(Spotlight\)/i.test(v)) badge = "Spotlight";
  if (/\(Oral\)/i.test(v)) badge = "Oral";
  const findings = /findings/i.test(v);
  v = v
    .replace(/\((Spotlight|Oral|Main Conference|findings)\)/gi, "")
    .replace(/,?\s*Main Conference/i, "")
    .trim();
  const abbr = /\(([^)]+)\)\s*$/.exec(v);
  if (abbr) v = abbr[1];
  if (/^arxiv/i.test(v)) v = "arXiv";
  if (findings) v = `${v} Findings`;
  return { venue: v, badge };
}

const LINKS: [string, string][] = [
  ["pdf", "Paper"],
  ["code", "Code"],
  ["website", "Project"],
  ["demo", "Demo"],
  ["data", "Data"],
];

const VENUE_FULL: Record<string, string> = {
  CVPR: "Proceedings of the IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR)",
  "CVPR Workshops": "Proceedings of the IEEE/CVF Conference on Computer Vision and Pattern Recognition Workshops (CVPRW)",
  ICCV: "Proceedings of the IEEE/CVF International Conference on Computer Vision (ICCV)",
  NeurIPS: "Advances in Neural Information Processing Systems (NeurIPS)",
  ICLR: "International Conference on Learning Representations (ICLR)",
  EMNLP: "Proceedings of the Conference on Empirical Methods in Natural Language Processing (EMNLP)",
  "EMNLP Findings": "Findings of the Association for Computational Linguistics: EMNLP",
  AAAI: "Proceedings of the AAAI Conference on Artificial Intelligence (AAAI)",
};

function toBibtex(e: RawEntry, venue: string): string {
  const f = e.fields;
  const arxivId = /arxiv\.org\/(?:abs|pdf)\/([\d.]+)/.exec(f.pdf || "")?.[1];
  const isArxiv = venue === "arXiv";
  const isJournal = venue === "TMLR";
  const type = isArxiv || isJournal ? "article" : "inproceedings";
  const out: [string, string][] = [
    ["title", f.title],
    ["author", f.author.replace(/\s*\*\s*/g, "")],
  ];
  if (isArxiv) out.push(["journal", `arXiv preprint${arxivId ? ` arXiv:${arxivId}` : ""}`]);
  else if (isJournal) out.push(["journal", "Transactions on Machine Learning Research"]);
  else out.push(["booktitle", VENUE_FULL[venue] ?? cleanTex(f.booktitle || f.journal || "").replace(/\s*--\s*$/, "")]);
  out.push(["year", f.year]);
  if (f.pages) out.push(["pages", f.pages]);
  if (f.organization) out.push(["organization", f.organization]);
  const body = out.map(([k, v]) => `  ${k.padEnd(9)} = {${v}}`).join(",\n");
  return `@${type}{${e.key},\n${body}\n}`;
}

function toPaper(e: RawEntry): Paper {
  const f = e.fields;
  const { venue, badge } = parseVenue(f);
  const year = Number(f.year);
  const authors = parseAuthors(f.author);
  const links = LINKS.filter(([k]) => f[k]).map(([k, label]) => ({ label, href: f[k] }));
  const topics = (f.topic || "").split(",").map((t) => t.trim()).filter(Boolean);
  if (!topics.length) throw new Error(`papers.bib: ${e.key} needs a topic (a theme key from themes.yaml)`);
  for (const t of topics)
    if (!THEMES.some((th) => th.key === t)) throw new Error(`papers.bib: unknown topic "${t}" in ${e.key}`);
  const title = cleanTex(f.title);
  const preview = previewFor(f.preview);
  if (f.preview && !preview) throw new Error(`papers.bib: preview "${f.preview}" not found for ${e.key}`);
  return {
    key: e.key,
    type: e.type,
    title,
    short: f.short ? cleanTex(f.short) : title.split(":")[0].trim(),
    authors,
    hasEqual: authors.some((a) => a.equal),
    venue,
    label: f.venue ? cleanTex(f.venue) : `${venue} ${year}`,
    badge,
    year,
    topics,
    links,
    href: f.website || f.pdf || f.code,
    preview,
    summary: f.summary ? cleanTex(f.summary) : undefined,
    abstract: f.abstract ? cleanTex(f.abstract) : undefined,
    featured: f.featured ? Number(f.featured) : undefined,
    bibtex: toBibtex(e, venue),
  };
}

export const papers: Paper[] = parseBib(raw)
  .map(toPaper)
  .sort((a, b) => b.year - a.year);

export const featured = papers
  .filter((p) => p.featured)
  .sort((a, b) => a.featured! - b.featured!);

/**
 * Inline formatter for theme text: inline() plus `@key` citations, rendered as
 * the paper's short name (linked to its entry on /publications/) and venue.
 */
export function cite(src: string): string {
  return inline(src).replace(/@([A-Za-z][\w-]*\d{4}[\w-]*)/g, (_, key: string) => {
    const p = papers.find((x) => x.key === key);
    if (!p) throw new Error(`themes.yaml: unknown paper @${key}`);
    const badge = p.badge ? `, <span class="cite-badge">${p.badge}</span>` : "";
    return `<a class="cite" href="/publications/#${p.key}">${p.short}</a> <span class="cite-venue">(${p.label}${badge})</span>`;
  });
}

/** Papers in a theme: home-page highlights first, then newest. */
export const papersIn = (key: string): Paper[] =>
  papers
    .filter((p) => p.topics.includes(key))
    .sort((a, b) => (a.featured ?? 99) - (b.featured ?? 99) || b.year - a.year);

export const byYear = (): [number, Paper[]][] => {
  const groups = new Map<number, Paper[]>();
  for (const p of papers) groups.set(p.year, [...(groups.get(p.year) ?? []), p]);
  return [...groups.entries()].sort((a, b) => b[0] - a[0]);
};
