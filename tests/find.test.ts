import { it, expect, vi } from 'vitest'
import { read } from '../apps/web/src/demo'
import { stats } from '../apps/web/src/calc'
import { results, defaults, similar, searches, type Saved } from '../apps/web/src/find'
const init = () => {
  vi.stubGlobal('localStorage', {})
  const s = read()
  vi.unstubAllGlobals()
  return s
}
it('В поиске учитываются фильтры, избранное и время появления свободных лотов', () => {
  const s = init(),
    a = s.items[0]
  s.fav = [a.id]
  const p = { s, st: stats(s) }
  const v: Saved = {
    search: '#4281',
    fav: true,
    col: a.cId,
    at: 0,
    title: 'Pepe',
    list: true,
    sort: 0,
    f: { ...defaults, cur: 'TON', max: '128' }
  }
  expect(results(v, p)).toMatchObject({ added: 1, n: 1 })
  expect(results({ ...v, at: Date.parse(a.ls!.at) }, p).added).toBe(0)
  expect(results({ ...v, f: { ...v.f, max: '127' } }, p).n).toBe(0)
  const floor = results(v, p).floor
  a.ls!.pr = '96000000000'
  expect(results({ ...v, floor }, p)).toMatchObject({ floor: 96, pct: -25 })
  a.ls!.status = 'RESERVED'
  expect(results({ ...v, floor }, p).floor).toBeUndefined()
  expect(results(v, p).added).toBe(0)
  expect(searches.safeParse(Array(9).fill(v)).success).toBe(false)
})
it('Похожие лоты исключают свои и занятые, а цены Stars переводятся в TON', () => {
  const s = init(),
    a = s.items[0]
  const v = similar(a, s)[0].it
  expect(v.cId).toBe(a.cId)
  v.ls!.cur = 'XTR'
  v.ls!.pr = String(s.rate * 2)
  expect(similar(a, s).find(r => r.it === v)?.cost).toBe(2)
  v.ls!.status = 'RESERVED'
  expect(similar(a, s).some(r => r.it === v)).toBe(false)
  v.ls!.status = 'LISTED'
  v.ownerId = s.u.id
  expect(similar(a, s).some(r => r.it === v || r.it === a)).toBe(false)
})
