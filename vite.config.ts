import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo-alenda.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png'],
      manifest: {
        name: 'Alenda Golf · Gestión de la escuela',
        short_name: 'Alenda Golf',
        description: 'Gestión de la escuela de golf Alenda Golf: alumnos, grupos, pase de lista y evaluaciones.',
        lang: 'es',
        dir: 'ltr',
        start_url: '/hoy',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F2F0E9',
        theme_color: '#1D5842',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true
      }
    })
  ]
});
