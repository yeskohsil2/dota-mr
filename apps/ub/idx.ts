import { detach, outside } from './stock'
import { wdForm, recheck, sendGift } from './transfer'
import { receive, reason, transferWait } from './gift'
import { TelegramClient, Api } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'
import { LogLevel } from 'telegram/extensions/Logger.js'
import { autoStars } from './stars'
import { chatPeer } from './chat'
import { Worker } from 'bullmq'
import { z } from 'zod'
import { db, rd, connection, run, live, ok } from '../api/db'
import { cfg } from '../api/cfg'
import { notify, failFree, claimWd, holdWd, notifyHold } from '../bot/idx'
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
let stage = 'connect'
const start = async () => {
  console.info('ub starting')
  await cl.connect()
  stage = 'authorization'
  ok(await cl.isUserAuthorized())
  stage = 'vault'
  const me = await cl.getMe()
  ok(!me.bot && me.username?.toLowerCase() === cfg.VAULT.toLowerCase(), 'Проверьте VAULT и SESSION_STRING')
  stage = 'stars'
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
  const vault = me.id.toString()
  let absent = new Map<string, number>(),
    sendingId = '',
    cursor = ''
  const sync = async () => {
    const seen = new Map<string, Api.SavedStarGift>(),
      offsets = new Set<string>()
    let total = 0,
      expected = 0
    const counts = { ignored: 0, noSender: 0, noMessage: 0, known: 0, unknownUser: 0, credited: 0, regular: 0 }
    stage = 'connect'
    if (!cl.connected) await cl.connect()
    let offset = ''
    do {
      ok(!offsets.has(offset))
      offsets.add(offset)
      stage = 'GetSavedStarGifts'
      const page: Api.payments.SavedStarGifts = await cl.invoke(
        new Api.payments.GetSavedStarGifts({ peer: new Api.InputPeerSelf(), offset, limit: 100 })
      )
      expected = Math.max(expected, page.count)
      total += page.gifts.length
      for (const saved of page.gifts) {
        if (saved.gift instanceof Api.StarGiftUnique && !saved.refunded) seen.set(saved.gift.slug, saved)
        if (saved.gift instanceof Api.StarGift) {
          stage = 'stars'
          counts.regular++
          await stars.sync(saved)
          continue
        }
        stage = 'receive'
        const r = await receive(saved)
        if (typeof r === 'string') {
          counts[r]++
          continue
        }
        counts.credited++
        stage = 'publish'
        await live()
        void run(notify(r.ownerId, 'Зачислен подарок ' + r.id))
      }
      offset = page.nextOffset ?? ''
    } while (offset)
    stage = 'stock'
    if (total >= expected) {
      const rows = await db.nft.findMany({
        where: { status: { in: ['HELD', 'PENDING', 'LISTED'] }, msg: { not: null } },
        orderBy: { id: 'asc' },
        select: { id: true, msg: true, ownerId: true, status: true, wdUntil: true }
      })
      const missing = new Map<string, number>()
      let probes = 0
      const start = rows.findIndex(v => v.id === cursor) + 1
      if (start) rows.push(...rows.splice(0, start))
      for (const it of rows) {
        const { id, msg, ownerId, wdUntil } = it
        if (!msg || sendingId === id) continue
        const saved = seen.get(id)
        if (!saved) missing.set(id, msg)
        if (probes >= 10) continue
        try {
          if (!saved) {
            if (absent.get(id) !== msg) continue
            cursor = id
            probes++
            const ref = { id, msg, ownerId }
            const result = await outside(cl, ref, vault)
            if (!result || sendingId === id || !(await detach(ref, result === 'delivered'))) continue
            console.info('ub manual transfer', JSON.stringify({ id, result }))
            await live()
            if (result === 'delivered') void run(notify(ownerId, 'Передача подарка подтверждена в Telegram · ' + id))
            else void run(notify(cfg.ADM, 'Подарок отсутствует в хранилище, проверьте получателя · ' + id))
            continue
          }
          if (it.status !== 'HELD' || !wdUntil || +wdUntil <= Date.now() || saved.msgId !== msg) continue
          if (!(await rd.set('wd:probe:' + vault + ':' + msg, '1', 'EX', 300, 'NX'))) continue
          cursor = id
          probes++
          const toId = await peer(ownerId)
          if (!toId || toId.userId.toString() !== ownerId) continue
          const until = await recheck(cl, saved, toId, env.TRANSFER_CAP)
          if (until === undefined || (until && Math.abs(+wdUntil - +until) < 3000)) continue
          const r = await db.nft.updateMany({
            where: { id, ownerId, msg, wdUntil, status: 'HELD' },
            data: { wdUntil: until }
          })
          if (r.count) {
            await live()
            if (!until) void run(notify(ownerId, 'Блокировка снята. Можно повторить вывод ' + id))
          }
        } catch (e) {
          if (e instanceof Error && 'seconds' in e) throw e
          console.warn('ub stock check', JSON.stringify({ id, code: reason(e) }))
        }
      }
      absent = missing
    } else {
      absent.clear()
      console.warn('ub incomplete inventory', JSON.stringify({ expected, total }))
    }
    stage = 'redis'
    await rd.set('ub', 'online', 'EX', 120)
    console.info('ub sync', JSON.stringify(counts))
  }
  const loop = async () => {
    const slow = setTimeout(() => console.warn('ub slow', stage), 45000)
    let delay = 30
    try {
      await sync()
    } catch (e) {
      absent.clear()
      delay = e instanceof Error && 'seconds' in e ? Number(e.seconds) + 1 : 60
      console.error('ub sync failed', stage, reason(e), 'retrySeconds', delay)
    } finally {
      clearTimeout(slow)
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
      let sending = false,
        step = 'recipient',
        cost: number | null = null
      try {
        const toId = await peer(w.uId)
        ok(toId instanceof Api.InputPeerUser && toId.userId.toString() === w.uId)
        step = 'GetSavedStarGift'
        const stargift = new Api.InputSavedStarGiftUser({ msgId: it.msg })
        const info = await cl.invoke(new Api.payments.GetSavedStarGift({ stargift: [stargift] }))
        step = 'verifyGift'
        const saved = info.gifts[0]
        ok(
          saved &&
            !saved.refunded &&
            saved.msgId === it.msg &&
            saved.gift instanceof Api.StarGiftUnique &&
            saved.gift.slug === it.id
        )
        const owner = saved.gift.ownerId
        ok(!owner || (owner instanceof Api.PeerUser && owner.userId.toString() === vault))
        step = 'transferCap'
        cost = Number(saved.transferStars ?? 0)
        ok(Number.isSafeInteger(cost) && cost >= 0 && cost <= env.TRANSFER_CAP)
        step = 'GetPaymentForm'
        const form = cost ? await wdForm(cl, stargift, toId, env.TRANSFER_CAP, cost) : null
        step = 'claim'
        if (!(await claimWd(id))) return
        console.info('ub withdrawal', JSON.stringify({ id, attempt: job.attemptsMade + 1, cost, cap: env.TRANSFER_CAP }))
        sending = true
        sendingId = it.id
        await live()
        await sendGift(cl, stargift, toId, env.TRANSFER_CAP, form, (v, price) => {
          step = v
          if (price !== undefined) cost = price
        })
        step = 'confirm'
        await db.$transaction([
          db.nft.update({
            where: { id: it.id, ownerId: w.uId, msg: it.msg, status: 'PENDING' },
            data: { status: 'WITHDRAWN', wdUntil: null }
          }),
          db.withdrawal.update({ where: { id, status: 'SENDING' }, data: { status: 'WITHDRAWN' } })
        ])
        await run(notify(w.uId, 'Подарок отправлен ' + it.id))
      } catch (e) {
        const code = reason(e),
          waitSeconds = transferWait(code)
        const retryAt = waitSeconds === undefined ? undefined : new Date(Date.now() + waitSeconds * 1000).toISOString()
        console.error(
          'ub withdrawal failed',
          JSON.stringify({
            id,
            attempt: job.attemptsMade + 1,
            step,
            cost,
            cap: env.TRANSFER_CAP,
            code,
            waitSeconds,
            retryAt
          })
        )
        if (retryAt && waitSeconds && ['GetPaymentForm', 'SendStarsForm', 'TransferStarGift'].includes(step)) {
          const until = new Date(retryAt)
          if (await holdWd(id, sending ? 'SENDING' : 'QUEUED', until)) {
            await live()
            await run(notifyHold(w.uId, it.id, until, w.free))
          }
          return
        }
        if (sending && step !== 'GetPaymentForm' && !(e instanceof Error && 'errorMessage' in e)) {
          await db.withdrawal.update({ where: { id, status: 'SENDING' }, data: { status: 'REVIEW' } })
          await notify(cfg.ADM, 'Сверьте перевод ' + id)
          return
        }
        if (sending) await db.withdrawal.update({ where: { id, status: 'SENDING' }, data: { status: 'QUEUED' } })
        if (job.attemptsMade < 5) {
          if (e instanceof Error && 'seconds' in e) await new Promise(r => setTimeout(r, 1000 * (Number(e.seconds) + 1)))
          throw new Error(step + ' ' + code)
        }
        if (w.free) {
          if (await failFree(id)) await notify(w.uId, 'Не удалось отправить подарок. Он снова в инвентаре')
        } else await db.withdrawal.update({ where: { id, status: 'QUEUED' }, data: { status: 'REFUNDING' } })
        await notify(cfg.ADM, `Сбой перевода ${id} · ${step} · ${code}${retryAt ? ' · Передача доступна с ' + retryAt : ''}`)
      } finally {
        sendingId = ''
        await live()
      }
    },
    { connection, concurrency: 1 }
  )
  worker.on('error', () => console.error('Queue unavailable'))
}
start().catch((e: unknown) => {
  console.error('ub startup failed', stage, reason(e))
  process.exit(1)
})
