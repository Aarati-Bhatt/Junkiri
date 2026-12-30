import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Every app is served from one origin, so they share HTTPS (needed for the
// offline app and the PIN) and call the same /api.
const page = (path: string) => new URL(path, import.meta.url).pathname;

export default defineConfig({
  plugins: [
    react(),
    // Offline app shell. The volunteer app opens with no network after the first
    // visit; API calls are never cached (the sync engine handles offline).
    VitePWA({
      injectRegister: false,
      registerType: "autoUpdate",
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,woff2,svg,png,webmanifest}"],
        // og.png is the share preview: for link cards, not for phones to keep offline.
        globIgnores: ["og.png", "**/*-latin-ext-*", "**/*-vietnamese-*", "**/*-cyrillic*", "**/*-greek*", "**/*-symbols2-*"],
        navigateFallback: "/volunteer/index.html",
        navigateFallbackAllowlist: [/^\/volunteer\//],
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        // Take over the open page on the first visit, so everything precached
        // (lazy chunks, fonts) is served offline before the next reload.
        clientsClaim: true,
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  // Phone testing through a cloudflared quick tunnel (HTTPS) needs its host allowed.
  server: { proxy: { "/api": "http://127.0.0.1:8787" }, allowedHosts: [".trycloudflare.com"] },
  preview: { proxy: { "/api": "http://127.0.0.1:8787" }, allowedHosts: [".trycloudflare.com"] },
  build: {
    rollupOptions: {
      input: {
        public: page("./index.html"),
        volunteer: page("./volunteer/index.html"),
        palika: page("./palika/index.html"),
      },
    },
  },
});
