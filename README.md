# maitreyapatel.com

Source for [maitreyapatel.com](https://maitreyapatel.com): a static [Astro](https://astro.build) site with three pages (Home, Publications, CV). Pushing to `master` builds the site, tests it, and publishes it to the `gh-pages` branch.

## Everyday edits

All content lives in `src/data/`. You should rarely need to touch a component.

| To change… | Edit |
|---|---|
| Name, role, intro paragraphs, profile links, CV PDF | `src/data/profile.yaml` |
| "What I'm working on" | `src/data/now.yaml` |
| News | `src/data/news.yaml` (newest first) |
| Experience, education, honors, talks, service | `src/data/cv.yaml` |
| Publications | `src/data/papers.bib` |
| Research themes (home cards, publication filters) | `src/data/themes.yaml` |

### Add a paper

Append a BibTeX entry to `src/data/papers.bib`. Besides the usual fields (`title`, `author`, `booktitle`, `year`), the site understands:

```bibtex
  pdf      = {https://arxiv.org/abs/…},   % links: pdf, code, website, demo, data
  preview  = {mypaper.png},               % file in src/assets/papers/
  topic    = {control, eval},             % one or more theme keys from themes.yaml
  short    = {FlowChef},                  % name in theme lists (default: title before ":")
  featured = {3},                         % show on the home page, in this order
  summary  = {One plain-language line on why it matters.},
  venue    = {AAAI 2024},                 % optional label override
```

Mark equal contribution with `*` in the author name (`Patel *, Maitreya`). Venue labels are cleaned up automatically ("NeurIPS (Spotlight)" becomes "NeurIPS 2025" plus a Spotlight badge). The BibTeX that visitors copy is generated from the standard fields only.

### Add news

Add an item at the top of `src/data/news.yaml`. `text` supports `**bold**` and `[links](https://…)`. The home page shows the latest six; older items fold under "Earlier news".

### Drafts

Entries in `now.yaml` with `draft: true` appear in `npm run dev` (marked "draft") but never in a production build. Remove the flag once the entry is ready.

## Run locally

Requires Node 20.3+ (CI uses Node 22, see `.nvmrc`).

```sh
npm install
npm run dev        # http://localhost:4321
npm run build      # static output in dist/
npm test           # Playwright + axe checks against the build (run `npm run build` first)
```

## Design notes

- Type: Source Serif 4 (headings), Inter (text), IBM Plex Mono (dates, venues, notation), all self-hosted.
- One accent color. Colors are tokens in `src/styles/global.css`, with a dark theme that follows the OS setting.
- The diffusion theme lives in three places only:
  - `DenoiseFigure.astro`: the portrait is revealed once by running the forward process `x_t = √ᾱ_t·x₀ + √(1−ᾱ_t)·ε` (cosine schedule) in reverse. With reduced motion turned on, it is simply the photo.
  - `Hero.astro`: at the same time, the intro paragraphs run masked (discrete) diffusion, the language counterpart. Each word or sub-word token starts masked and is revealed once ᾱ_t passes its random threshold, on the portrait's clock (`diffusion:t` events): one `t`, two modalities. Tokens are split at build time (`tokenize()` in `src/lib/text.ts`), so the text is always in the HTML and nothing reflows.
  - `SectionHead.astro`: each section rule starts as scattered samples and settles into a line.
- Old al-folio URLs (`/services/`, `/news/`, `/projects/`, …) redirect via `astro.config.mjs`.

`drafts/` holds unpublished writing and is not part of the build.
