import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { ok } from './check'
export const vInit = (raw: string, token: string) => {
  const p = new URLSearchParams(raw),
    hash = Buffer.from(p.get('hash') ?? '', 'hex'),
    age = Date.now() / 1000 - Number(p.get('auth_date'))
  ok(
    raw.length <= 16384 &&
      new Set(p.keys()).size === p.size &&
      /^[0-9a-f]{64}$/i.test(p.get('hash') ?? '') &&
      /^\d{10}$/.test(p.get('auth_date') ?? ''),
    'Некорректная сессия'
  )
  p.delete('hash')
  p.sort()
  const key = createHmac('sha256', 'WebAppData').update(token).digest()
  const sig = createHmac('sha256', key)
    .update([...p].map(it => it.join('=')).join('\n'))
    .digest()
  ok(age >= -30 && age <= 600 && hash.length === 32 && timingSafeEqual(sig, hash), 'Сессия Telegram истекла')
  const u = z
    .object({
      id: z.number().positive().int().safe(),
      first_name: z.string(),
      username: z.string().optional(),
      photo_url: z.string().url().optional()
    })
    .parse(JSON.parse(p.get('user') ?? 'null'))
  return {
    id: String(u.id),
    name: u.username ? '@' + u.username : u.first_name,
    photo: u.photo_url?.startsWith('https://') ? u.photo_url : null
  }
}
