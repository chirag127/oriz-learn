// @ts-check
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// Hub pages build with base /learn. scripts/build.mjs then merges the study-aids child
// build (also base /learn) into out/, so out/ is served under /learn/ (wrangler base_path).
export default defineConfig({
  site: 'https://oriz.in',
  base: '/learn',
  srcDir: './src',
  outDir: './out',
  output: 'static',
  integrations: [react()],
  trailingSlash: 'always',
  build: { format: 'directory' },
  vite: { plugins: [tailwindcss()], resolve: { alias: { '~': new URL('./src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') } } },
});
