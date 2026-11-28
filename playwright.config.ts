import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
  projects: (["light", "dark"] as const).flatMap((colorScheme) => [
    { name: `desktop-${colorScheme}`, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 950 }, colorScheme } },
    { name: `mobile-${colorScheme}`, use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, colorScheme } }
  ]),
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false
  }
});
