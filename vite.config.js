import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Static single-page build for Vercel. Output goes to /dist (Vite default).
// React powers the landing page + cinematic intro; Phaser powers the game,
// booted on demand once the intro completes.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0, // keep asset files separate so real art swaps are clean
  },
  server: {
    host: true, // expose on LAN so the dev URL is shareable
    port: 5173,
  },
});
