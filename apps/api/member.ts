import { db, ok } from './db'
import { cfg } from './cfg'
import { unit, type Member } from '@/idx'
export const member = async (self: string, dId: number): Promise<Member> => {
  const u = await db.user.findUnique({ where: { dId } })
  ok(u && (u.pub || self === u.id), 'Профиль закрыт')
  const id = u.id,
    where = { OR: [{ buyer: id }, { seller: id }] }
  const [trades, rows, sniper, items] = await Promise.all([
    db.priceHistory.count({ where }),
    db.priceHistory.groupBy({ by: ['cur'], where, _sum: { pr: true } }),
    db.priceHistory.count({ where: { buyer: id, cutPct: { gte: 15 } } }),
    db.nft.findMany({
      where: { ownerId: id, status: { in: ['HELD', 'LISTED'] } },
      select: { id: true, img: true, at: true }
    })
  ])
  const cutoff = new Date(Date.now() - 90 * 86400000)
  const recent = await db.priceHistory.findMany({ where: { buyer: id, at: { gt: cutoff } }, select: { nId: true } })
  const bought = new Set(recent.map(v => v.nId))
  const volume = rows.reduce((a, v) => a + Number(v._sum.pr) / unit(v.cur) / (v.cur === 'TON' ? 1 : cfg.XTR_RATE), 0)
  return {
    dId,
    name: u.name,
    at: u.at.toISOString(),
    volume,
    trades,
    count: items.length,
    sniper: !!sniper,
    diamond: items.some(v => v.at < cutoff && !bought.has(v.id)),
    gifts: items.filter(v => u.showcase.includes(v.id)).map(({ id, img }) => ({ id, img }))
  }
}
