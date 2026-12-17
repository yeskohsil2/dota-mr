import { Api, type TelegramClient } from 'telegram'
import { Raw } from 'telegram/events'
import { Queue, Worker } from 'bullmq'
import type { Redis } from 'ioredis'
type GiftRef = { msg: number; gift: string }
export const eligible = (s: Api.SavedStarGift, vault: string, since: number) =>
  s.gift instanceof Api.StarGift &&
  s.fromId instanceof Api.PeerUser &&
  s.fromId.userId.toString() !== vault &&
  !s.refunded &&
  s.date > since &&
  !!s.msgId &&
  s.msgId > 0 &&
  !!s.convertStars?.isPositive()
export const incoming = (u: Api.TypeUpdate, since: number): GiftRef | undefined => {
  if (!(u instanceof Api.UpdateNewMessage)) return
  const m = u.message
  if (!(m instanceof Api.MessageService) || m.out || m.date <= since || !(m.peerId instanceof Api.PeerUser)) return
  const a = m.action
  if (a instanceof Api.MessageActionStarGift && a.gift instanceof Api.StarGift && !a.refunded && !a.converted && !a.upgraded)
    return { msg: m.id, gift: a.gift.id.toString() }
}
export const convert = async (cl: TelegramClient, vault: string, since: number, { msg, gift }: GiftRef) => {
  const stargift = new Api.InputSavedStarGiftUser({ msgId: msg })
  const { gifts } = await cl.invoke(new Api.payments.GetSavedStarGift({ stargift: [stargift] }))
  const s = gifts[0]
  if (!s || s.msgId !== msg || s.gift.id.toString() !== gift || !eligible(s, vault, since)) return
  if (!(await cl.invoke(new Api.payments.ConvertStarGift({ stargift })))) throw Error('Conversion rejected')
  return s.convertStars!.toString()
}
export const autoStars = async (
  cl: TelegramClient,
  vault: string,
  rd: Redis,
  connection: { url: string },
  alert: (msg: string) => Promise<void>
) => {
  const name = 'stars-' + vault,
    key = name + ':since'
  if (!(await rd.exists(key))) {
    const { date } = await cl.invoke(new Api.help.GetConfig())
    await rd.set(key, String(date), 'NX')
  }
  const since = Number(await rd.get(key))
  if (!Number.isSafeInteger(since) || since <= 0) throw Error('Invalid gift cutoff')
  const q = new Queue<GiftRef>(name, { connection })
  const worker = new Worker<GiftRef>(
    name,
    async job => {
      try {
        return await convert(cl, vault, since, job.data)
      } catch (e) {
        if (e instanceof Error && 'seconds' in e && Number(e.seconds) > 0) {
          await worker.rateLimit((Number(e.seconds) + 1) * 1000)
          throw Worker.RateLimitError()
        }
        throw Error('Conversion failed')
      }
    },
    { connection, concurrency: 1, limiter: { max: 2, duration: 1000 } }
  )
  q.on('error', () => console.error('Gift queue unavailable'))
  worker.on('error', () => console.error('Conversion worker unavailable'))
  worker.on('completed', (job, amount) => {
    if (!amount) void job.remove().catch(() => console.error('Gift check cleanup failed'))
  })
  worker.on('failed', job => {
    if (job && job.attemptsMade >= 6)
      void alert('Проверьте обмен подарка в хранилище · ' + job.data.msg).catch(() => console.error('Alert failed'))
  })
  const add = (d: GiftRef) =>
    q.add('convert', d, {
      jobId: 'gift-' + d.msg,
      attempts: 6,
      backoff: { type: 'exponential', delay: 3000 },
      removeOnComplete: { age: 2592000 },
      removeOnFail: { age: 2592000 }
    })
  const handle = (u: Api.TypeUpdate) => {
    const d = incoming(u, since)
    if (d) void add(d).catch(() => console.error('Gift check deferred'))
  }
  const raw = new Raw({ types: [Api.UpdateNewMessage] })
  cl.addEventHandler(handle, raw)
  const sync = async (s: Api.SavedStarGift) => {
    if (eligible(s, vault, since)) await add({ msg: s.msgId!, gift: s.gift.id.toString() })
  }
  return {
    sync,
    close: async () => {
      cl.removeEventHandler(handle, raw)
      await worker.close()
      await q.close()
    }
  }
}
