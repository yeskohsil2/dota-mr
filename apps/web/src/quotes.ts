import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import history from './quotes.json'
export const source = 'https://raw.githubusercontent.com/ssamy2/TelegramGiftsAssests/main/Gifts_Details.json'
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const price = z.number().finite().positive().max(1e9)
const snapshot = z.object({ at: z.number().int().positive(), values: z.record(z.string(), price) })
export type Quote = z.infer<typeof snapshot>
const raw = z.object({
  last_updated: z.number().int().positive(),
  upgraded: z.array(z.object({ short_name: z.string(), floor_price_ton: z.unknown() }))
})
export const parse = (v: unknown, now = Date.now()) => {
  const d = raw.parse(v)
  const values: Record<string, number> = {}
  for (const row of d.upgraded) {
    const n = price.safeParse(row.floor_price_ton)
    if (n.success) values[key(row.short_name)] = n.data
  }
  const at = d.last_updated * 1000
  if (at > now + 300000 || !Object.keys(values).length) throw Error('Недостоверная котировка')
  return { at, values }
}
export const merge = (a: Quote[], b: Quote[]) =>
  Array.from(new Map([...a, ...b].map(v => [v.at, v])).values())
    .sort((x, y) => x.at - y.at)
    .slice(-600)
export const series = (rows: Quote[], id: string) => {
  const k = key(id)
  return rows.flatMap(({ at, values }) => (values[k] ? [{ at, v: values[k] }] : []))
}
const read = () => {
  try {
    return merge(history, z.array(snapshot).parse(JSON.parse(localStorage.dmQuotes ?? '[]')))
  } catch {
    return history
  }
}
const get = async (url: string) => {
  const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw Error('Источник недоступен')
  return res.json()
}
const load = async () => {
  const rows = merge(read(), [parse(await get(source))])
  try {
    localStorage.dmQuotes = JSON.stringify(rows.slice(-256))
  } catch {}
  return rows
}
const usd = async () => price.parse((await get('https://tonapi.io/v2/rates?tokens=ton&currencies=usd')).rates.TON.prices.USD)
export const useQuotes = () => {
  const cfg = { refetchInterval: 300000, staleTime: 240000, retry: false }
  const q = useQuery({ ...cfg, queryKey: ['quotes'], queryFn: load, initialData: read, initialDataUpdatedAt: 1 })
  const rate = useQuery({ ...cfg, queryKey: ['ton-usd'], queryFn: usd })
  return { rows: q.data, usd: rate.data, offline: q.isError }
}
const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
export const stamp = (at: number) => dateFmt.format(at)
