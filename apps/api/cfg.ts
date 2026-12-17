import 'dotenv/config'
import { z } from 'zod'
const s = z.string().min(1),
  k = s.min(32),
  n = z.coerce.number().positive()
export const cfg = z
  .object({
    DATABASE_URL: s,
    REDIS_URL: s,
    BOT_TOKEN: s,
    BOT_NAME: s,
    VAULT: s,
    SUPPORT: s,
    TRUST_PROXY: z.preprocess(v => (v === '' ? undefined : v), z.string().ip().optional()),
    WEB_URL: z.string().url().startsWith('https://'),
    JWT_KEY: k,
    HOOK_KEY: k.regex(/^[\w-]+$/),
    ADM: s.regex(/^\d+$/),
    TON_ADDRESS: s,
    TON_KEY: s,
    FREE_WITHDRAW: z
      .enum(['0', '1'])
      .default('0')
      .transform(v => v === '1'),
    XTR_RATE: n.int(),
    USD_RATE: n
  })
  .parse(process.env)
