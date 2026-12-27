import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Nepal Flood Alert',
        short_name: 'Flood Alert',
        description: 'Official flood monitoring and community reporting platform',
        theme_color: '#0b1f33',
        background_color: '#071521',
        display: 'standalone',
        icons: [
          { src: '/icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: /^http:\/\/localhost:5000\/api\/(alerts|locations|auth)/,
            handler: 'NetworkFirst',
            options: { cacheName: 'api-data', networkTimeoutSeconds: 4 },
          },
        ],
      },
    }),
  ],
})
