import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  server: { proxy: { "/api": "http://127.0.0.1:5000" } },
  preview: { proxy: { "/api": "http://127.0.0.1:5000" } },
  plugins: [react(), tailwind()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: { motion: ["framer-motion"], charts: ["recharts"] },
      },
    },
  },
});
