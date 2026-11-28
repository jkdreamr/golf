import { defineConfig } from "@playwright/test";
import foundation from "../../../playwright.config";

const port = 4175;
export default defineConfig({
  ...foundation,
  testDir: ".",
  testMatch: "**/play.spec.ts",
  outputDir: "./test-results",
  use: { ...foundation.use, baseURL: `http://127.0.0.1:${port}` },
  projects: foundation.projects?.map((project) => ({
    ...project, metadata: { ...project.metadata, screenshots: true }, testMatch: "**/play.spec.ts"
  })),
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --strictPort --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false
  }
});
