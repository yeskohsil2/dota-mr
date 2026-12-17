import { attach } from './motion'
import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import rate from '@fastify/rate-limit'
import ws from '@fastify/websocket'
import files from '@fastify/static'
import { resolve } from 'node:path'
import { z } from 'zod'
import { consent } from './legal'
import { cmd, DOC_REV } from '@/idx'
import { cfg } from './cfg'
import { db, rd, bal, ok, run } from './db'
import { act } from './mkt'
import { vInit } from './auth'
import { nonce, verify, scan, tonBal } from './ton'
import { bot, invoice, dispatch, notify } from '../bot/idx'
import type { Update } from 'grammy/types'
const app = Fastify({ bodyLimit: 65536 })
await app.register(jwt, { secret: cfg.JWT_KEY })
await app.register(rate, {
  max: 180,
  timeWindow: 60000,
  redis: rd,
  allowList: req => req.routeOptions.url === '/*'
})
await app.register(ws)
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
app.post('/hook', { config: { rateLimit: false } }, async req => {
  ok(req.headers['x-telegram-bot-api-secret-token'] === cfg.HOOK_KEY)
  if (!bot.isInited()) await bot.init()
  await bot.handleUpdate(req.body as Update)
  return true
})
const session = (sub: string, accepted: boolean) => ({
  accepted,
  token: app.jwt.sign({ sub, rev: DOC_REV, accepted, start: Date.now() }, { expiresIn: accepted ? '10m' : '1h' })
})
app.post('/api/auth', async req => {
  const u = vInit(z.string().parse(req.body), cfg.BOT_TOKEN)
  await db.user.upsert({ where: { id: u.id }, create: u, update: u })
  return session(u.id, !!(await db.consent.findUnique({ where: { uId_rev: { uId: u.id, rev: DOC_REV } } })))
})
app.post('/api/accept', async req => {
  await req.jwtVerify()
  const d = consent(req.user, req.body)
  await db.consent.upsert({ where: { uId_rev: d }, create: d, update: {} })
  return session(d.uId, true)
})
const sub = rd.duplicate()
await sub.subscribe('market')
sub.on('message', () => {
  for (const w of app.websocketServer.clients) if (w.readyState === 1) w.send('update')
})
app.get('/live', { websocket: true }, w => {
  w.on('error', () => w.close())
})
await app.register(
  async api => {
    api.addHook('onRequest', async req => {
      await req.jwtVerify()
      const claim = req.user as { accepted?: boolean; rev?: string }
      ok(claim.accepted === true && claim.rev === DOC_REV, 'Примите условия и политику конфиденциальности')
    })
    api.post('/renew', async req => session((req.user as { sub: string }).sub, true))
    api.post('/act', async req => {
      const uId = (req.user as { sub: string }).sub,
        d = cmd.parse(req.body)
      const id = await act(uId, d)
      if (d.op === 'buy' && (await rd.set('notify:' + id, '1', 'EX', 86400, 'NX'))) {
        const trade = await db.priceHistory.findUnique({ where: { id: d.ids[0] } })
        if (trade) void run(notify(trade.seller, 'Продан подарок ' + trade.nId))
      }
      return { id, url: d.op === 'wd' || (d.op === 'dep' && d.cur === 'XTR') ? await invoice(id, uId) : undefined }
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
      const [u, w, s, items, ls, hist, fav, wd, ops, off, dep, ton, stars, cash] = await Promise.all([
        db.user.findUniqueOrThrow({ where: { id: uId } }),
        db.wallet.findUnique({ where: { uId } }),
        db.setting.findUnique({ where: { id: 'main' } }),
        db.nft.findMany({
          where: { OR: [{ ownerId: uId, status: { not: 'WITHDRAWN' } }, { status: 'LISTED' }] },
          omit: { msg: true }
        }),
        db.listing.findMany({ where: { status: { in: ['LISTED', 'RESERVED', 'FROZEN'] } }, orderBy: { at: 'desc' } }),
        db.priceHistory.findMany({ orderBy: { at: 'desc' }, take: 5000 }),
        db.favorite.findMany({ where: { uId } }),
        db.withdrawal.findMany({ where: { uId }, omit: { charge: true }, orderBy: { at: 'desc' } }),
        db.order.findMany({ where: { uId }, orderBy: { at: 'desc' }, take: 500 }),
        db.offer.findMany({ take: 500 }),
        db.deposit.findMany({ where: { uId }, orderBy: { at: 'desc' } }),
        bal(db, uId, 'TON'),
        bal(db, uId, 'XTR'),
        db.cash.findMany({ where: { uId } })
      ])
      const index = new Map(ls.map(l => [l.nId, { ...l, buyer: l.buyer === uId ? uId : undefined }]))
      return res.type('application/json').send(
        json({
          u,
          adm,
          items: items.map(it => ({ ...it, ls: index.get(it.id) })),
          hist,
          cash,
          fav: fav.map(v => v.nId),
          wd,
          ops,
          off,
          dep,
          address: w?.address,
          bp: s?.bp ?? 500,
          bal: { TON: ton, XTR: stars },
          market: cfg.TON_ADDRESS,
          rate: cfg.XTR_RATE,
          usd: cfg.USD_RATE,
          bot: cfg.BOT_NAME,
          vault: cfg.VAULT,
          support: cfg.SUPPORT
        })
      )
    })
    api.get('/adm', async (req, res) => {
      ok((req.user as { sub: string }).sub === cfg.ADM)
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
const cycle = async () => {
  await Promise.all([
    run(scan()),
    run(dispatch()),
    run(
      db.listing.updateMany({
        where: { status: 'RESERVED', until: { lte: new Date() } },
        data: { status: 'LISTED', buyer: null, bp: null, until: null }
      })
    )
  ])
  setTimeout(cycle, 10000)
}
await app.listen({ host: '0.0.0.0', port: 3000 })
void cycle()
if (process.env.REGISTER_WEBHOOK === '1') run(bot.api.setWebhook(cfg.WEB_URL + '/hook', { secret_token: cfg.HOOK_KEY }))
