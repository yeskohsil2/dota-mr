import { Api, type TelegramClient } from 'telegram'
import { db, lock } from '../api/db'
import { recordFloors } from '../api/floor'
import { reason } from './gift'
export type WdRef = { id: string; ownerId: string; msg: number }
export const outside = async (cl: TelegramClient, it: WdRef, vault: string) => {
  const stargift = new Api.InputSavedStarGiftUser({ msgId: it.msg })
  try {
    const info = await cl.invoke(new Api.payments.GetSavedStarGift({ stargift: [stargift] }))
    if (info.gifts.length || info.count) return
  } catch (e) {
    if (
      ![
        'SAVED_GIFT_NOT_FOUND',
        'STARGIFT_NOT_FOUND',
        'MESSAGE_ID_INVALID',
        'SAVED_STAR_GIFT_INVALID',
        'STARGIFT_INVALID'
      ].includes(reason(e))
    )
      throw e
  }
  const { gift } = await cl.invoke(new Api.payments.GetUniqueStarGift({ slug: it.id }))
  if (!(gift instanceof Api.StarGiftUnique) || gift.slug !== it.id) return
  if (gift.ownerId instanceof Api.PeerUser) {
    const id = gift.ownerId.userId.toString()
    if (id === vault) return
    return id === it.ownerId ? 'delivered' : 'other'
  }
  return 'unknown'
}
const active = ['PENDING', 'PAID', 'QUEUED', 'SENDING', 'REVIEW', 'REFUNDING']
export const detach = (it: WdRef, delivered: boolean) =>
  db.$transaction(async t => {
    const { id: nId, ownerId: uId, msg } = it
    const w = await t.withdrawal.findFirst({ where: { nId, uId, status: { in: active } }, orderBy: { at: 'desc' } })
    if (w) {
      if (w.status === 'REFUNDING') return false
      await lock(t, w.id)
    }
    await t.$queryRaw`SELECT id FROM "Listing" WHERE "nId"=${nId} AND status IN ('LISTED','FROZEN','RESERVED') FOR UPDATE`
    await t.$queryRaw`SELECT id FROM "Nft" WHERE id=${nId} FOR UPDATE`
    const item = await t.nft.findUnique({ where: { id: nId, ownerId: uId, msg } })
    if (!item || !['HELD', 'PENDING', 'LISTED'].includes(item.status) || (item.status === 'PENDING') !== !!w) return false
    if (w) {
      const status = w.status === 'PENDING' ? 'EXPIRED' : delivered ? 'WITHDRAWN' : 'REVIEW'
      const updated = await t.withdrawal.updateMany({ where: { id: w.id, status: w.status }, data: { status } })
      if (!updated.count) return false
    }
    await t.nft.update({ where: { id: nId }, data: { status: delivered ? 'WITHDRAWN' : 'MISSING', wdUntil: null } })
    const ls = await t.listing.updateMany({
      where: { nId, status: { in: ['LISTED', 'FROZEN', 'RESERVED'] } },
      data: { status: 'CANCELLED', buyer: null, bp: null, until: null }
    })
    if (ls.count)
      await t.bid.deleteMany({
        where: { lId: { in: (await t.listing.findMany({ where: { nId }, select: { id: true } })).map(v => v.id) } }
      })
    if (ls.count) await recordFloors(t, [item.cId])
    return true
  })
