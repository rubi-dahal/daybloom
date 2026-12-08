import react from '@vitejs/plugin-react'
import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Set BASE_PATH=/repo-name/ when deploying to GitHub Pages.
const base = process.env.BASE_PATH ?? '/'

/** GitHub Pages serves 404.html for unknown paths; make it the app so deep links work. */
function spaFallback(): Plugin {
  return {
    name: 'daybloom-spa-fallback',
    apply: 'build',
    closeBundle() {
      const dist = resolve(import.meta.dirname, 'dist')
      copyFileSync(resolve(dist, 'index.html'), resolve(dist, '404.html'))
    },
  }
}

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'DayBloom',
        short_name: 'DayBloom',
        description: 'Plan, follow and improve your daily routine. Private, offline, on your device.',
        theme_color: '#FBF9FF',
        background_color: '#FBF9FF',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['**/404.html'],
        navigateFallback: `${base}index.html`,
      },
    }),
    spaFallback(),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('recharts') || id.includes('d3-')) return 'charts'
          if (id.includes('node_modules/react') || id.includes('react-router') || id.includes('scheduler')) return 'react'
          return undefined
        },
      },
    },
  },
})
