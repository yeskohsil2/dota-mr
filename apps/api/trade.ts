import type { Listing } from '@prisma/client'
import { type Cmd, split, unit } from '@/idx'
import { cfg } from './cfg'
import { bal, lock, ok, type Tx } from './db'
export const held = async (t: Tx, uId: string, cur: string, skip = '') => {
  const now = new Date()
  const [r, b] = await Promise.all([
    t.listing.aggregate({
      where: { buyer: uId, id: { not: skip }, cur, status: 'RESERVED', until: { gt: now } },
      _sum: { pr: true }
    }),
    t.bid.aggregate({ where: { uId, cur, until: { gt: now }, counter: false, lId: { not: skip } }, _sum: { pr: true } })
  ])
  return (r._sum.pr ?? 0n) + (b._sum.pr ?? 0n)
}
export const funds = async (t: Tx, uId: string, cur: string, pr: bigint, skip = '') => {
  ok(
    (await bal(t, uId, cur)) - (await held(t, uId, cur, skip)) >= pr,
    'Недостаточно свободных средств с учётом брони и предложений'
  )
}
const scale = (cur: string, pr: bigint) => pr * (cur === 'TON' ? BigInt(cfg.XTR_RATE) : 1000000000n)
const floor = async (t: Tx, cId: string, id: string) => {
  const rows = await t.listing.groupBy({
    by: ['cur'],
    where: { cId, status: 'LISTED', id: { not: id } },
    _min: { pr: true }
  })
  return rows.reduce((min, v) => {
    const p = scale(v.cur, v._min.pr!)
    return !min || p < min ? p : min
  }, 0n)
}
const price = (pr: bigint, cur: string) => Number(pr) / unit(cur) + ' ' + cur
export const message = (t: Tx, uId: string, nId: string, msg: string) => t.notice.create({ data: { uId, nId, msg } })
export const listed = async (t: Tx, l: Listing, op: string) => {
  const { id, cId, cur, nId, pr, ownerId } = l
  const it = await t.nft.findUniqueOrThrow({ where: { id: nId } })
  const attrs = it.attr as string[][]
  const base = await floor(t, cId, id),
    amount = scale(cur, pr)
  const rules = await t.rule.findMany({ where: { cId, uId: { not: ownerId } } })
  const users = new Set(
    rules
      .filter(
        v =>
          (!v.model || v.model === attrs[0]?.[0]) &&
          (!v.bg || v.bg === attrs[1]?.[0]) &&
          (!v.max || amount <= scale('TON', BigInt(v.max))) &&
          (!v.pct || (base > 0n && amount * 100n <= base * BigInt(100 - v.pct)))
      )
      .map(v => v.uId)
  )
  if (users.size)
    await t.notice.createMany({
      data: [...users].map(uId => ({ uId, nId, msg: 'Снайпер · ' + nId + ' за ' + price(pr, cur) }))
    })
  const rare = Number.parseFloat(attrs[0]?.[1]) <= 1
  await t.pulse.create({ data: { nId, cId, cur, pr, op: base && amount < base ? 'low' : rare ? 'rare' : op } })
}
export const settleSale = async (t: Tx, l: Listing, buyer: string, pr: bigint, bp: number, oId: string) => {
  const { id, nId, cId, ownerId: seller, cur } = l
  const { fee, net } = split(pr, bp)
  const base = await floor(t, cId, id),
    amount = scale(cur, pr)
  const cutPct = base > amount ? Number(((base - amount) * 100n) / base) : 0
  await t.ledgerEntry.createMany({
    data: [{ uId: buyer, amt: -pr }, { uId: seller, amt: net }, ...(fee ? [{ uId: '$fees', amt: fee }] : [])].map(v => ({
      ...v,
      cur,
      oId
    }))
  })
  await t.listing.update({ where: { id }, data: { status: 'SOLD', buyer: null, bp: null, until: null } })
  await t.nft.update({ where: { id: nId, ownerId: seller, status: 'LISTED' }, data: { ownerId: buyer, status: 'HELD' } })
  await t.bid.deleteMany({ where: { lId: id } })
  const prev = await t.priceHistory.aggregate({ where: { cId, cur }, _max: { pr: true } })
  await t.priceHistory.create({ data: { id, nId, cId, buyer, seller, pr, cur, cutPct } })
  await t.pulse.create({ data: { op: prev._max.pr && pr > prev._max.pr ? 'record' : 'sold', nId, cId, pr, cur } })
  await message(t, seller, nId, 'Продан подарок ' + nId + ' за ' + price(pr, cur))
}
export const listing = async (t: Tx, id: string) => {
  await t.$queryRaw`SELECT id FROM "Listing" WHERE id=${id} FOR UPDATE`
  return t.listing.findUniqueOrThrow({ where: { id } })
}
export const basket = async (t: Tx, uId: string, d: Cmd, changed: Set<string>) => {
  ok(d.parts?.length === d.ids.length && d.ids.length <= 12 && new Set(d.ids).size === d.ids.length)
  const bp = (await t.setting.findUnique({ where: { id: 'main' } }))?.bp ?? 500
  ok(bp === d.bp, 'Комиссия изменилась')
  const rows: Listing[] = []
  for (const id of [...d.ids].sort()) {
    const l = await listing(t, id),
      v = d.parts[d.ids.indexOf(id)]
    ok(
      l.ownerId !== uId && l.status === 'LISTED' && l.cur === v.cur && l.pr === BigInt(v.pr),
      'Состав или цена корзины изменились'
    )
    rows.push(l)
  }
  await t.bid.deleteMany({ where: { uId, lId: { in: d.ids } } })
  for (const cur of ['TON', 'XTR']) {
    const total = rows.reduce((a, v) => (v.cur === cur ? a + v.pr : a), 0n)
    if (total) await funds(t, uId, cur, total)
  }
  for (const l of rows) {
    await settleSale(t, l, uId, l.pr, bp, d.key)
    changed.add(l.cId)
  }
}
export const bargain = async (t: Tx, uId: string, d: Cmd, changed: Set<string>) => {
  const revId = d.ids[0],
    ref = await t.bid.findUnique({ where: { revId } })
  ok(ref && [ref.seller, ref.uId].includes(uId), 'Предложение недоступно')
  if (uId !== ref.uId) await lock(t, ref.uId)
  const l = await listing(t, ref.lId)
  const b = await t.bid.findUnique({ where: { revId } })
  ok(b && l.ownerId === b.seller && b.until > new Date(), 'Предложение изменилось или истекло')
  const peer = uId === b.seller ? b.uId : b.seller
  if (d.op === 'reject') {
    await t.bid.delete({ where: { revId } })
    await message(t, peer, l.nId, 'Предложение закрыто · ' + l.nId)
    return
  }
  ok(l.status === 'LISTED' && l.cur === b.cur && uId === (b.counter ? b.uId : b.seller))
  const bp = (await t.setting.findUnique({ where: { id: 'main' } }))?.bp ?? 500
  if (d.op === 'counter') {
    const pr = BigInt(d.amt ?? 0)
    ok(!b.counter && pr > b.pr && pr <= l.pr && d.bp === bp)
    await t.bid.update({
      where: { revId },
      data: { revId: d.key, bp, pr, counter: true, until: new Date(Date.now() + 900000) }
    })
    await message(t, peer, l.nId, 'Встречная цена · ' + l.nId + ' за ' + price(pr, b.cur))
    return
  }
  ok(
    d.op === 'accept' && b.pr === BigInt(d.amt ?? 0) && b.cur === d.cur && bp === d.bp && bp === b.bp && b.pr <= l.pr,
    'Обновите условия'
  )
  await funds(t, b.uId, b.cur, b.pr, l.id)
  await settleSale(t, l, b.uId, b.pr, bp, d.key)
  await message(t, b.uId, l.nId, 'Покупка по предложению · ' + l.nId)
  changed.add(l.cId)
}
