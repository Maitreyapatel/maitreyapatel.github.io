# maitreyapatel.com

Source for [maitreyapatel.com](https://maitreyapatel.com): a static [Astro](https://astro.build) site with three pages (Home, Publications, CV). Pushing to `master` builds the site, tests it, and publishes it to the `gh-pages` branch.

## Everyday edits

All content lives in `src/data/`. You should rarely need to touch a component.

| To change… | Edit |
|---|---|
| Name, role, intro paragraphs, profile links, CV PDF | `src/data/profile.yaml` |
| "What I'm working on": one panel per organization (e.g. all Adobe projects together), each project with an optional image (`src/assets/now/`) or clip (`public/media/`) | `src/data/now.yaml` |
| News | `src/data/news.yaml` (newest first) |
| Experience, education, honors, talks, service | `src/data/cv.yaml` |
| Publications | `src/data/papers.bib` |
| Research pipeline (stages, highlighted papers + one-line results, lead figure, publication filters) | `src/data/themes.yaml` |
| The "Representative" filter on /publications/ (paper keys) | `src/data/representative.yaml` |

### Add a paper

Append a BibTeX entry to `src/data/papers.bib`. Besides the usual fields (`title`, `author`, `booktitle`, `year`), the site understands:

```bibtex
  pdf      = {https://arxiv.org/abs/…},   % links: pdf, code, website, demo, data
  preview  = {mypaper.png},               % file in src/assets/papers/
  topic    = {posttrain, eval},           % one or more stage keys from themes.yaml
  short    = {FlowChef},                  % name in theme lists (default: title before ":")
  featured = {3},                         % listed first within its theme
  summary  = {One plain-language line on why it matters.},   % kept for reference
  venue    = {AAAI 2024},                 % optional label override
```

Mark equal contribution with `*` in the author name (`Patel *, Maitreya`). Venue labels are cleaned up automatically ("NeurIPS (Spotlight)" becomes "NeurIPS 2025" plus a Spotlight badge). The BibTeX that visitors copy is generated from the standard fields only.

### Add news

Add an item at the top of `src/data/news.yaml`. `text` supports `**bold**` and `[links](https://…)`. The home page shows the latest six; older items fold under "Earlier news".

### Drafts

Projects in `now.yaml` with `draft: true` appear in `npm run dev` (marked "draft") but never in a production build. Remove the flag once the entry is ready.

## Run locally

Requires Node 20.3+ (CI uses Node 22, see `.nvmrc`).

```sh
npm install
npm run dev        # http://localhost:4321
npm run build      # static output in dist/
npm test           # Playwright + axe checks against the build (run `npm run build` first)
```

## Review with comments

`npm run dev` adds a small comment bar to the bottom-right of every page (dev server only, never in a build):

1. Click **Comment**, then click anything on the page and type a note. A numbered pin marks the spot (Esc cancels).
2. Leave as many as you like; they stay drafts (grey) until you click **Send N to Claude** (blue).
3. Claude reads them with `node scripts/review/cli.mjs list`, makes the changes, and marks each one done with `node scripts/review/cli.mjs resolve <n> "what changed"`. Pins turn green and show the note; **Reopen** sends one back.

Comments are stored in `review/comments.json` (git-ignored). **Comments (N)** lists every comment across pages. Code: `scripts/review/`.

## Design notes

- Type: Source Serif 4 (headings), Inter (text), IBM Plex Mono (dates, venues, notation), all self-hosted.
- One accent color. Colors are tokens in `src/styles/global.css`, with a dark theme that follows the OS setting.
- The diffusion theme: the home page is *generated* rather than shown. The math is in `src/lib/diffusion.ts` (cosine schedule; Gaussian diffusion for images, masked diffusion for text):
  - `DenoiseFigure.astro` + `Hero.astro`: on load, the portrait runs `x_t = √ᾱ_t·x₀ + √(1−ᾱ_t)·ε` in reverse while the intro text unmasks on the same clock (`diffusion:t` events): one `t`, two modalities.
  - `Generate.astro` + `src/scripts/generate.ts`: every other home section is tokenized at build time, and each block (paragraph, list item, heading) is sampled once as it scrolls into view. Text unmasks, paper images denoise from noise, and section rules settle.
  - `SectionHead.astro`: the rule under each heading starts as scattered samples and settles into a line.
  - Words are always in the HTML; masks are drawn as backgrounds, so text, accessibility and layout are unaffected. With reduced motion or no JavaScript, the page is simply static.
- Old al-folio URLs (`/services/`, `/news/`, `/projects/`, …) redirect via `astro.config.mjs`.

`drafts/` holds unpublished writing and is not part of the build.
