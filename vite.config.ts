import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Libreria',
        short_name: 'Libreria',
        description: 'I libri che hai letto, con la loro copertina.',
        lang: 'it',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#eef0ea',
        theme_color: '#eef0ea',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // In cache finiscono solo i file del sito. Nessuna regola per Supabase né per le
        // copertine di books.google.com: quelle le gestisce il browser secondo le intestazioni di Google.
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,wasm}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: 'src/test-setup.ts',
    restoreMocks: true,
    // I test non devono mai vedere il progetto Supabase vero scritto in .env.local.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
  },
})
