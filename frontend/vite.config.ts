import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// the API container publishes port 8000 on the host, the same address the watch command uses
const api = "http://host.docker.internal:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    proxy: {
      "/vehicles": api,
      "/deliveries": api,
      "/ws/fleet": { target: api, ws: true },
    },
  },
});