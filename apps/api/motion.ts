import type { FastifyInstance } from 'fastify'
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const run = (bin: string, args: string[], input?: Buffer) =>
  new Promise<Buffer>((ok, fail) => {
    const child = execFile(
      bin,
      args,
      {
        encoding: 'buffer',
        timeout: 15000,
        maxBuffer: input ? 4000000 : 524288,
        env: input ? { PATH: process.env.PATH, PYTHONPATH: process.env.PYTHONPATH } : process.env
      },
      (e, b) => (e ? fail(e) : ok(b))
    )
    child.stdin?.on('error', fail).end(input)
  })
const render = async (id: string, dir: string) => {
  const raw = await readFile(join(dir, id + '.tgs')).catch(() =>
    run('curl', ['-fsS', '--max-time', '12', '--max-filesize', '524288', 'https://api.changes.tg/document/' + id + '.tgs'])
  )
  return run('python3', [fileURLToPath(new URL('./webp.py', import.meta.url))], raw)
}
export const attach = (app: FastifyInstance, root: string, dir = '.tgs', webp = '.webp') => {
  const gifts: { models: [string, number, string][] }[] = JSON.parse(readFileSync(join(root, 'gifts/index.json'), 'utf8'))
  const ids = new Set(gifts.flatMap(g => g.models.map(m => m[2])))
  const cache = new Map<string, Buffer>(),
    pending = new Map<string, Promise<Buffer>>()
  let size = 0,
    slot = 0
  const queue = [Promise.resolve(), Promise.resolve()]
  const get = (id: string) => {
    const i = slot++ % 2
    const task = queue[i]
      .then(() => render(id, dir))
      .then(b => {
        cache.set(id, b)
        size += b.length
        for (const [k, v] of cache) {
          if (size <= 64 * 1024 * 1024) break
          size -= v.length
          cache.delete(k)
        }
        return b
      })
      .finally(() => pending.delete(id))
    pending.set(id, task)
    queue[i] = task.then(
      () => {},
      () => {}
    )
    return task
  }
  app.get<{ Params: { id: string } }>('/anim/:id.webp', async ({ params: { id } }, res) => {
    if (!ids.has(id)) return res.code(404).send()
    const file = await readFile(join(webp, id + '.webp')).catch(() => null)
    if (file) return res.type('image/webp').header('Cache-Control', 'public, max-age=604800').send(file)
    const hit = cache.get(id) ?? pending.get(id)
    if (!hit && pending.size >= 16) return res.header('Retry-After', '5').code(503).send()
    const b = await Promise.resolve(hit ?? get(id)).catch(() => null)
    if (!b) return res.code(502).send()
    return res.type('image/webp').header('Cache-Control', 'public, max-age=604800').send(b)
  })
}
