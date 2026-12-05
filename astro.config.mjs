import { defineConfig } from "astro/config";
import yaml from "@rollup/plugin-yaml";
import review from "./scripts/review/integration.mjs";

export default defineConfig({
  site: "https://maitreyapatel.com",
  trailingSlash: "ignore",
  devToolbar: { enabled: false }, // the review bar lives bottom-right instead
  build: { format: "directory" },
  // Keep old al-folio URLs working.
  redirects: {
    "/services": "/cv/#service",
    "/news": "/#news",
    "/projects": "/",
    "/repositories": "/",
    "/blog": "/",
  },
  // Dev-only comment overlay + API for reviewing the site (see README).
  integrations: [review()],
  vite: {
    plugins: [yaml()],
  },
});
