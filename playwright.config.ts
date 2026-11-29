import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: ["**/tests/*.spec.ts", "**/src/app/play/play.spec.ts", "**/src/app/game/game.e2e.ts", "**/src/app/viz/viz.e2e.ts", "**/src/app/practice/tests/practice-v4.spec.ts"],
  use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
  projects: [
    ...(["light", "dark"] as const).flatMap((colorScheme) => [
      { name: `Desktop Safari ${colorScheme}`, metadata: { screenshots: true }, use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 950 }, colorScheme } },
      { name: `iPhone 15 ${colorScheme}`, metadata: { screenshots: true }, use: { ...devices["iPhone 15"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme } }
    ]),
    { name: "iPhone SE", use: { ...devices["iPhone SE"], viewport: { width: 375, height: 667 }, deviceScaleFactor: 3 } },
    { name: "iPad", use: { ...devices["iPad (gen 7)"], viewport: { width: 834, height: 1194 } } },
    ...(["iPhone 15", "iPhone SE"] as const).map((name) => ({
      name: `${name} standalone`, testMatch: ["**/tests/foundation.spec.ts", "**/tests/intelligence.spec.ts", "**/src/app/play/play.spec.ts", "**/src/app/game/game.e2e.ts", "**/src/app/viz/viz.e2e.ts"], metadata: { standalone: true },
      use: { ...devices[name], viewport: name === "iPhone 15" ? { width: 390, height: 844 } : { width: 375, height: 667 }, deviceScaleFactor: 3 }
    })),
    ...(["light", "dark"] as const).flatMap((colorScheme) => [
      { name: `desktop-${colorScheme}`, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 950 }, colorScheme } },
      { name: `mobile-${colorScheme}`, use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, colorScheme } }
    ])
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false
  }
});
