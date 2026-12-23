import { parse, source, type Quote } from '@/quotes'
import { cfg } from './cfg'
import { db, rd, lock, live, type Tx } from './db'
export const recordFloors = async (t: Tx, ids: Iterable<string>) => {
  const rate = cfg.XTR_RATE
  for (const cId of [...new Set(ids)].sort()) {
    await lock(t, 'floor:' + cId)
    const rows = await t.listing.groupBy({ by: ['cur'], where: { cId, status: 'LISTED' }, _min: { pr: true } })
    const ton = rows.find(v => v.cur === 'TON')?._min.pr
    const stars = rows.find(v => v.cur === 'XTR')?._min.pr
    const x = stars != null && (ton == null || stars * 1000000000n < ton * BigInt(rate))
    const pr = (x ? stars : ton) ?? null,
      cur = pr === null ? null : x ? 'XTR' : 'TON'
    const prev = await t.floorTick.findFirst({ where: { cId }, orderBy: { id: 'desc' } })
    if ((prev?.pr ?? null) === pr && (prev?.cur ?? null) === cur && (cur !== 'XTR' || prev?.rate === rate)) continue
    if (prev?.pr && pr && cur) {
      const lead = await t.listing.findFirst({ where: { cId, status: 'LISTED', cur, pr }, select: { nId: true } })
      if (lead) await t.pulse.create({ data: { ...lead, cId, cur, pr, op: 'floor' } })
    }
    await t.floorTick.create({ data: { cId, pr, cur, rate, at: new Date() } })
  }
}
export const expire = async () => {
  const n = await db.$transaction(async t => {
    const rows = await t.listing.updateManyAndReturn({
      where: { status: 'RESERVED', until: { lte: new Date() } },
      data: { status: 'LISTED', buyer: null, bp: null, until: null },
      select: { cId: true }
    })
    await recordFloors(
      t,
      rows.map(v => v.cId)
    )
    return rows.length
  })
  if (n) await live()
}
export const saveQuote = (q: Quote) =>
  db.$transaction(async t => {
    await lock(t, 'external-floor')
    const last = await t.quote.findFirst({ orderBy: { at: 'desc' } })
    if (last && q.at <= +last.seen) return false
    const seen = new Date(q.at),
      prev = (last?.values ?? {}) as Quote['values']
    if (last && Object.entries(q.values).every(([k, v]) => prev[k] === v)) {
      await t.quote.update({ where: { at: last.at }, data: { seen } })
      return false
    }
    await t.quote.create({ data: { at: seen, seen, values: { ...prev, ...q.values } } })
    return true
  })
export const poll = async () => {
  const res = await fetch(source, { signal: AbortSignal.timeout(8000), cache: 'no-cache' })
  if (!res.ok) throw Error('Источник недоступен')
  if (await saveQuote(parse(await res.json()))) await rd.publish('market', 'quotes')
}
let cache: { at: number; rows: Quote[] } | undefined
export const quotes = async (since: number) => {
  const last = await db.quote.findFirst({ orderBy: { at: 'desc' }, select: { at: true, seen: true } })
  if (!last) return { seen: 0, rows: [] }
  if (since === +last.at) return { seen: +last.seen, rows: [] }
  if (cache?.at !== +last.at) {
    const data = await db.quote.findMany({ where: { at: { lte: last.at } }, orderBy: { at: 'desc' }, take: 600 })
    let prev: Quote['values'] = {}
    const rows = data.reverse().map(row => {
      const vals = row.values as Quote['values']
      const values = Object.fromEntries(Object.entries(vals).filter(([k, v]) => prev[k] !== v))
      prev = vals
      return { at: +row.at, values }
    })
    cache = { at: +last.at, rows }
  }
  return { seen: +last.seen, rows: cache.rows }
}
