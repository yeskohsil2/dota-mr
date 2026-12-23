import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import { attach } from '../api/motion'
import fastify from 'fastify'
import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
const lean = process.env.DM_LEAN === '1'
export default defineConfig({
  plugins: [
    {
      name: 'inline-splash',
      transformIndexHtml: {
        order: 'pre',
        handler: html =>
          html.replace(/url\('\/(dm-winter|dm-flakes|bank|powder)\.svg'\)/g, (_, name: string) => {
            const svg = readFileSync(fileURLToPath(new URL('./public/' + name + '.svg', import.meta.url)))
            return 'url(data:image/svg+xml;base64,' + svg.toString('base64') + ')'
          })
      }
    },
    tailwind(),
    {
      name: 'compress-static',
      writeBundle({ dir }, bundle) {
        if (!dir) return
        if (lean) mkdirSync(join(dir, 'gifts'), { recursive: true })
        for (const file of [...Object.keys(bundle).filter(k => /\.(css|js)$/.test(k)), 'gifts/index.json']) {
          const path = join(dir, file)
          const d = readFileSync(
            lean && file === 'gifts/index.json' ? fileURLToPath(new URL('./public/gifts/index.json', import.meta.url)) : path
          )
          writeFileSync(path + '.br', brotliCompressSync(d, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }))
          writeFileSync(path + '.gz', gzipSync(d))
        }
      }
    },
    {
      name: 'gift-motion',
      configureServer(server) {
        const app = fastify()
        attach(app, server.config.publicDir)
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith('/anim/') || req.method !== 'GET') return next()
          const r = await app.inject(req.url)
          res.writeHead(r.statusCode, r.headers)
          res.end(r.rawPayload)
        })
      }
    }
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('../../packages/shared', import.meta.url)) } },
  build: {
    copyPublicDir: !lean,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/@tonconnect/')) return 'wallet'
        }
      },
      onwarn(w, cb) {
        if (w.code !== 'MODULE_LEVEL_DIRECTIVE' || !w.message.includes('use client')) cb(w)
      }
    },
    chunkSizeWarningLimit: 1300
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/live': { target: 'ws://localhost:3000', ws: true }
    }
  }
})
