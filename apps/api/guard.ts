import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { DOC_REV } from '@/idx'
const claims = z.object({
  sub: z.string().regex(/^[1-9]\d{0,15}$/),
  start: z.number().int().positive(),
  accepted: z.boolean(),
  rev: z.literal(DOC_REV),
  exp: z.number().int().positive()
})
export const sessionCheck = (v: unknown, accepted = true, now = Date.now()) => {
  const r = claims.safeParse(v)
  if (
    !r.success ||
    r.data.accepted !== accepted ||
    r.data.exp * 1000 <= now ||
    r.data.start > now + 30000 ||
    now - r.data.start >= 43200000
  )
    throw Object.assign(Error('Session expired'), { statusCode: 401 })
  return r.data
}
export const hookCheck = (v: unknown, key: string) => {
  if (
    typeof v !== 'string' ||
    Buffer.byteLength(v) !== Buffer.byteLength(key) ||
    !timingSafeEqual(Buffer.from(v), Buffer.from(key))
  )
    throw Object.assign(Error('Forbidden'), { statusCode: 403 })
}
export const aliases = (self: string, admin: boolean, key: string) => {
  const ids = new Map<string, string>()
  return (id: string) => {
    if (admin || self === id) return id
    let name = ids.get(id)
    if (!name) {
      name =
        'DM-' +
        createHmac('sha256', key)
          .update('market-user:' + id)
          .digest('hex')
          .slice(0, 12)
      ids.set(id, name)
    }
    return name
  }
}
