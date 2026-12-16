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
