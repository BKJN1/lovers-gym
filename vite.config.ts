/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base: './' — чтобы одна и та же сборка работала и на хостинге (PWA), и внутри APK (Capacitor)
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-v2.svg', 'apple-touch-icon-v2.png'],
      manifest: {
        name: 'Lovers Gym — дневник зала',
        short_name: 'Lovers Gym',
        description: 'План, подходы, прогрессия и питание. Работает без интернета.',
        lang: 'ru',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F7F2EC',
        theme_color: '#F7F2EC',
        icons: [
          { src: 'icon-192-v2.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512-v2.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // jpg — картинки упражнений, чтобы они были доступны без интернета
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,ico,webmanifest,woff2}'],
      },
    }),
  ],
  test: {
    environment: 'node',
  },
})
