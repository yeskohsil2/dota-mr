import { funds, listed, message, bargain, basket, settleSale } from './trade'
import { recordFloors } from './floor'
import { chatKey } from './chat'
import { rd, db, ok, lock, post, live } from './db'
import { isDeepStrictEqual } from 'node:util'
import { cfg } from './cfg'
import { type Cmd } from '@/idx'
export const act = async (uId: string, d: Cmd) => {
  const { key, ids, op, cur, bp } = d,
    id = ids[0],
    pr = BigInt(d.amt ?? 0),
    adm = uId === cfg.ADM
  const r = await db.$transaction(
    async t => {
      const changed = new Set<string>()
      await lock(t, key)
      const prev = await t.order.findUnique({ where: { id: key } })
      if (prev) {
        ok(prev.uId === uId && prev.op === op && isDeepStrictEqual(prev.body, d))
        return false
      }
      if (op === 'wd') ok(await rd.exists(chatKey(uId)), 'Сначала проверьте чат с @' + cfg.VAULT)
      await t.order.create({ data: { id: key, uId, op, body: d } })
      await lock(t, uId)
      const available = () => funds(t, uId, cur, pr)
      if (op === 'cart') await basket(t, uId, d, changed)
      else if (['counter', 'accept', 'reject'].includes(op)) await bargain(t, uId, d, changed)
      else if (op === 'fee') {
        ok(adm && bp !== undefined)
        await t.setting.upsert({ where: { id: 'main' }, create: { id: 'main', bp }, update: { bp } })
      } else if (op === 'retry') {
        ok(adm)
        await t.withdrawal.update({ where: { id, status: 'PAID' }, data: { status: 'QUEUED' } })
      } else if (op === 'ntf') await t.user.update({ where: { id: uId }, data: { ntf: id === 'on' } })
      else if (op === 'dep' || op === 'cash') {
        const w = await t.wallet.findUnique({ where: { uId } })
        ok(pr > 0n && (cur === 'TON' ? w : op === 'dep' && pr <= 10000n), 'Проверьте сумму и кошелёк')
        if (op === 'dep')
          await t.deposit.create({ data: { id: key, uId, address: cur === 'TON' ? w!.address : 'XTR', amt: pr } })
        else {
          ok(id === w!.address)
          await available()
          await t.cash.create({ data: { id: key, uId, amt: pr, address: w!.address } })
          await post(t, key, cur, uId, '$pending', pr)
        }
      } else if (op === 'settle') {
        ok(adm && d.hash)
        const a = await t.cash.findUniqueOrThrow({ where: { id } })
        ok(!a.hash)
        ok((await t.cash.updateMany({ where: { id, hash: null }, data: { hash: d.hash } })).count === 1)
        await post(t, key, 'TON', '$pending', '$external', a.amt)
      } else if (op === 'fav') {
        const where = { uId, nId: id }
        if (d.liked === false) await t.favorite.deleteMany({ where })
        else if (d.liked || !(await t.favorite.deleteMany({ where })).count) {
          ok(await t.nft.count({ where: { id, OR: [{ ownerId: uId }, { status: 'LISTED' }] } }))
          await t.favorite.upsert({ where: { uId_nId: where }, create: where, update: {} })
        }
      } else if (op === 'sell' || op === 'wd') {
        for (const nId of [...ids].sort()) {
          await t.$queryRaw`SELECT id FROM "Nft" WHERE id=${nId} FOR UPDATE`
          const it = await t.nft.findUniqueOrThrow({ where: { id: nId } })
          ok(it.ownerId === uId && it.status === 'HELD')
          if (op === 'wd' && it.wdUntil && it.wdUntil.getTime() > Date.now())
            throw Object.assign(
              new Error(
                'Telegram временно заблокировал вывод NFT до ' +
                  it.wdUntil.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }) +
                  ' МСК'
              ),
              { statusCode: 409 }
            )
          await t.nft.update({ where: { id: nId }, data: { status: op === 'sell' ? 'LISTED' : 'PENDING' } })
          if (op === 'wd') {
            ok(ids.length === 1)
            const free = cfg.FREE_WITHDRAW
            ok((d.freeWd ?? false) === free, 'Стоимость вывода изменилась. Обновите приложение')
            await t.withdrawal.create({ data: { id: key, uId, nId, free, status: free ? 'QUEUED' : 'PENDING' } })
          } else {
            ok(pr > 0n)
            changed.add(it.cId)
            const ls = await t.listing.create({ data: { ownerId: uId, nId, cId: it.cId, pr, cur } })
            await listed(t, await t.listing.update({ where: { id: ls.id }, data: { status: 'LISTED' } }), 'listed')
          }
        }
      } else {
        await t.$queryRaw`SELECT id FROM "Listing" WHERE id=${id} FOR UPDATE`
        const l = await t.listing.findUniqueOrThrow({ where: { id } })
        const { nId, ownerId, cId, status } = l,
          free = status === 'LISTED' || (status === 'RESERVED' && l.until && +l.until <= Date.now())
        if (op !== 'offer') changed.add(cId)
        if (['cancel', 'freeze', 'reprice'].includes(op)) await t.bid.deleteMany({ where: { lId: id } })
        const upd = (s: 'LISTED' | 'FROZEN' | 'SOLD' | 'CANCELLED') =>
          t.listing.update({ where: { id }, data: { status: s, buyer: null, bp: null, until: null } })
        if (op === 'freeze') {
          ok(adm && status !== 'SOLD' && status !== 'CANCELLED')
          await upd(status === 'FROZEN' ? 'LISTED' : 'FROZEN')
        } else if (op === 'reprice') {
          ok(free && ownerId === uId && cur === l.cur && pr > 0n)
          const fresh = await t.listing.update({
            where: { id },
            data: { pr, status: 'LISTED', buyer: null, bp: null, until: null }
          })
          if (pr !== l.pr) await listed(t, fresh, 'price')
        } else if (op === 'cancel') {
          ok(free && ownerId === uId)
          await upd('CANCELLED')
          await t.nft.update({ where: { id: nId }, data: { status: 'HELD' } })
        } else {
          ok(ownerId !== uId && l.cur === cur)
          if (op === 'offer') {
            ok(d.binding && free && pr > 0n && pr < l.pr, 'Обновите приложение и проверьте условия ставки')
            await funds(t, uId, cur, pr, id)
            const data = {
              seller: ownerId,
              revId: key,
              cur,
              pr,
              counter: false,
              bp: (await t.setting.findUnique({ where: { id: 'main' } }))?.bp ?? 500,
              until: new Date(Date.now() + 900000)
            }
            await t.bid.upsert({ where: { uId_lId: { uId, lId: id } }, create: { uId, lId: id, ...data }, update: data })
            await message(t, ownerId, nId, 'Предложение · ' + nId)
          } else {
            ok(l.pr === pr, 'Цена изменилась')
            const reserved = status === 'RESERVED' && l.buyer === uId && l.until && +l.until > Date.now()
            if (op === 'reserve') {
              ok(free || reserved, 'Лот занят')
              if (free) {
                await t.bid.deleteMany({ where: { uId, lId: id } })
                await available()
                await t.listing.update({
                  where: { id },
                  data: {
                    buyer: uId,
                    until: new Date(Date.now() + 120000),
                    status: 'RESERVED',
                    bp: (await t.setting.findUnique({ where: { id: 'main' } }))?.bp ?? 500
                  }
                })
              }
            } else {
              ok(op === 'buy' && reserved && bp === l.bp, 'Бронь истекла или комиссия изменилась')
              await funds(t, uId, cur, pr, id)
              await settleSale(t, l, uId, pr, bp, key)
            }
          }
        }
      }
      await recordFloors(t, changed)
      return true
    },
    { timeout: 15000 }
  )
  if (
    r &&
    [
      'cart',
      'accept',
      'reject',
      'counter',
      'buy',
      'reserve',
      'fee',
      'cancel',
      'reprice',
      'freeze',
      'sell',
      'offer',
      'settle'
    ].includes(op)
  )
    await live()
  return key
}
