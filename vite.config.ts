import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { rssPlugin } from "./feed";

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte(), rssPlugin()],
  build: {
    outDir: "dist"
  }
});
