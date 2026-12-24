import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  // Fonts get embedded straight into the CSS so they can never fail to load. Photos, clips and music
  // live in /public and are untouched by this.
  build: { target: 'es2020', chunkSizeWarningLimit: 1500, assetsInlineLimit: 100000000 },
})
