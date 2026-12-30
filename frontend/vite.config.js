import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  if (!env.VITE_API_URL || !env.VITE_SOCKET_URL) {
    throw new Error('Set both VITE_API_URL and VITE_SOCKET_URL before starting or building the frontend.')
  }

  const apiUrl = new URL(env.VITE_API_URL)
  new URL(env.VITE_SOCKET_URL)
  if (!apiUrl.pathname.replace(/\/+$/, '').endsWith('/api')) {
    throw new Error('VITE_API_URL must end with /api.')
  }
  const apiBase = `${apiUrl.origin}${apiUrl.pathname.replace(/\/+$/, '')}`
  const apiCachePattern = new RegExp(
    `^${escapeRegExp(apiBase)}/(?:alerts|locations|auth)(?:/|\\?|$)`,
  )

  return {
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
              urlPattern: apiCachePattern,
              handler: 'NetworkFirst',
              options: { cacheName: 'api-data', networkTimeoutSeconds: 4 },
            },
          ],
        },
      }),
    ],
  }
})
