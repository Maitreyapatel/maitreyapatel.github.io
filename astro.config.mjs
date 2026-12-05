import { defineConfig } from "astro/config";
import yaml from "@rollup/plugin-yaml";

export default defineConfig({
  site: "https://maitreyapatel.com",
  trailingSlash: "ignore",
  build: { format: "directory" },
  // Keep old al-folio URLs working.
  redirects: {
    "/services": "/cv/#service",
    "/news": "/#news",
    "/projects": "/",
    "/repositories": "/",
    "/blog": "/",
  },
  vite: {
    plugins: [yaml()],
  },
});
