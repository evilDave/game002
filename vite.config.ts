import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the build works at any URL path (GitHub Pages serves it at /game002/).
  base: './',
  server: {
    open: true,
  },
  build: {
    // Babylon.js is large; avoid a warning on every build.
    chunkSizeWarningLimit: 2000,
  },
});
