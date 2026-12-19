import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      base,
      includeAssets: [
        'icon.svg',
        'icon-192.png',
        'icon-512.png',
        'audio/notation-sprite.mp3',
        'audio/notation-sprite.json',
        'engine/stockfish-19-lite-single.js',
        'engine/stockfish-19-lite-single.wasm',
      ],
      manifest: {
        name: 'ChessRing — Blindfold Chess Trainer',
        short_name: 'ChessRing',
        description:
          'Progressive 90-day blindfold chess trainer with audio drills, token modes, miniatures, and scaled offline play.',
        theme_color: '#18221D',
        background_color: '#F3F5F2',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: base,
        scope: base,
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,mp3,json,wasm}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
