/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, type Plugin } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { APP_NAME, APP_SHORT_NAME } from './supabase/functions/_shared/brand.ts'

/** Puts the app name (one setting, supabase/functions/_shared/brand.ts) into index.html and the copied public files. */
function appName(): Plugin {
  return {
    name: 'app-name',
    transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', APP_NAME),
    writeBundle(options) {
      const dir = options.dir ?? 'dist'
      for (const file of ['privacy.html', 'push-sw.js']) {
        const path = resolve(dir, file)
        writeFileSync(path, readFileSync(path, 'utf8').replaceAll('%APP_NAME%', APP_NAME))
      }
    },
  }
}

export default defineConfig({
  // Old wall iPads (iPad Air 2) stop at iOS 15.8, so build for Safari 15.
  build: { target: ['es2020', 'safari15'] },
  plugins: [
    appName(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      // Push notification handlers (phone reminders).
      workbox: { importScripts: ['push-sw.js'], navigateFallbackDenylist: [/^\/privacy\.html$/] },
      manifest: {
        name: APP_NAME,
        short_name: APP_SHORT_NAME,
        description: 'Calendar, lists, chores and meals for the whole family',
        theme_color: '#1e40af',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
