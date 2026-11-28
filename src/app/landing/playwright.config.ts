import { defineConfig } from "@playwright/test";
import appConfig from "../../../playwright.config";

// Keep the landing matrix colocated so the foundation's shared config stays untouched.
export default defineConfig({
  ...appConfig,
  testDir: ".",
  testMatch: "landing.spec.ts",
  outputDir: new URL("./test-results", import.meta.url).pathname,
  projects: appConfig.projects?.map((project) => ({ ...project, testMatch: "landing.spec.ts" })),
  use: { ...appConfig.use, baseURL: "http://127.0.0.1:4175" },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4175 --strictPort",
    cwd: new URL("../../..", import.meta.url).pathname,
    url: "http://127.0.0.1:4175",
    reuseExistingServer: false
  }
});
