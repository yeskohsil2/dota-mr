import { held } from './trade'
import { member } from './member'
import { quotes } from './floor'
import { gzip } from 'node:zlib'
import { promisify } from 'node:util'
import { aliases, sessionCheck, hookCheck } from './guard'
import { attach } from './motion'
import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import rate from '@fastify/rate-limit'
import ws from '@fastify/websocket'
import files from '@fastify/static'
import { resolve } from 'node:path'
import { z } from 'zod'
import { consent } from './legal'
import { cmd, rule, DOC_REV } from '@/idx'
import { cfg } from './cfg'
import { db, rd, bal, run, lock } from './db'
import { act } from './mkt'
import { vInit } from './auth'
import { nonce, verify, tonBal } from './ton'
import { checkChat, closeChat } from './chat'
import { bot, invoice, promptChat } from '../bot/idx'
import type { Update } from 'grammy/types'
export const app = Fastify({ bodyLimit: 65536, requestTimeout: 15000, trustProxy: cfg.TRUST_PROXY ?? false })
const zip = promisify(gzip)
const origin = new URL(cfg.WEB_URL).origin
app.addHook('onRequest', async (req, res) => {
  res
    .header('X-Content-Type-Options', 'nosniff')
    .header('Referrer-Policy', 'no-referrer')
    .header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (req.url.startsWith('/api/') || req.url === '/hook') res.header('Cache-Control', 'private, no-store')
  if (req.url.startsWith('/api/') && req.headers.origin && req.headers.origin !== origin)
    return res.code(403).send({ error: 'Источник запрещён' })
})
await app.register(jwt, { secret: cfg.JWT_KEY, verify: { algorithms: ['HS256'] } })
await app.register(rate, {
  max: 180,
  timeWindow: 60000,
  redis: rd,
  allowList: req => req.routeOptions.url === '/*'
})
await app.register(ws, { options: { maxPayload: 2048, perMessageDeflate: false } })
attach(app, resolve('apps/web/public'))
await app.register(files, {
  root: resolve('apps/web/dist'),
  preCompressed: true,
  setHeaders(res, path) {
    if (path.includes('/assets/')) res.header('Cache-Control', 'public, max-age=31536000, immutable')
    if (path.includes('/motion/')) res.header('Cache-Control', 'public, max-age=604800')
  }
})
const json = (v: unknown) => JSON.stringify(v, (_, x: unknown) => (typeof x === 'bigint' ? String(x) : x))
app.setErrorHandler((e, req, res) => {
  const code = e instanceof z.ZodError ? 400 : e instanceof Error && 'statusCode' in e ? Number(e.statusCode) : 500
  res.code(code).send({
    error:
      code === 409 && e instanceof Error
        ? e.message
        : code === 401
          ? 'Откройте приложение заново'
          : code === 429
            ? 'Слишком много запросов'
            : 'Не удалось выполнить запрос'
  })
})
app.get('/tonconnect-manifest.json', async () => ({
  name: 'Dota Market',
  url: cfg.WEB_URL,
  iconUrl: cfg.WEB_URL + '/icon.png',
  privacyPolicyUrl: cfg.WEB_URL + '/privacy.html',
  termsOfUseUrl: cfg.WEB_URL + '/terms.html'
}))
app.get('/health', async () => {
  await db.$queryRaw`SELECT 1`
  return { ub: !!(await rd.get('ub')) }
})
app.post(
  '/hook',
  {
    config: { rateLimit: false },
    onRequest: async req => hookCheck(req.headers['x-telegram-bot-api-secret-token'], cfg.HOOK_KEY)
  },
  async req => {
    if (!bot.isInited()) await bot.init()
    await bot.handleUpdate(req.body as Update)
    return true
  }
)
const session = (sub: string, accepted: boolean, start = Date.now()) => ({
  accepted,
  token: app.jwt.sign({ sub, rev: DOC_REV, accepted, start }, { expiresIn: accepted ? '10m' : '1h' })
})
app.post('/api/auth', { bodyLimit: 24576, config: { rateLimit: { max: 30, timeWindow: 60000 } } }, async req => {
  const u = vInit(z.string().parse(req.body), cfg.BOT_TOKEN)
  if (!(await db.user.updateMany({ where: { id: u.id }, data: u })).count)
    await db.user.upsert({ where: { id: u.id }, create: u, update: u })
  return session(u.id, !!(await db.consent.findUnique({ where: { uId_rev: { uId: u.id, rev: DOC_REV } } })))
})
app.post('/api/accept', async req => {
  await req.jwtVerify()
  const claim = sessionCheck(req.user, false)
  const d = consent(claim, req.body)
  await db.consent.upsert({ where: { uId_rev: d }, create: d, update: {} })
  return session(d.uId, true, claim.start)
})
const sub = rd.duplicate()
await sub.subscribe('market')
const viewers = new Set<import('ws').WebSocket>()
const history = () => db.priceHistory.findMany({ orderBy: { at: 'desc' }, take: 5000 })
let recent: Promise<Awaited<ReturnType<typeof history>>> | undefined,
  until = 0
const trades = () => {
  if (!recent || Date.now() >= until) {
    until = Date.now() + 1000
    recent = Promise.resolve(history())
  }
  return recent
}
sub.on('message', (_, data) => {
  const msg = data === 'quotes' ? 'quotes' : 'update'
  if (msg === 'update') recent = undefined
  for (const w of viewers) if (w.readyState === 1 && w.bufferedAmount === 0) w.send(msg)
})
app.get(
  '/live',
  {
    websocket: true,
    onRequest: async (req, res) => {
      if (req.headers.origin !== origin || app.websocketServer.clients.size >= 2000) return res.code(403).send()
    }
  },
  w => {
    let tm = setTimeout(() => w.terminate(), 5000)
    w.on('error', () => w.terminate())
    w.on('close', () => {
      clearTimeout(tm)
      viewers.delete(w)
    })
    w.on('message', (data, binary) => {
      if (binary || viewers.has(w)) return w.close(1008)
      try {
        const claim = sessionCheck(app.jwt.verify(data.toString()))
        viewers.add(w)
        w.ping()
        clearTimeout(tm)
        tm = setTimeout(() => w.close(1008), Math.min(claim.exp * 1000, claim.start + 43200000) - Date.now())
      } catch {
        w.close(1008)
      }
    })
  }
)
await app.register(
  async api => {
    api.addHook('onRequest', async req => {
      await req.jwtVerify()
      const { sub } = sessionCheck(req.user)
      const route = req.routeOptions.url
      const limit = route === '/api/snap' ? 60 : route === '/api/act' ? 40 : 15
      const key = 'quota:' + sub + ':' + route
      const hits = await rd.multi().incr(key).expire(key, 60, 'NX').exec()
      if (!hits || hits[0][0] || hits[1][0]) throw Error('Quota unavailable')
      if (Number(hits[0][1]) > limit) throw Object.assign(Error('Rate limit'), { statusCode: 429 })
    })
    api.post('/renew', async req => {
      const { sub, start } = sessionCheck(req.user)
      return session(sub, true, start)
    })
    api.post('/chat', async (req, res) => {
      const { sub } = sessionCheck(req.user)
      const found = await checkChat(sub).catch(() => null)
      if (found === null) return res.code(503).send({ error: 'Проверка чата временно недоступна' })
      if (!found) void run(promptChat(sub))
      return { found }
    })
    api.get('/floors/:id', async req => {
      const { id } = z.object({ id: z.string().min(1).max(120) }).parse(req.params)
      const rows = await db.floorTick.findMany({ where: { cId: id }, orderBy: { id: 'desc' }, take: 600 })
      return rows
        .reverse()
        .map(r => ({ at: +r.at, v: r.pr === null ? null : Number(r.pr) / (r.cur === 'TON' ? 1e9 : r.rate) }))
    })
    api.get('/quotes', async req =>
      quotes(z.object({ since: z.coerce.number().int().nonnegative().default(0) }).parse(req.query).since)
    )
    api.get('/member/:id', async req =>
      member(
        (req.user as { sub: string }).sub,
        z.object({ id: z.coerce.number().int().positive().max(2147483647) }).parse(req.params).id
      )
    )
    api.post('/showcase', async req => {
      const id = (req.user as { sub: string }).sub
      const data = z
        .object({ pub: z.boolean(), showcase: z.array(z.string().max(120)).max(6) })
        .strict()
        .parse(req.body)
      if (
        (await db.nft.count({ where: { ownerId: id, id: { in: data.showcase }, status: { in: ['HELD', 'LISTED'] } } })) !==
        data.showcase.length
      )
        return Promise.reject(Object.assign(Error('Обновите витрину'), { statusCode: 409 }))
      await db.user.update({ where: { id }, data })
      return true
    })
    api.post('/rules', async req => {
      const uId = (req.user as { sub: string }).sub
      const v = z.union([rule, z.object({ remove: z.string().uuid() }).strict()]).parse(req.body)
      return db.$transaction(async t => {
        await lock(t, uId)
        if ('remove' in v) return t.rule.deleteMany({ where: { id: v.remove, uId } })
        if ((await t.rule.count({ where: { uId } })) >= 20)
          throw Object.assign(Error('Лимит 20 фильтров'), { statusCode: 409 })
        return t.rule.create({ data: { ...v, uId } })
      })
    })
    api.post('/act', async req => {
      const uId = (req.user as { sub: string }).sub,
        d = cmd.parse(req.body)
      const id = await act(uId, d)
      if (['cart', 'accept', 'buy'].includes(d.op)) recent = undefined
      return {
        id,
        url: (d.op === 'wd' && !d.freeWd) || (d.op === 'dep' && d.cur === 'XTR') ? await invoice(id, uId) : undefined
      }
    })
    api.get('/nonce', req => nonce((req.user as { sub: string }).sub).then(payload => ({ payload })))
    api.post('/proof', async req => {
      await verify((req.user as { sub: string }).sub, req.body)
      return true
    })
    api.post('/unlink', async req => db.wallet.deleteMany({ where: { uId: (req.user as { sub: string }).sub } }))
    api.get('/wallet', async req => {
      const w = await db.wallet.findUniqueOrThrow({ where: { uId: (req.user as { sub: string }).sub } })
      return { amount: await tonBal(w.address) }
    })
    api.get('/snap', async (req, res) => {
      const uId = (req.user as { sub: string }).sub,
        adm = uId === cfg.ADM
      const [u, w, s, items, ls, hist, fav, wd, ops, off, dep, ton, stars, cash, rules, pulse, holdTon, holdXtr] =
        await Promise.all([
          db.user.findUniqueOrThrow({ where: { id: uId } }),
          db.wallet.findUnique({ where: { uId } }),
          db.setting.findUnique({ where: { id: 'main' } }),
          db.nft.findMany({
            where: { OR: [{ ownerId: uId, status: { in: ['HELD', 'PENDING', 'LISTED'] } }, { status: 'LISTED' }] },
            omit: { msg: true }
          }),
          db.listing.findMany({ where: { status: { in: ['LISTED', 'RESERVED', 'FROZEN'] } }, orderBy: { at: 'desc' } }),
          trades(),
          db.favorite.findMany({ where: { uId } }),
          db.withdrawal.findMany({ where: { uId }, omit: { charge: true }, orderBy: { at: 'desc' } }),
          db.order.findMany({ where: { uId }, orderBy: { at: 'desc' }, take: 500 }),
          db.bid.findMany({ where: { OR: [{ uId }, { seller: uId }], until: { gt: new Date() } }, omit: { seller: true } }),
          db.deposit.findMany({ where: { uId }, orderBy: { at: 'desc' } }),
          bal(db, uId, 'TON'),
          bal(db, uId, 'XTR'),
          db.cash.findMany({ where: { uId } }),
          db.rule.findMany({ where: { uId }, omit: { uId: true } }),
          db.pulse.findMany({ orderBy: { at: 'desc' }, take: 40 }),
          held(db, uId, 'TON'),
          held(db, uId, 'XTR')
        ])
      const alias = aliases(uId, adm, cfg.JWT_KEY)
      const index = new Map(
        ls.map(l => [l.nId, { ...l, ownerId: alias(l.ownerId), buyer: l.buyer === uId ? uId : undefined }])
      )
      const body = json({
        u,
        adm,
        items: items.map(it => ({ ...it, ownerId: alias(it.ownerId), ls: index.get(it.id) })),
        hist: hist.map(v => ({ ...v, buyer: alias(v.buyer), seller: alias(v.seller) })),
        cash,
        rules,
        pulse,
        held: { TON: holdTon, XTR: holdXtr },
        fav: fav.map(v => v.nId),
        wd,
        ops,
        off: off.map(v => ({ ...v, uId: alias(v.uId) })),
        dep,
        address: w?.address,
        bp: s?.bp ?? 500,
        bal: { TON: ton, XTR: stars },
        market: cfg.TON_ADDRESS,
        freeWd: cfg.FREE_WITHDRAW,
        rate: cfg.XTR_RATE,
        usd: cfg.USD_RATE,
        bot: cfg.BOT_NAME,
        vault: cfg.VAULT,
        support: cfg.SUPPORT
      })
      res.type('application/json').header('Vary', 'Accept-Encoding')
      if (body.length > 4096 && req.headers['accept-encoding']?.split(',').some(k => k.trim() === 'gzip')) {
        const buf = await zip(body, { level: 1 })
        return res.header('Content-Encoding', 'gzip').send(buf)
      }
      return res.send(body)
    })
    api.get('/adm', async (req, res) => {
      if ((req.user as { sub: string }).sub !== cfg.ADM) throw Object.assign(Error('Forbidden'), { statusCode: 403 })
      return res.type('application/json').send(
        json({
          cash: await db.cash.findMany({ where: { hash: null } }),
          users: await db.user.count(),
          orders: await db.order.findMany({ orderBy: { at: 'desc' }, take: 100 }),
          wd: await db.withdrawal.findMany({ omit: { charge: true }, take: 100, orderBy: { at: 'desc' } }),
          ledger: await db.ledgerEntry.groupBy({ by: ['cur'], _sum: { amt: true } }),
          entries: await db.ledgerEntry.findMany({ take: 100, orderBy: { at: 'desc' } })
        })
      )
    })
  },
  { prefix: '/api' }
)
app.addHook('onClose', async () => {
  sub.disconnect()
  await closeChat()
})
