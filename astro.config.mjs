// @ts-check
import { defineConfig } from "astro/config";

// Fully static: `astro build` writes plain HTML to dist/, served by Cloudflare as static assets.
export default defineConfig({
  site: "https://www.didier.one",
  trailingSlash: "never",
  build: { format: "file" },
});
