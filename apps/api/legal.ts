import { DOC_REV, READ_MS } from '@/idx'
import { z } from 'zod'
import { ok } from './check'
const ticket = z.object({ sub: z.string().min(1), rev: z.literal(DOC_REV), start: z.number().int().positive() })
export const consent = (claim: unknown, body: unknown, now = Date.now()) => {
  const { sub: uId, start, rev } = ticket.parse(claim)
  z.object({ terms: z.literal(DOC_REV), privacy: z.literal(DOC_REV) }).parse(body)
  ok(now - start >= READ_MS, 'Дождитесь окончания таймера')
  return { uId, rev }
}
