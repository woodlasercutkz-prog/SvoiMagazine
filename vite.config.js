import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// BASE задаётся в CI: "/<имя-репозитория>/" для GitHub Pages
const base = process.env.BASE || '/';

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['img/*.webp', 'icons/*.png'],
      manifest: {
        name: 'Свой магазин',
        short_name: 'Свой магазин',
        description: 'Маркетплейс «Свой магазин»: витрина, заказы, кабинет продавца',
        lang: 'ru',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#F5F6F8',
        theme_color: '#D92638',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,webp,png,svg}'],
        runtimeCaching: [
          { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i, handler: 'StaleWhileRevalidate', options: { cacheName: 'fonts' } },
          { urlPattern: /^https:\/\/lh3\.googleusercontent\.com\/.*/i, handler: 'CacheFirst', options: { cacheName: 'remote-img', expiration: { maxEntries: 60, maxAgeSeconds: 2592000 }, cacheableResponse: { statuses: [0, 200] } } }
        ]
      }
    })
  ]
});
