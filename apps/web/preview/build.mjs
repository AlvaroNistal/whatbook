// Builds preview/dist/preview.html: the whole app in one file, with no server.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const out = `${root}dist`;
await build({
  configFile: false,
  root,
  plugins: [react(), {
    name: "memory-router",
    enforce: "pre",
    // The preview frame cannot change the address, so routes live in memory.
    transform: (code, id) => (id.endsWith("/src/App.tsx") ? code.replaceAll("BrowserRouter", "MemoryRouter") : null),
  }],
  build: { target: "es2022", outDir: out, emptyOutDir: true, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } } },
});

const read = (path) => readFileSync(out + path, "utf8");
let script = "";
const html = read("/index.html")
  .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, (_, path) => {
    script = read(path).replace(/<\/script/gi, "<\\/script");
    return "";
  })
  .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/, (_, path) => `<style>${read(path)}</style>`)
  .replace("</body>", () => `<script type="module">${script}</script></body>`);
writeFileSync(`${out}/preview.html`, html);
