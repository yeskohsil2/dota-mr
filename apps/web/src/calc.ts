import { series, type Quote } from './quotes'
import { unit, type It, type Snap } from '@/idx'
export const val = (it: It, s: Snap) =>
  Number(it.ls?.pr ?? 0) / unit(it.ls?.cur ?? 'TON') / (it.ls?.cur === 'XTR' ? s.rate : 1)
const group = <T extends { cId: string }>(list: T[]) => {
  const m = new Map<string, T[]>()
  for (const it of list) {
    const prev = m.get(it.cId)
    if (prev) prev.push(it)
    else m.set(it.cId, [it])
  }
  return m
}
export const stats = (s: Snap, rows: Quote[] = []) => {
  const history = group(s.hist),
    cut = Date.now() - 86400000
  const cost = (h: Snap['hist'][number]) => Number(h.pr) / unit(h.cur) / (h.cur === 'XTR' ? s.rate : 1)
  return Array.from(group(s.items), ([cId, items]) => {
    const hist = (history.get(cId) ?? []).map(h => ({ at: Date.parse(h.at), v: cost(h) })).sort((a, b) => a.at - b.at)
    let first = Infinity,
      second = Infinity,
      n = 0,
      old = 0,
      vol = 0
    for (const it of items) {
      if (it.ls?.status !== 'LISTED') continue
      n++
      const v = val(it, s)
      if (v < first) {
        second = first
        first = v
      } else if (v < second) second = v
    }
    for (const h of hist) {
      if (h.at <= cut) old = h.v
      else vol += h.v
    }
    const last = hist.at(-1)
    return {
      cId,
      fl: n ? first : (last?.v ?? 0),
      second: n > 1 ? second : 0,
      market: series(rows, cId),
      times: hist.map(h => h.at),
      img: items[0].img,
      n,
      pct: old && last && last.at > cut ? (last.v / old - 1) * 100 : 0,
      vol,
      line: hist.map(h => h.v)
    }
  })
}
export type St = ReturnType<typeof stats>
export type Props = { s: Snap; st: St; offline?: boolean }
const indexes = new WeakMap<St, Map<string, St[number]>>()
export const row = (st: St, id: string) => {
  let idx = indexes.get(st)
  if (!idx) {
    idx = new Map(st.map(v => [v.cId, v]))
    indexes.set(st, idx)
  }
  return idx.get(id)
}
export const diff = (it: It, { s, st }: Props) => {
  const v = val(it, s),
    r = row(st, it.cId)
  const fl = r && r.n > 1 && it.ls?.status === 'LISTED' && v === r.fl ? r.second : r?.fl
  return fl ? Math.round((v / fl - 1) * 100) : 0
}
export const deals = (s: Snap) => {
  const by = new Map<string, It[]>()
  for (const it of s.items) {
    if (it.ls?.status !== 'LISTED' || it.ownerId === s.u.id) continue
    const pair = by.get(it.cId) ?? []
    if (!pair.length || val(it, s) < val(pair[0], s)) pair.unshift(it)
    else if (pair.length === 1 || val(it, s) < val(pair[1], s)) pair[1] = it
    pair.length = Math.min(2, pair.length)
    by.set(it.cId, pair)
  }
  return Array.from(by.values())
    .flatMap(([it, next]) => {
      if (!next) return []
      const price = val(it, s),
        other = val(next, s)
      const gap = 1 - price / other
      if (!(gap >= 0.01) || it.ownerId === next.ownerId) return []
      return [{ it, next, other, price, gap }]
    })
    .sort((a, b) => b.gap - a.gap)
}
