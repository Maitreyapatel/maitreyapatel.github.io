// Astro integration for the review loop. Under `astro dev` only, it adds the
// comments API to the dev server and injects the overlay on every page.
// `astro build` gets nothing from here.
import { fileURLToPath } from "node:url";
import reviewComments from "./vite-plugin.mjs";

export default function review() {
  return {
    name: "review-comments",
    hooks: {
      "astro:config:setup": ({ command, updateConfig, injectScript }) => {
        if (command !== "dev") return;
        updateConfig({ vite: { plugins: [reviewComments()], server: { watch: { ignored: ["**/review/**"] } } } });
        injectScript("page", `import ${JSON.stringify(fileURLToPath(new URL("./overlay.js", import.meta.url)))};`);
      },
    },
  };
}
