import { PrismaClient, Prisma } from '@prisma/client'
import { Redis } from 'ioredis'
import { Queue } from 'bullmq'
import { cfg } from './cfg'
export const db = new PrismaClient(),
  rd = new Redis(cfg.REDIS_URL, { maxRetriesPerRequest: 1 }),
  connection = { url: cfg.REDIS_URL },
  jobs = new Queue('wd', { connection })
export type Tx = Prisma.TransactionClient
import { ok } from './check'
export { ok }
export const run = <T>(p: Promise<T>, cb: () => void = () => console.error('Operation failed')) => p.catch(cb)
export const lock = async (t: Tx, id: string) => {
  await t.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id},0))`
}
export const bal = async (t: Tx, uId: string, cur: string) =>
  (await t.ledgerEntry.aggregate({ where: { uId, cur }, _sum: { amt: true } }))._sum.amt ?? 0n
export const post = async (t: Tx, oId: string, cur: string, src: string, dst: string, amt: bigint) => {
  ok(amt > 0n && src !== dst)
  if (!src.startsWith('$')) ok((await bal(t, src, cur)) >= amt, 'Недостаточно средств')
  await t.ledgerEntry.createMany({
    data: [
      { uId: src, amt: -amt, cur, oId },
      { uId: dst, amt, cur, oId }
    ]
  })
}
export const live = () => run(rd.publish('market', 'update'))
