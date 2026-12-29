import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { sections } from "./src/data/seo";
import { renderPage } from "./server/page";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  server: {
    proxy: {
      "/sitemap.xml": "http://127.0.0.1:5000",
      "/api": "http://127.0.0.1:5000",
    },
  },
  preview: {
    proxy: {
      "/sitemap.xml": "http://127.0.0.1:5000",
      "/api": "http://127.0.0.1:5000",
    },
  },
  plugins: [
    react(),
    tailwind(),
    {
      name: "public-page-metadata",
      apply: "build",
      closeBundle() {
        const html = readFileSync("dist/index.html", "utf8");
        mkdirSync("dist/pages", { recursive: true });
        for (const path of Object.keys(sections))
          writeFileSync(
            "dist/pages/" + path.slice(1).replaceAll("/", "-") + ".html",
            renderPage(html, path),
          );
      },
    },
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: { motion: ["framer-motion"], charts: ["recharts"] },
      },
    },
  },
});
