import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    outDir: 'dist',
    // Three.js is one large, expected chunk that loads only for the violin room.
    chunkSizeWarningLimit: 800,
  },
});
