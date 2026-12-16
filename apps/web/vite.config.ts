import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  plugins: [tailwind()],
  resolve: { alias: { '@': fileURLToPath(new URL('../../packages/shared', import.meta.url)) } },
  build: {
    rollupOptions: {
      onwarn(w, cb) {
        if (w.code !== 'MODULE_LEVEL_DIRECTIVE' || !w.message.includes('use client')) cb(w)
      }
    },
    chunkSizeWarningLimit: 1300
  },
  server: { proxy: { '/api': 'http://localhost:3000', '/live': { target: 'ws://localhost:3000', ws: true } } }
})
