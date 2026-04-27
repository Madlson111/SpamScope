import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy /api to backend when frontend uses baseURL '/api' (no VITE_API_URL set)
    proxy: { "/api": { target: "http://localhost:8080", changeOrigin: true } },
  },
});
