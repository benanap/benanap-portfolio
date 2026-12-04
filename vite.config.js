import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    outDir: 'dist',
    // Three.js is lazy-loaded for the city, never on a direct /menu visit.
    chunkSizeWarningLimit: 800,
  },
});
