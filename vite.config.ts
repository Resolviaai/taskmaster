import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    // OneDrive can momentarily lock files during sync; polling avoids missed updates.
    watch: {
      usePolling: true,
      interval: 300,
    },
  },
  build: {
    sourcemap: true,
  },
});
