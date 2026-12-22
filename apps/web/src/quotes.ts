import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import history from './quotes.json'
import { source, key, price, snapshot, parse, type Quote } from '@/quotes'
export { source, parse, type Quote }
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
const feed = z.object({ seen: z.number(), rows: z.array(snapshot) })
const initial = () => ({ rows: read(), seen: 0, since: 0 })
const usd = async () => price.parse((await get('https://tonapi.io/v2/rates?tokens=ton&currencies=usd')).rates.TON.prices.USD)
export const useQuotes = (api?: typeof import('./data').api) => {
  const cfg = { refetchInterval: 300000, staleTime: 240000, retry: false }
  const q = useQuery({
    queryKey: ['quotes'],
    retry: false,
    refetchInterval: 60000,
    staleTime: 45000,
    initialData: initial,
    initialDataUpdatedAt: 1,
    queryFn: async ({ client, queryKey, signal }) => {
      const old = client.getQueryData<ReturnType<typeof initial>>(queryKey) ?? initial()
      if (!api) {
        const row = parse(await get(source))
        return { rows: merge(old.rows, [row]), seen: row.at, since: row.at }
      }
      const d = feed.parse(await api('quotes?since=' + old.since, undefined, signal))
      if (!d.rows.length) return { ...old, seen: d.seen }
      return { rows: merge(read(), d.rows), seen: d.seen, since: d.rows.at(-1)!.at }
    }
  })
  const rate = useQuery({ ...cfg, queryKey: ['ton-usd'], queryFn: usd })
  return { rows: q.data.rows, usd: rate.data, offline: q.isError || Date.now() - q.data.seen > 7200000 }
}
const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
export const stamp = (at: number) => dateFmt.format(at)
