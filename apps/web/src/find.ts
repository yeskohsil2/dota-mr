import { z } from 'zod'
import type { It, Snap } from '@/idx'
import { val, diff, type Props } from './calc'
const txt = z.string().max(256)
export const filters = z.object({
  fields: z.array(z.array(txt).max(512)).length(4),
  min: txt,
  max: txt,
  cur: z.enum(['', 'TON', 'XTR']),
  low: z.boolean(),
  new: z.boolean()
})
export const defaults = { fields: [[], [], [], []] as string[][], min: '', max: '', cur: '', low: false, new: false }
export const searches = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(36),
      floor: z.number().positive().optional(),
      at: z.number().nonnegative(),
      search: txt,
      col: txt,
      fav: z.boolean(),
      sort: z.number().int().min(0).max(4),
      list: z.boolean(),
      f: filters
    })
  )
  .max(8)
export type Saved = z.infer<typeof searches>[number]
export type Criteria = Omit<Saved, 'title' | 'at' | 'f' | 'floor'> & { f: typeof defaults }
export const fresh = (it: It) => Date.now() - Date.parse(it.ls?.at ?? it.at) < 600000
export const filter = (ls: It[], f: typeof defaults, p: Props) =>
  ls.filter(
    it =>
      f.fields.every((arr, i) => !arr.length || arr.includes(i ? it.attr[i - 1]?.[0] : it.cId)) &&
      (!f.cur || f.cur === it.ls?.cur) &&
      (!f.new || fresh(it)) &&
      (!f.low || diff(it, p) < 0) &&
      val(it, p.s) >= Number(f.min) &&
      (!f.max || val(it, p.s) <= Number(f.max))
  )
export const matches = (items: It[], col: string, query: string, liked: Set<string> | null) =>
  items.filter(
    it =>
      it.ls &&
      ['LISTED', 'RESERVED'].includes(it.ls.status) &&
      (!liked || liked.has(it.id)) &&
      (!col || it.cId === col) &&
      (!query ||
        [it.id, it.cId.replace(/([a-z])([A-Z])/g, '$1 $2'), '#' + it.id.split('-')[1], it.attr.flat()]
          .join(' ')
          .toLowerCase()
          .includes(query))
  )
export const results = (v: Saved, p: Props) => {
  const rows = filter(matches(p.s.items, v.col, v.search.trim().toLowerCase(), v.fav ? new Set(p.s.fav) : null), v.f, p)
  let added = 0,
    floor: number | undefined,
    first: It | undefined
  for (const it of rows) {
    if (it.ls?.status !== 'LISTED' || it.ownerId === p.s.u.id) continue
    if (Date.parse(it.ls.at) > v.at) added++
    const price = val(it, p.s)
    if (floor === undefined || price < floor) {
      floor = price
      first = it
    }
  }
  const pct = v.floor && floor ? Math.round((floor / v.floor - 1) * 1000) / 10 : 0
  return { n: rows.length, added, first: first ?? rows[0], floor, pct }
}
export const similar = (src: It, s: Snap) => {
  const price = val(src, s)
  return s.items
    .flatMap(it => {
      if (it.id === src.id || it.ownerId === s.u.id || it.ls?.status !== 'LISTED') return []
      const same = src.cId === it.cId
      const traits = src.attr.slice(0, 3).map(([a], i) => !!a && it.attr[i]?.[0] === a)
      if (!same && !traits[1] && !traits[2]) return []
      const cost = val(it, s)
      return [
        {
          it,
          traits,
          cost,
          score: (same ? 8 : 0) + (same && traits[0] ? 4 : 0) + (traits[1] ? 2 : 0) + (traits[2] ? 1 : 0),
          gap: Math.abs(cost - price)
        }
      ]
    })
    .sort((a, b) => b.score - a.score || a.gap - b.gap || a.cost - b.cost)
}
