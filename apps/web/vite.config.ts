import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Where the site lives, for its canonical address and the picture shown when it is shared. Change it with the domain.
process.env.VITE_SITE_URL ??= "https://whatbookapp.alvaretion.workers.dev";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:8787" } },
});
