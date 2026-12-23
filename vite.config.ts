/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative paths, so the build works from any folder on any static host.
  base: './',
  plugins: [
    vue(),
    VitePWA({
      // The app asks before updating, so it never reloads in the middle of a set.
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Chalk: lifting log',
        short_name: 'Chalk',
        description: 'Weightlifting log that works offline and keeps your data on your phone.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#E8ECEF',
        theme_color: '#1B2530',
        categories: ['fitness', 'health'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: 'es2021' },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
})
