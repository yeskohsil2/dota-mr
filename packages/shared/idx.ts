import { z } from 'zod'
export const DOC_REV = '1.3',
  READ_MS = 15000
export const WD_ST = 25,
  cur = z.enum(['TON', 'XTR']),
  id = z.string().min(1).max(120),
  amt = z.string().regex(/^[1-9]\d{0,15}$/)
export const cmd = z
  .object({
    key: z.string().uuid(),
    op: z.enum([
      'sell',
      'reprice',
      'reserve',
      'buy',
      'cancel',
      'fav',
      'offer',
      'counter',
      'accept',
      'reject',
      'cart',
      'wd',
      'dep',
      'ntf',
      'freeze',
      'fee',
      'retry',
      'cash',
      'settle'
    ]),
    ids: z.array(id).min(1).max(30),
    cur: cur.default('TON'),
    parts: z
      .array(z.object({ pr: amt, cur }))
      .min(1)
      .max(12)
      .optional(),
    binding: z.literal(true).optional(),
    liked: z.boolean().optional(),
    freeWd: z.boolean().optional(),
    amt: amt.optional(),
    bp: z.number().int().min(0).max(2000).optional(),
    hash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional()
  })
  .strict()
  .refine(d =>
    d.op === 'cart'
      ? d.parts?.length === d.ids.length && new Set(d.ids).size === d.ids.length
      : d.op === 'sell'
        ? new Set(d.ids).size === d.ids.length
        : d.ids.length === 1
  )
export type Cmd = z.infer<typeof cmd>
export type Attr = [string, string][]
export type It = {
  wdUntil?: string | null
  id: string
  cId: string
  ownerId: string
  img: string
  attr: Attr
  status: string
  at: string
  ls?: { id: string; pr: string; cur: Cmd['cur']; status: string; at: string; ownerId: string; bp?: number; buyer?: string }
}
export type Hist = {
  id: string
  nId: string
  cId: string
  pr: string
  cur: string
  at: string
  buyer: string
  seller: string
}
export type Snap = {
  rules?: Rule[]
  pulse?: Pulse[]
  held?: Record<string, string>
  cash?: { id: string; hash?: string }[]
  u: {
    dId?: number
    pub?: boolean
    showcase?: string[]
    id: string
    name: string
    photo?: string | null
    ntf: boolean
    at: string
  }
  adm: boolean
  items: It[]
  hist: Hist[]
  fav: string[]
  bal: Record<string, string>
  bp: number
  freeWd: boolean
  rate: number
  usd: number
  address?: string
  market: string
  bot: string
  vault: string
  support: string
  wd: { free: boolean; id: string; nId: string; status: string; at: string }[]
  ops: { id: string; op: string; body: Cmd; at: string }[]
  off: Bid[]
  dep: { id: string; amt: string; hash?: string; at: string }[]
}
export const split = (pr: bigint, bp: number) => {
  const fee = (pr * BigInt(bp)) / 10000n
  return { fee, net: pr - fee }
}
export const unit = (c: string) => (c === 'TON' ? 1e9 : 1)
export const minor = (s: string, c: string) => {
  const [a, b = ''] = s.replace(',', '.').split('.')
  return /^\d{1,12}([.,]\d{1,9})?$/.test(s) && (c === 'TON' || !b)
    ? BigInt(a) * BigInt(unit(c)) + BigInt(b.padEnd(9, '0'))
    : 0n
}
export const rule = z
  .object({
    cId: id,
    model: z.string().trim().max(100),
    bg: z.string().trim().max(100),
    max: z.string().regex(/^$|^[1-9]\d{0,15}$/),
    pct: z.number().int().min(0).max(99)
  })
  .strict()
export type Rule = z.infer<typeof rule> & { id: string }
export type Bid = {
  lId: string
  uId: string
  pr: string
  revId: string
  counter: boolean
  until: string
  bp: number
  cur: Cmd['cur']
}
export type Pulse = { id: string; op: string; nId: string; cId: string; at: string; pr: string | null; cur: string }
export type Member = {
  dId: number
  name: string
  at: string
  volume: number
  trades: number
  count: number
  sniper: boolean
  diamond: boolean
  gifts: { id: string; img: string }[]
}
