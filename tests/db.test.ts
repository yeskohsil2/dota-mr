import { expect, it, describe, afterAll, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import type { Transformer } from 'grammy'
import type { Cmd } from '../packages/shared/idx'
describe.skipIf(!process.env.TEST_DB)('PostgreSQL', async () => {
  if (!process.env.TEST_DB) return
  await import('./env')
  const { db, rd, post, bal, jobs } = await import('../apps/api/db')
  const { act } = await import('../apps/api/mkt')
  it('TON · контроль суммы, источника, получателя и повторов', async () => {
    const { scan } = await import('../apps/api/ton')
    const id = randomUUID(),
      uId = randomUUID(),
      address = '0:' + '2'.repeat(64),
      dest = '0:' + '1'.repeat(64)
    await db.deposit.create({ data: { id, uId, address, amt: 100n, at: new Date(Date.now() - 100000) } })
    const tx = {
      lt: 1,
      hash: randomUUID(),
      success: true,
      aborted: false,
      utime: Math.floor(Date.now() / 1000) - 70,
      in_msg: {
        msg_type: 'int_msg',
        bounced: false,
        value: 100,
        decoded_op_name: 'text_comment',
        decoded_body: { text: id },
        source: { address },
        destination: { address: dest }
      }
    }
    const mock = vi.spyOn(globalThis, 'fetch')
    try {
      for (const msg of [
        { value: 99 },
        { bounced: true },
        { decoded_body: { text: 'other' } },
        { source: { address: dest } },
        { destination: { address } }
      ]) {
        mock.mockResolvedValueOnce(Response.json({ transactions: [{ ...tx, in_msg: { ...tx.in_msg, ...msg } }] }))
        await scan()
        expect(await bal(db, uId, 'TON')).toBe(0n)
      }
      mock.mockResolvedValueOnce(Response.json({ transactions: [{ ...tx, utime: tx.utime - 500 }] }))
      await scan()
      expect(await bal(db, uId, 'TON')).toBe(0n)
      mock.mockImplementation(async () => Response.json({ transactions: [tx, tx] }))
      await Promise.all([scan(), scan()])
      expect(await bal(db, uId, 'TON')).toBe(100n)
    } finally {
      mock.mockRestore()
    }
  })
  it('Подпись TON Connect, домен, повтор', async () => {
    const { nonce, verify } = await import('../apps/api/ton')
    const { WalletContractV4 } = await import('@ton/ton')
    const { keyPairFromSeed, sign, sha256_sync } = await import('@ton/crypto')
    const { randomBytes } = await import('node:crypto')
    const uId = randomUUID(),
      kp = keyPairFromSeed(randomBytes(32)),
      pk = kp.publicKey
    const a = WalletContractV4.create({ workchain: 0, publicKey: pk }).address
    const host = 'localhost',
      timestamp = Math.floor(Date.now() / 1000),
      payload = await nonce(uId)
    const ts = Buffer.alloc(8)
    ts.writeBigUInt64LE(BigInt(timestamp))
    const msg = Buffer.concat([
      Buffer.from('ton-proof-item-v2/'),
      Buffer.alloc(4),
      a.hash,
      Buffer.from([9, 0, 0, 0]),
      Buffer.from(host),
      ts,
      Buffer.from(payload)
    ])
    const digest = sha256_sync(Buffer.concat([Buffer.from('ffff', 'hex'), Buffer.from('ton-connect'), sha256_sync(msg)]))
    const proof = {
      timestamp,
      domain: { lengthBytes: 9, value: host },
      payload,
      signature: sign(digest, kp.secretKey).toString('base64')
    }
    const d = { address: a.toRawString(), publicKey: pk.toString('hex'), chain: '-239', proof }
    await expect(
      verify(uId, { ...d, proof: { ...proof, domain: { value: 'otherhost', lengthBytes: 9 } } })
    ).rejects.toThrow()
    await expect(
      verify(uId, { ...d, proof: { ...proof, signature: Buffer.alloc(64).toString('base64') } })
    ).rejects.toThrow()
    await expect(verify(randomUUID(), d)).rejects.toThrow()
    await verify(uId, d)
    await expect(verify(uId, d)).rejects.toThrow()
  })
  const seller = randomUUID(),
    a = randomUUID(),
    b = randomUUID(),
    nId = randomUUID()
  it('API проверяет доступ, режим вывода, однократную отправку и JWT WebSocket', async () => {
    const { app } = await import('../apps/api/app')
    const { DOC_REV } = await import('@/idx')
    const { once } = await import('node:events')
    const { WebSocket } = await import('ws')
    const url = (await app.listen({ host: '127.0.0.1', port: 0 })).replace(/^http/, 'ws') + '/live'
    const connect = async () => {
      const w = new WebSocket(url, { origin: 'https://localhost' })
      await once(w, 'open')
      return w
    }
    const sub = String(Date.now()),
      start = Date.now() - 35000
    const auth = app.jwt.sign({ sub, start, accepted: true, rev: DOC_REV }, { expiresIn: '10m' })
    const headers = { authorization: 'Bearer ' + auth, origin: 'https://localhost' }
    const { cfg } = await import('../apps/api/cfg')
    const { bot, dispatch, hPay, failFree, claimWd, holdWd, notifyHold } = await import('../apps/bot/idx')
    const { Worker } = await import('bullmq')
    const { connection } = await import('../apps/api/db')
    let found: boolean | null = false
    const worker = new Worker<{ uId: string; vault: string }, boolean>(
      'chat',
      async job => {
        if (job.data.uId !== sub || job.data.vault !== cfg.VAULT || found === null) throw Error('unavailable')
        return found
      },
      { connection }
    )
    const calls: { method: string; payload: unknown }[] = []
    bot.botInfo = { id: 111, first_name: 'Test', is_bot: true, username: 'TestBot' } as typeof bot.botInfo
    bot.api.config.use((async (_, method, payload) => {
      calls.push({ method, payload })
      return { ok: true, result: true }
    }) as Transformer)
    const check = () => app.inject({ url: '/api/chat', method: 'POST', headers, payload: { uId: '1' } })
    const link = vi.spyOn(bot.api, 'createInvoiceLink').mockResolvedValue('https://t.me/test')
    const gift = randomUUID()
    const wd = { ...d('wd', gift), freeWd: true }
    const send = () => app.inject({ url: '/api/act', method: 'POST', headers, payload: wd })
    try {
      await db.user.create({ data: { id: sub, name: 'test' } })
      await db.nft.create({ data: { id: gift, ownerId: sub, cId: 'test', attr: [], img: 'a' } })
      expect((await app.inject({ url: '/api/chat', method: 'POST', payload: {} })).statusCode).toBe(401)
      expect((await check()).json()).toEqual({ found: false })
      expect((await check()).json()).toEqual({ found: false })
      await vi.waitFor(() => expect(calls).toHaveLength(1))
      expect(calls[0]).toMatchObject({
        method: 'sendMessage',
        payload: {
          chat_id: sub,
          text: expect.stringContaining('@' + cfg.VAULT),
          reply_markup: { inline_keyboard: [[{ url: 'https://t.me/' + cfg.VAULT }], [{ callback_data: 'chat' }]] }
        }
      })
      expect((await send()).json().error).toContain('чат')
      expect(await db.withdrawal.count({ where: { id: wd.key } })).toBe(0)
      found = null
      expect((await check()).statusCode).toBe(503)
      found = true
      const from = { id: Number(sub), is_bot: false, first_name: 'Tester' }
      await bot.handleUpdate({
        update_id: 1,
        callback_query: {
          id: '1',
          chat_instance: 'abc',
          data: 'chat',
          from,
          message: { date: 1, message_id: 1, chat: { type: 'private', first_name: from.first_name, id: from.id } }
        }
      })
      expect(calls.map(v => v.method)).toEqual(['sendMessage', 'answerCallbackQuery', 'editMessageText'])
      expect((await check()).json()).toEqual({ found: true })
      expect((await send()).statusCode).toBe(409)
      cfg.FREE_WITHDRAW = true
      expect((await app.inject({ url: '/api/snap', headers })).json().freeWd).toBe(true)
      await expect(act(sub, d('wd', gift))).rejects.toThrow('Стоимость')
      await expect(act(seller, { ...wd, key: randomUUID() })).rejects.toThrow()
      expect((await send()).json()).toEqual({ id: wd.key })
      cfg.FREE_WITHDRAW = false
      expect((await send()).json()).toEqual({ id: wd.key })
      expect(link).not.toHaveBeenCalled()
      expect(await db.withdrawal.findUnique({ where: { id: wd.key } })).toMatchObject({
        free: true,
        status: 'QUEUED',
        charge: null
      })
      expect(await hPay(sub, wd.key, 25, randomUUID(), 'XTR')).toBe(false)
      await dispatch()
      expect((await jobs.getJob(wd.key))?.data).toEqual({ id: wd.key })
      await (await jobs.getJob(wd.key))?.remove()
      const claims = await Promise.all([claimWd(wd.key), claimWd(wd.key)])
      expect(claims.filter(Boolean)).toHaveLength(1)
      expect(await failFree(wd.key)).toBe(false)
      await db.withdrawal.update({ where: { id: wd.key, status: 'SENDING' }, data: { status: 'QUEUED' } })
      expect(await failFree(wd.key)).toBe(true)
      expect(await failFree(wd.key)).toBe(false)
      expect(await db.ledgerEntry.count({ where: { oId: wd.key } })).toBe(0)
      cfg.FREE_WITHDRAW = true
      const blocked = { ...wd, key: randomUUID() }
      await act(sub, blocked)
      const until = new Date(Date.now() + 220610000)
      expect(await holdWd(blocked.key, 'QUEUED', until)).toBe(true)
      expect(await holdWd(blocked.key, 'QUEUED', until)).toBe(false)
      expect(await db.nft.findUnique({ where: { id: gift } })).toMatchObject({ status: 'HELD', wdUntil: until })
      await expect(act(sub, { ...wd, key: randomUUID() })).rejects.toThrow('Telegram')
      await notifyHold(sub, gift, until, true)
      expect(calls.some(v => v.method === 'sendSticker')).toBe(true)
      cfg.FREE_WITHDRAW = false
      await expect(act(sub, d('wd', gift))).rejects.toThrow('Telegram')
      expect(link).not.toHaveBeenCalled()
      await db.nft.update({ where: { id: gift }, data: { wdUntil: new Date(Date.now() - 1000) } })
      const paid = d('wd', gift)
      expect((await app.inject({ url: '/api/act', method: 'POST', headers, payload: paid })).json().url).toBe(
        'https://t.me/test'
      )
      expect(await failFree(paid.key)).toBe(false)
      await db.withdrawal.update({ where: { id: paid.key }, data: { status: 'QUEUED' } })
      expect(await claimWd(paid.key)).toBe(false)
      await db.withdrawal.update({ where: { id: paid.key }, data: { status: 'PENDING' } })
      cfg.FREE_WITHDRAW = true
      expect(await hPay(sub, paid.key, 25, randomUUID(), 'XTR')).toBe(true)
      expect((await app.inject('/api/snap')).statusCode).toBe(401)
      expect((await app.inject({ url: '/hook', method: 'POST', payload: {} })).statusCode).toBe(403)
      expect(
        (await app.inject({ url: '/api/snap', headers: { ...headers, origin: 'https://example.org' } })).statusCode
      ).toBe(403)
      expect((await app.inject({ url: '/api/adm', headers })).statusCode).toBe(403)
      const session = await app.inject({ url: '/api/renew', method: 'POST', headers, payload: {} })
      expect(app.jwt.verify(session.json().token)).toMatchObject({ sub, start })
      const bad = await connect()
      const close = once(bad, 'close')
      bad.send('invalid')
      expect((await close)[0]).toBe(1008)
      const ws = await connect()
      try {
        const ready = once(ws, 'ping')
        ws.send(auth)
        const received = once(ws, 'message')
        await ready
        await rd.publish('market', 'update')
        expect(String((await received)[0])).toBe('update')
      } finally {
        ws.close()
      }
      const key = 'quota:' + sub + ':/api/nonce'
      await rd.set(key, 15, 'EX', 60)
      expect((await app.inject({ url: '/api/nonce', headers })).statusCode).toBe(429)
    } finally {
      cfg.FREE_WITHDRAW = false
      await worker.close()
      link.mockRestore()
      await app.close()
    }
  })
  afterAll(async () => {
    await jobs.close()
    rd.disconnect()
    await db.$disconnect()
  })
  const d = (op: Cmd['op'], id: string): Cmd => ({ op, key: randomUUID(), ids: [id], amt: '1000', cur: 'TON', bp: 500 })
  it('Старая форма не резервирует деньги, истёкшая ставка не проходит, принятие однократно', async () => {
    const id = randomUUID(),
      ownerId = randomUUID(),
      uId = randomUUID(),
      cId = randomUUID()
    await db.$transaction(t => post(t, randomUUID(), 'TON', '$ton', uId, 1000n))
    await db.nft.create({ data: { id, ownerId, cId, img: 'a', attr: [] } })
    await act(ownerId, d('sell', id))
    const l = await db.listing.findFirstOrThrow({ where: { cId } })
    const bid = { ...d('offer', l.id), amt: '800' }
    await expect(act(uId, bid)).rejects.toThrow()
    await act(uId, { ...bid, binding: true })
    await db.bid.update({ where: { revId: bid.key }, data: { until: new Date(0) } })
    await expect(act(ownerId, { ...d('accept', bid.key), amt: '800' })).rejects.toThrow()
    const key = randomUUID()
    await act(uId, { ...bid, binding: true, key })
    const accept = { ...d('accept', key), amt: '800' }
    await Promise.all([act(ownerId, accept), act(ownerId, accept)])
    expect(await bal(db, uId, 'TON')).toBe(200n)
    expect(await bal(db, ownerId, 'TON')).toBe(760n)
  })
  it('Приватная витрина открывается только владельцу, проданный NFT исчезает', async () => {
    const { member } = await import('../apps/api/member')
    const id = randomUUID(),
      ownerId = randomUUID(),
      buyer = randomUUID()
    const u = await db.user.create({ data: { id: ownerId, name: 'Test', showcase: [id] } })
    await db.nft.create({ data: { id, ownerId, cId: randomUUID(), img: 'a', attr: [] } })
    await expect(member(buyer, u.dId)).rejects.toThrow()
    expect((await member(ownerId, u.dId)).gifts).toHaveLength(1)
    await db.user.update({ where: { id: ownerId }, data: { pub: true } })
    expect((await member(buyer, u.dId)).gifts).toEqual([{ id, img: 'a' }])
    await db.nft.update({ where: { id }, data: { ownerId: buyer } })
    expect((await member(buyer, u.dId)).gifts).toHaveLength(0)
  })
  it('Корзина покупает все лоты или ни одного, повтор безопасен', async () => {
    const user = randomUUID(),
      owner = randomUUID(),
      cId = randomUUID()
    await db.$transaction(t => post(t, randomUUID(), 'TON', '$ton', user, 2000n))
    const ids = [randomUUID(), randomUUID()]
    await db.nft.createMany({ data: ids.map(id => ({ id, cId, ownerId: owner, img: 'a', attr: [] })) })
    await act(owner, { ...d('sell', ids[0]), ids })
    const ls = await db.listing.findMany({ where: { cId } })
    const cmd: Cmd = { ...d('cart', ls[0].id), ids: ls.map(l => l.id), parts: ls.map(() => ({ cur: 'TON', pr: '1000' })) }
    await expect(act(user, { ...cmd, parts: [cmd.parts![0], { cur: 'TON', pr: '900' }] })).rejects.toThrow()
    expect(await bal(db, user, 'TON')).toBe(2000n)
    await Promise.all([act(user, cmd), act(user, cmd)])
    expect(await bal(db, user, 'TON')).toBe(0n)
    expect(await bal(db, owner, 'TON')).toBe(1900n)
    expect(await db.nft.count({ where: { ownerId: user } })).toBe(2)
    expect((await db.ledgerEntry.aggregate({ where: { oId: cmd.key }, _sum: { amt: true } }))._sum.amt).toBe(0n)
  })
  it('Резерв ставки, встречная цена, отказ, уведомление и защита от подмены', async () => {
    const user = randomUUID(),
      owner = randomUUID(),
      id = randomUUID(),
      cId = randomUUID()
    await db.rule.create({ data: { uId: user, cId, max: '1000', pct: 0, model: 'Sun', bg: 'Black' } })
    await db.$transaction(t => post(t, randomUUID(), 'TON', '$ton', user, 1000n))
    await db.nft.create({
      data: {
        id,
        ownerId: owner,
        cId,
        img: 'a',
        attr: [
          ['Sun', '1%'],
          ['Black', '2%']
        ]
      }
    })
    await act(owner, d('sell', id))
    expect(await db.notice.count({ where: { uId: user, nId: id } })).toBe(1)
    const l = await db.listing.findFirstOrThrow({ where: { cId } })
    const bid = { ...d('offer', l.id), binding: true as const, amt: '700' }
    await act(user, bid)
    const { held } = await import('../apps/api/trade')
    expect(await held(db, user, 'TON')).toBe(700n)
    await expect(act(user, { ...d('accept', bid.key), amt: '700' })).rejects.toThrow()
    await act(user, d('reject', bid.key))
    expect(await held(db, user, 'TON')).toBe(0n)
    bid.key = randomUUID()
    await act(user, bid)
    const counter = { ...d('counter', bid.key), amt: '850' }
    await act(owner, counter)
    expect(await held(db, user, 'TON')).toBe(0n)
    await expect(act(owner, { ...d('accept', bid.key), amt: '700' })).rejects.toThrow()
    await expect(act(user, { ...d('accept', counter.key), amt: '700' })).rejects.toThrow()
    await act(user, { ...d('accept', counter.key), amt: '850' })
    expect(await bal(db, user, 'TON')).toBe(150n)
    expect(await bal(db, owner, 'TON')).toBe(808n)
    expect((await db.nft.findUniqueOrThrow({ where: { id } })).ownerId).toBe(user)
  })
  it('Ручная передача отменяет бронь, обновляет флор и не трогает новый депозит', async () => {
    const { detach } = await import('../apps/ub/stock')
    const ref = { id: randomUUID(), ownerId: randomUUID(), msg: 45 },
      cId = randomUUID(),
      buyer = randomUUID()
    await db.nft.create({ data: { ...ref, cId, attr: [], img: 'a' } })
    await db.$transaction(t => post(t, randomUUID(), 'TON', '$ton', buyer, 5000n))
    await act(ref.ownerId, d('sell', ref.id))
    const l = await db.listing.findFirstOrThrow({ where: { cId } })
    await act(buyer, d('reserve', l.id))
    expect(await detach({ ...ref, msg: 44 }, true)).toBe(false)
    expect(await detach(ref, true)).toBe(true)
    expect(await detach(ref, true)).toBe(false)
    await expect(act(buyer, d('buy', l.id))).rejects.toThrow()
    expect(await bal(db, buyer, 'TON')).toBe(5000n)
    expect(await db.listing.findUnique({ where: { id: l.id } })).toMatchObject({ status: 'CANCELLED', buyer: null })
    expect(await db.floorTick.findFirst({ where: { cId }, orderBy: { id: 'desc' } })).toMatchObject({ pr: null })
    expect(await db.nft.findUnique({ where: { id: ref.id } })).toMatchObject({ status: 'WITHDRAWN' })
  })
  it.each([true, false])(
    'Останавливает повторную отправку при ручном выводе, получатель подтверждён %s',
    async delivered => {
      const { detach } = await import('../apps/ub/stock')
      const { claimWd } = await import('../apps/bot/idx')
      const ref = { id: randomUUID(), ownerId: randomUUID(), msg: 47 }
      await db.nft.create({ data: { ...ref, status: 'PENDING', cId: 'test', attr: [], img: 'a' } })
      const w = await db.withdrawal.create({ data: { nId: ref.id, uId: ref.ownerId, status: 'QUEUED', free: true } })
      expect(await detach(ref, delivered)).toBe(true)
      expect(await claimWd(w.id)).toBe(false)
      expect(await db.nft.findUnique({ where: { id: ref.id } })).toMatchObject({
        status: delivered ? 'WITHDRAWN' : 'MISSING'
      })
      expect(await db.withdrawal.findUnique({ where: { id: w.id } })).toMatchObject({
        status: delivered ? 'WITHDRAWN' : 'REVIEW'
      })
    }
  )
  it('Записывает смены флора, пропускает повторы и возвращает лот после брони', async () => {
    const { expire } = await import('../apps/api/floor')
    const cId = randomUUID(),
      id = randomUUID(),
      u = randomUUID(),
      buyer = randomUUID()
    await db.nft.create({ data: { id, cId, ownerId: u, attr: [], img: 'a' } })
    await db.$transaction(t => post(t, randomUUID(), 'TON', '$ton', buyer, 5000n))
    await act(u, d('sell', id))
    const l = await db.listing.findFirstOrThrow({ where: { cId } })
    for (const amt of ['2000', '2000', '1000']) await act(u, { ...d('reprice', l.id), amt })
    for (const liked of [true, true, false, false]) {
      await act(buyer, { ...d('fav', id), liked })
      expect(await db.favorite.count({ where: { uId: buyer, nId: id } })).toBe(+liked)
    }
    await act(buyer, d('reserve', l.id))
    await db.listing.update({ where: { id: l.id }, data: { until: new Date(0) } })
    await expire()
    await act(u, d('cancel', l.id))
    expect((await db.floorTick.findMany({ where: { cId }, orderBy: { id: 'asc' } })).map(v => v.pr)).toEqual([
      1000n,
      2000n,
      1000n,
      null,
      1000n,
      null
    ])
  })
  it('Внешний флор сохраняет изменения один раз и игнорирует старые снимки', async () => {
    const { saveQuote, quotes } = await import('../apps/api/floor')
    const at = Date.now()
    const a = { at, values: { duck: 10, berry: 5 } }
    expect((await Promise.all([saveQuote(a), saveQuote(a)])).filter(Boolean)).toHaveLength(1)
    expect(await saveQuote({ ...a, at: at + 1 })).toBe(false)
    expect(await saveQuote({ at: at - 1, values: { duck: 8 } })).toBe(false)
    expect(await saveQuote({ at: at + 2, values: { duck: 11 } })).toBe(true)
    expect((await quotes(0)).rows.slice(-2)).toEqual([a, { at: at + 2, values: { duck: 11 } }])
    expect(await quotes(at + 2)).toEqual({ seen: at + 2, rows: [] })
  })
  it('Конкурирующие брони и вывод не используют уже занятый баланс', async () => {
    const buyer = randomUUID(),
      address = randomUUID(),
      ids = [randomUUID(), randomUUID()]
    await db.wallet.create({ data: { address, uId: buyer } })
    await db.$transaction(t => post(t, randomUUID(), 'TON', '$ton', buyer, 1000n))
    await db.nft.createMany({ data: ids.map(id => ({ id, ownerId: seller, cId: 'test', attr: [], img: 'a' })) })
    await act(seller, { ...d('sell', ids[0]), ids })
    const ls = await db.listing.findMany({ where: { nId: { in: ids } } })
    const r = await Promise.allSettled(ls.map(l => act(buyer, d('reserve', l.id))))
    expect(r.filter(v => v.status === 'fulfilled')).toHaveLength(1)
    const held = await db.listing.findFirstOrThrow({ where: { buyer, status: 'RESERVED' } })
    await act(buyer, d('reserve', held.id))
    await expect(act(buyer, d('cash', address))).rejects.toThrow('с учётом брони')
    expect(await bal(db, buyer, 'TON')).toBe(1000n)
    await db.listing.update({ where: { id: held.id }, data: { until: new Date(0) } })
    await act(buyer, d('cash', address))
    expect(await bal(db, buyer, 'TON')).toBe(0n)
  })
  it('Резерв, двойная покупка, комиссия, вывод и баланс', async () => {
    await db.nft.create({ data: { id: nId, ownerId: seller, cId: 'test', attr: [], img: 'a' } })
    await db.$transaction(async t => {
      for (const id of [a, b]) await post(t, id, 'TON', '$ton', id, 1000n)
    })
    await act(seller, d('sell', nId))
    const l = await db.listing.findFirstOrThrow({ where: { nId } })
    const r = await Promise.allSettled([a, b].map(u => act(u, d('reserve', l.id))))
    expect(r.filter(v => v.status === 'fulfilled')).toHaveLength(1)
    const id = r[0].status === 'fulfilled' ? a : b,
      order = d('buy', l.id)
    await expect(act(id, { ...order, bp: 400 })).rejects.toThrow()
    await Promise.all([act(id, order), act(id, order)])
    await expect(act(id, d('buy', l.id))).rejects.toThrow()
    expect(await bal(db, seller, 'TON')).toBe(950n)
    expect(await bal(db, id, 'TON')).toBe(0n)
    const lines = await db.ledgerEntry.findMany({ where: { oId: order.key } })
    expect(lines.reduce((a, v) => a + v.amt, 0n)).toBe(0n)
    expect(lines.find(v => v.uId === '$fees')?.amt).toBe(50n)
    await expect(act(seller, d('wd', nId))).rejects.toThrow()
    const { chatKey } = await import('../apps/api/chat')
    await rd.set(chatKey(id), '1', 'EX', 180)
    const wd = d('wd', nId)
    await act(id, wd)
    await act(id, wd)
    await expect(act(id, d('wd', nId))).rejects.toThrow()
    await expect(act(id, d('sell', nId))).rejects.toThrow()
    expect(await db.withdrawal.count({ where: { nId } })).toBe(1)
    const { hPay, finishRefund, holdWd } = await import('../apps/bot/idx')
    const charge = randomUUID()
    expect(await hPay(seller, wd.key, 25, charge, 'XTR')).toBe(false)
    expect(await hPay(id, wd.key, 24, charge, 'XTR')).toBe(false)
    expect(await hPay(id, wd.key, 25, charge, 'TON')).toBe(false)
    await Promise.all([1, 2].map(() => hPay(id, wd.key, 25, charge, 'XTR')))
    expect(await db.ledgerEntry.count({ where: { oId: wd.key } })).toBe(2)
    expect(await hPay(id, wd.key, 25, randomUUID(), 'XTR')).toBe(false)
    await db.withdrawal.update({ where: { id: wd.key }, data: { status: 'SENDING' } })
    const until = new Date(Date.now() + 60000)
    expect(await holdWd(wd.key, 'SENDING', until)).toBe(true)
    expect(await db.withdrawal.findUnique({ where: { id: wd.key } })).toMatchObject({ status: 'REFUNDING' })
    expect(await db.nft.findUnique({ where: { id: nId } })).toMatchObject({ status: 'PENDING', wdUntil: until })
    await Promise.all([finishRefund(wd.key), finishRefund(wd.key)])
    expect(await db.ledgerEntry.count({ where: { oId: wd.key } })).toBe(4)
    expect((await db.nft.findUniqueOrThrow({ where: { id: nId } })).status).toBe('HELD')
    const ad = randomUUID()
    await db.wallet.create({ data: { uId: seller, address: ad } })
    const cash = { ...d('cash', ad), amt: '950' }
    await act(seller, cash)
    await expect(act(seller, { ...cash, key: randomUUID() })).rejects.toThrow()
    const settle = { ...d('settle', cash.key), hash: randomUUID().replaceAll('-', '').repeat(2) }
    await act('1', settle)
    await expect(act('1', { ...settle, key: randomUUID() })).rejects.toThrow()
    expect(await bal(db, seller, 'TON')).toBe(0n)
  })
})
