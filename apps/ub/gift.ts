import { Api } from 'telegram'
import { db } from '../api/db'
export const receive = async ({ gift: g, msgId: msg, fromId, refunded }: Api.SavedStarGift) => {
  if (!(g instanceof Api.StarGiftUnique) || refunded) return 'ignored'
  if (!(fromId instanceof Api.PeerUser)) return 'noSender'
  if (!msg) return 'noMessage'
  const id = g.slug,
    ownerId = fromId.userId.toString(),
    cId = id.split('-')[0]
  const it = await db.nft.findUnique({ where: { id }, select: { status: true, msg: true } })
  if (it && (it.status !== 'WITHDRAWN' || it.msg === msg)) return 'known'
  if (!(await db.user.findUnique({ where: { id: ownerId }, select: { id: true } }))) return 'unknownUser'
  const attr = [Api.StarGiftAttributeModel, Api.StarGiftAttributeBackdrop, Api.StarGiftAttributePattern].map(kind => {
    const a = g.attributes.find(v => v instanceof kind)
    return a && 'rarityPermille' in a ? [a.name, a.rarityPermille / 10 + '%'] : ['', '']
  })
  const img = 'https://nft.fragment.com/gift/' + id.toLowerCase() + '.medium.jpg'
  const data = { id, cId, ownerId, msg, attr, status: 'HELD', img }
  await db.collection.upsert({ where: { id: cId }, create: { id: cId, name: g.title }, update: {} })
  const r = it
    ? await db.nft.updateMany({ where: { id, status: 'WITHDRAWN', msg: it.msg }, data })
    : await db.nft.createMany({ data: [data], skipDuplicates: true })
  return r.count ? { ownerId, id } : 'known'
}
export const reason = (e: unknown) => {
  if (!(e instanceof Error)) return 'UNKNOWN'
  const code = 'errorMessage' in e ? e.errorMessage : 'code' in e ? e.code : ''
  return typeof code === 'string' &&
    /^(?:P\d{4}|ECONNRESET|ETIMEDOUT|ECONNREFUSED|AUTH_KEY_UNREGISTERED|AUTH_KEY_DUPLICATED|SESSION_REVOKED|SESSION_EXPIRED|FLOOD_WAIT|RPC_CALL_FAIL|METHOD_INVALID|CONNECTION_NOT_INITED|USER_DEACTIVATED|TIMEOUT)$/.test(
      code
    )
    ? code
    : ['TypeError', 'RangeError', 'Error', 'RPCError', 'FloodWaitError'].includes(e.name)
      ? e.name
      : 'UNKNOWN'
}
