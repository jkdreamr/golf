import { defineConfig } from "@playwright/test";
import foundation from "../../../playwright.config";

export default defineConfig({
  ...foundation,
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  projects: foundation.projects?.map((project) => ({ ...project, testMatch: "**/*.e2e.ts" })),
  outputDir: "../../../test-results/pin-c",
  use: { ...foundation.use, baseURL: "http://127.0.0.1:4174" },
  webServer: { command: "npm run preview -- --host 127.0.0.1 --strictPort --port 4174", url: "http://127.0.0.1:4174", cwd: decodeURIComponent(new URL("../../../", import.meta.url).pathname) },
});
