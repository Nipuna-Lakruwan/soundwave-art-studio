/*
 * File: vite.config.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Configures Vite 6 with React, Tailwind CSS v4, relative base path ("./") for
 *              zero-config GitHub Pages hosting, manual bundle chunks, and Vitest settings.
 */
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Relative base ensures assets resolve properly on GitHub Pages subpaths (e.g. /soundwave-art-studio/)
  // Author: Nipuna Lakruwan | Date: 2026-11-28
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          qr: ['qrcode'],
          ui: ['lucide-react'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
