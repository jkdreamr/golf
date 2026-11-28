import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === "test"
      ? []
      : [
          VitePWA({
            registerType: "prompt",
            injectRegister: null,
            includeAssets: ["favicon.svg"],
            manifest: {
              name: "Pin — Know your game",
              short_name: "Pin",
              description: "A private, local-first golf performance journal.",
              id: "/",
              start_url: "/#home",
              display: "standalone",
              background_color: "#ffffff",
              theme_color: "#ffffff",
              icons: [
                { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
                { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
                { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
              ]
            },
            workbox: {
              clientsClaim: true,
              cleanupOutdatedCaches: true,
              navigateFallback: "/index.html",
              globPatterns: ["**/*.{css,html,ico,js,png,svg,woff2}", "course-data/v4/*.json"]
            }
          })
        ])
  ],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test/setup.ts"],
    clearMocks: true,
    restoreMocks: true
  }
}));
