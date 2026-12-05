import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Use a locally installed Chrome when there is one; CI installs Playwright's Chromium.
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (!process.env.CI && existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:4322",
    browserName: "chromium",
    launchOptions: { executablePath, args: ["--no-sandbox"] },
  },
  // Tests run against the production build (`npm run build` first).
  webServer: {
    command: "npx astro preview --host 127.0.0.1 --port 4322",
    url: "http://127.0.0.1:4322",
    reuseExistingServer: !process.env.CI,
  },
});
