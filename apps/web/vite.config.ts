import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Every surface is served from one origin so the in-browser demo hub
// (shared IndexedDB + BroadcastChannel) can connect them.
const page = (path: string) => new URL(path, import.meta.url).pathname;

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:8787" } },
  preview: { proxy: { "/api": "http://127.0.0.1:8787" } },
  build: {
    rollupOptions: {
      input: {
        public: page("./index.html"),
        volunteer: page("./volunteer/index.html"),
        office: page("./office/index.html"),
        demo: page("./demo/index.html"),
      },
    },
  },
});
