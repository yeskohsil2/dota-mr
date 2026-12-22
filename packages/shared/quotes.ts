import { z } from 'zod'
export const source = 'https://raw.githubusercontent.com/ssamy2/TelegramGiftsAssests/main/Gifts_Details.json'
export const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
export const price = z.number().finite().positive().max(1e9)
export const snapshot = z.object({ at: z.number().int().positive(), values: z.record(z.string(), price) })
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
