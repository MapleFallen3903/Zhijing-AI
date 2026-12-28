import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

const proxyTarget = process.env.ZJ_PROXY_TARGET || "http://127.0.0.1:3100";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1800,
  },
  server: {
    proxy: {
      "/api": { target: proxyTarget, changeOrigin: true },
      "/login": { target: proxyTarget, changeOrigin: true, bypass: (req) => (req.headers.accept?.includes("text/html") ? "/index.html" : undefined) },
    },
  },
});
