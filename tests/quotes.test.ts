import { expect, it } from 'vitest'
import { merge, parse, series } from '../apps/web/src/quotes'
import history from '../apps/web/src/quotes.json'
const sample = {
  last_updated: 1000,
  upgraded: [
    { short_name: 'plush_pepe', floor_price_ton: 17 },
    { short_name: 'missing', floor_price_ton: null }
  ]
}
it('Флор в TON без пересчёта, пустые цены пропускаются', () => {
  expect(series([parse(sample)], 'PlushPepe')).toEqual([{ at: 1000000, v: 17 }])
  expect(series([parse(sample)], 'Missing')).toEqual([])
})
it('Котировки без дублей идут по времени', () => {
  const a = parse(sample)
  expect(merge([a], [{ ...a, at: 2 }, a]).map(v => v.at)).toEqual([2, a.at])
  expect(series(history, 'HeartLocket').length).toBeGreaterThan(2)
})
it('Отбрасывает будущие и некорректные данные', () => {
  expect(() => parse(sample, 0)).toThrow()
  expect(() => parse({ ...sample, upgraded: [] })).toThrow()
})
