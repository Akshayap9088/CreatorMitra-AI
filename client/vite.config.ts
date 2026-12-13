import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  worker: { format: "es" },
  optimizeDeps: { include: ["espeak-ng"] },
  server: {
    proxy: {
      "/api": "http://localhost:4000",
    },
  },
});
