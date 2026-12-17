import { it, expect, vi } from 'vitest'
import { read } from '../apps/web/src/demo'
import { stats, diff, val } from '../apps/web/src/calc'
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
