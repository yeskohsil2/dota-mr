import { TelegramClient, Api } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'
import { LogLevel } from 'telegram/extensions/Logger.js'
import { autoStars } from './stars'
import { chatPeer } from './chat'
import { Worker } from 'bullmq'
import { z } from 'zod'
import { db, rd, connection, run, live, ok } from '../api/db'
import { cfg } from '../api/cfg'
import { notify, failFree, claimWd } from '../bot/idx'
const env = z
  .object({
    SESSION_STRING: z.string().min(10),
    API_ID: z.coerce.number().int().positive(),
    TRANSFER_CAP: z.coerce.number().int().nonnegative().default(0),
    API_HASH: z.string().min(16)
  })
  .parse(process.env)
const cl = new TelegramClient(new StringSession(env.SESSION_STRING), env.API_ID, env.API_HASH, {
  autoReconnect: true,
  connectionRetries: 10,
  floodSleepThreshold: 0,
  requestRetries: 1
})
cl.setLogLevel(LogLevel.NONE)
const start = async () => {
  await cl.connect()
  ok(await cl.isUserAuthorized())
  const me = await cl.getMe()
  ok(!me.bot && me.username?.toLowerCase() === cfg.VAULT.toLowerCase(), 'Проверьте VAULT и SESSION_STRING')
  const stars = await autoStars(cl, me.id.toString(), rd, connection, msg => notify(cfg.ADM, msg))
  const peer = chatPeer(cl)
  const chat = new Worker<{ uId: string; vault: string }, boolean>(
    'chat',
    async job => {
      if (Date.now() - job.timestamp > 8000 || job.data.vault !== cfg.VAULT) throw Error('Expired')
      return !!(await peer(job.data.uId).catch(() => {
        throw Error('Chat unavailable')
      }))
    },
    { connection, concurrency: 3, limiter: { max: 6, duration: 1000 } }
  )
  chat.on('error', () => console.error('Chat queue unavailable'))
  const sync = async () => {
    if (!cl.connected) await cl.connect()
    let offset = ''
    do {
      const page: Api.payments.SavedStarGifts = await cl.invoke(
        new Api.payments.GetSavedStarGifts({ peer: new Api.InputPeerSelf(), offset, limit: 100 })
      )
      for (const saved of page.gifts) {
        const { gift: g, msgId: msg, fromId, refunded } = saved
        if (g instanceof Api.StarGift) {
          await stars.sync(saved)
          continue
        }
        if (!(g instanceof Api.StarGiftUnique) || !(fromId instanceof Api.PeerUser) || !msg || refunded) continue
        const id = g.slug,
          ownerId = fromId.userId.toString(),
          cId = id.split('-')[0]
        if (!(await db.user.findUnique({ where: { id: ownerId } }))) continue
        const it = await db.nft.findUnique({ where: { id } })
        if (it && (it.status !== 'WITHDRAWN' || it.msg === msg)) continue
        const attr = [Api.StarGiftAttributeModel, Api.StarGiftAttributeBackdrop, Api.StarGiftAttributePattern].map(kind => {
          const a = g.attributes.find(v => v instanceof kind)
          return a && 'rarityPermille' in a ? [a.name, a.rarityPermille / 10 + '%'] : ['', '']
        })
        const model = g.attributes.find(a => a instanceof Api.StarGiftAttributeModel)
        const doc = model?.document
        const thumb = doc instanceof Api.Document && doc.thumbs?.find(a => a instanceof Api.PhotoSize)
        const bytes =
          thumb && doc instanceof Api.Document
            ? await cl.downloadMedia(new Api.MessageMediaDocument({ document: doc }), { thumb })
            : null
        const img =
          Buffer.isBuffer(bytes) && bytes.length
            ? 'data:image/webp;base64,' + bytes.toString('base64')
            : 'https://nft.fragment.com/gift/' + id.toLowerCase() + '.medium.jpg'
        const data = { id, cId, ownerId, msg, attr, status: 'HELD', img }
        await db.collection.upsert({ where: { id: cId }, create: { id: cId, name: g.title }, update: {} })
        await db.nft.upsert({ where: { id }, create: data, update: data })
        await notify(ownerId, 'Зачислен подарок ' + id)
        await live()
      }
      offset = page.nextOffset ?? ''
    } while (offset)
    await rd.set('ub', 'online', 'EX', 120)
  }
  const loop = async () => {
    let delay = 30
    try {
      await sync()
    } catch (e) {
      delay = e instanceof Error && 'seconds' in e ? Number(e.seconds) + 1 : 60
    }
    setTimeout(loop, delay * 1000)
  }
  void loop()
  const worker = new Worker<{ id: string }>(
    'wd',
    async job => {
      const { id } = job.data,
        w = await db.withdrawal.findUniqueOrThrow({ where: { id } })
      if (w.status !== 'QUEUED' || (w.free ? !!w.charge : !w.charge)) return
      const it = await db.nft.findUniqueOrThrow({ where: { id: w.nId, ownerId: w.uId, status: 'PENDING' } })
      ok(it.msg)
      let sending = false
      try {
        const toId = await peer(w.uId)
        ok(toId instanceof Api.InputPeerUser && toId.userId.toString() === w.uId)
        const stargift = new Api.InputSavedStarGiftUser({ msgId: it.msg })
        const info = await cl.invoke(new Api.payments.GetSavedStarGift({ stargift: [stargift] }))
        const saved = info.gifts[0]
        ok(saved && saved.gift instanceof Api.StarGiftUnique && saved.gift.slug === it.id)
        const cost = Number(saved.transferStars ?? 0)
        ok(cost <= env.TRANSFER_CAP)
        const invoice = new Api.InputInvoiceStarGiftTransfer({ stargift, toId })
        const form = cost ? await cl.invoke(new Api.payments.GetPaymentForm({ invoice })) : null
        if (form)
          ok(
            form instanceof Api.payments.PaymentFormStarGift &&
              form.invoice.currency === 'XTR' &&
              form.invoice.prices.reduce((a, v) => a + Number(v.amount), 0) === cost
          )
        if (!(await claimWd(id))) return
        sending = true
        await live()
        if (form) {
          const paid = await cl.invoke(new Api.payments.SendStarsForm({ formId: form.formId, invoice }))
          ok(paid instanceof Api.payments.PaymentResult)
        } else await cl.invoke(new Api.payments.TransferStarGift({ stargift, toId }))
        await db.$transaction([
          db.nft.update({ where: { id: it.id, ownerId: w.uId, status: 'PENDING' }, data: { status: 'WITHDRAWN' } }),
          db.withdrawal.update({ where: { id, status: 'SENDING' }, data: { status: 'WITHDRAWN' } })
        ])
        await run(notify(w.uId, 'Подарок отправлен ' + it.id))
      } catch (e) {
        if (sending && !(e instanceof Error && 'errorMessage' in e)) {
          await db.withdrawal.update({ where: { id, status: 'SENDING' }, data: { status: 'REVIEW' } })
          await notify(cfg.ADM, 'Сверьте перевод ' + id)
          return
        }
        if (sending) await db.withdrawal.update({ where: { id, status: 'SENDING' }, data: { status: 'QUEUED' } })
        if (job.attemptsMade < 5) {
          if (e instanceof Error && 'seconds' in e) await new Promise(r => setTimeout(r, 1000 * (Number(e.seconds) + 1)))
          throw new Error('Transfer rejected')
        }
        if (w.free) {
          if (await failFree(id)) await notify(w.uId, 'Не удалось отправить подарок. Он снова в инвентаре')
        } else await db.withdrawal.update({ where: { id, status: 'QUEUED' }, data: { status: 'REFUNDING' } })
        await notify(cfg.ADM, 'Сбой перевода ' + id)
      } finally {
        await live()
      }
    },
    { connection, concurrency: 1 }
  )
  worker.on('error', () => console.error('Queue unavailable'))
}
run(start(), () => process.exit(1))
