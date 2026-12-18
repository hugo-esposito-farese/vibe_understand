import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// One self-contained HTML file: served as the website and as the MCP App card.
export default defineConfig({
  root: "src/ui",
  plugins: [viteSingleFile()],
  build: { outDir: "../../dist/ui", emptyOutDir: true },
});
