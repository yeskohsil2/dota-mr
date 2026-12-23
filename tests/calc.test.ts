import { it, expect, vi } from 'vitest'
import { read } from '../apps/web/src/demo'
import { deals, stats, diff, val } from '../apps/web/src/calc'
it('Быстрый расчёт скидки совпадает с перебором лотов в обеих валютах', () => {
  vi.stubGlobal('localStorage', {})
  const s = read()
  vi.unstubAllGlobals()
  const first = s.items[0]
  s.items.push({ ...first, id: 'duplicate', ls: { ...first.ls!, id: 'duplicate' } })
  s.items[2].ls!.status = 'RESERVED'
  const st = stats(s)
  for (const it of s.items) {
    const others = s.items.filter(v => v.id !== it.id && v.cId === it.cId && v.ls?.status === 'LISTED')
    const fl = others.length ? Math.min(...others.map(v => val(v, s))) : st.find(v => v.cId === it.cId)?.fl
    expect(diff(it, { s, st })).toBe(fl ? Math.round((val(it, s) / fl - 1) * 100) : 0)
  }
})
it('Радар исключает бронь, свои лоты и пары от одного продавца, сравнивает Stars и TON', () => {
  vi.stubGlobal('localStorage', {})
  const s = read()
  vi.unstubAllGlobals()
  const list = deals(s)
  expect(list.length).toBeGreaterThan(1)
  for (const [i, v] of list.entries()) {
    expect(v.it.cId).toBe(v.next.cId)
    expect(v.price).toBeLessThan(v.other)
    if (i) expect(v.gap).toBeLessThanOrEqual(list[i - 1].gap)
  }
  const { it, next } = list[0]
  s.items = [next, it]
  it.ls!.cur = 'XTR'
  it.ls!.pr = String(2 * s.rate)
  next.ls!.cur = 'TON'
  next.ls!.pr = '4000000000'
  expect(deals(s)[0].gap).toBe(0.5)
  next.ls!.status = 'RESERVED'
  expect(deals(s)).toEqual([])
  next.ls!.status = 'LISTED'
  next.ownerId = it.ownerId
  expect(deals(s)).toEqual([])
  next.ownerId = s.u.id
  expect(deals(s)).toEqual([])
})
