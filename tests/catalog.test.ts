import { gunzipSync } from 'node:zlib'
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import palette from '../apps/web/src/palette.json'
const dir = 'apps/web/public/gifts/'
const gifts: {
  id: string
  models: [string, number, string | null][]
  bg: [string, number][]
  symbols: [string, number][]
}[] = JSON.parse(readFileSync(dir + 'index.json', 'utf8'))
it('Коллекции, модели, цвета и символы согласованы', () => {
  expect(new Set(gifts.map(v => v.id)).size).toBe(125)
  expect(gifts.flatMap(v => v.models)).toHaveLength(8059)
  expect(Object.keys(palette.bg)).toHaveLength(80)
  expect(palette.symbols).toHaveLength(717)
  for (const v of gifts) {
    expect(v.bg.every(([n]) => Object.hasOwn(palette.bg, n))).toBe(true)
    expect(v.symbols.every(([n]) => palette.symbols.includes(n))).toBe(true)
    expect([...v.models, ...v.bg, ...v.symbols].every(([n, r]) => n && r >= 0 && r <= 1000)).toBe(true)
  }
})
it('В каждом атласе достаточно ячеек для всех превью', async () => {
  for (const [file, n, w] of [
    ...gifts.map(v => [v.id, v.models.length, 10] as const),
    ['covers', gifts.length, 12] as const,
    ['patterns', palette.symbols.length, 27] as const
  ]) {
    const img = await sharp(dir + file + '.webp').metadata()
    expect([img.width, img.height]).toEqual([w * 128, Math.ceil(n / w) * 128])
  }
})
it('У всех моделей есть документ, локальные WebP содержат анимацию', async () => {
  const ready: Record<string, string> = JSON.parse(readFileSync('apps/web/src/ready.json', 'utf8'))
  const docs = new Map(gifts.flatMap(g => g.models.map(([m, , id]) => [g.id + ':' + m, id] as const)))
  expect(docs.size).toBe(8059)
  expect([...docs.values()].every(id => id && /^\d+$/.test(id))).toBe(true)
  for (const g of gifts) expect(ready[g.id + ':' + g.models[0][0]]).toBe(g.models[0][2])
  for (const [k, id] of Object.entries(ready)) {
    expect(docs.get(k)).toBe(id)
    const v = JSON.parse(gunzipSync(readFileSync('apps/api/vector/' + id + '.tgs')).toString())
    expect([v.w, v.h, v.fr]).toEqual([512, 512, 60])
    expect(v.op - v.ip).toBeGreaterThan(1)
    const m = await sharp('apps/web/public/motion/' + id + '.webp', { animated: true }).metadata()
    expect(m.pages).toBeGreaterThan(1)
    expect(m.loop).toBe(0)
  }
})
