import { expect, it, describe, afterAll, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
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
    await verify(uId, d)
    await expect(verify(uId, d)).rejects.toThrow()
  })
  const seller = randomUUID(),
    a = randomUUID(),
    b = randomUUID(),
    nId = randomUUID()
  afterAll(async () => {
    await jobs.close()
    rd.disconnect()
    await db.$disconnect()
  })
  const d = (op: Cmd['op'], id: string): Cmd => ({ op, key: randomUUID(), ids: [id], amt: '1000', cur: 'TON', bp: 500 })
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
    const wd = d('wd', nId)
    await act(id, wd)
    await act(id, wd)
    await expect(act(id, d('wd', nId))).rejects.toThrow()
    await expect(act(id, d('sell', nId))).rejects.toThrow()
    expect(await db.withdrawal.count({ where: { nId } })).toBe(1)
    const { hPay, finishRefund } = await import('../apps/bot/idx')
    const charge = randomUUID()
    expect(await hPay(seller, wd.key, 25, charge, 'XTR')).toBe(false)
    expect(await hPay(id, wd.key, 24, charge, 'XTR')).toBe(false)
    expect(await hPay(id, wd.key, 25, charge, 'TON')).toBe(false)
    await Promise.all([1, 2].map(() => hPay(id, wd.key, 25, charge, 'XTR')))
    expect(await db.ledgerEntry.count({ where: { oId: wd.key } })).toBe(2)
    expect(await hPay(id, wd.key, 25, randomUUID(), 'XTR')).toBe(false)
    await db.withdrawal.update({ where: { id: wd.key }, data: { status: 'REFUNDING' } })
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
