import { Address, WalletContractV4, WalletContractV5R1, fromNano } from '@ton/ton'
import { signVerify } from '@ton/crypto'
import { randomBytes, createHash } from 'node:crypto'
import { z } from 'zod'
import { db, rd, ok, live, post } from './db'
import { cfg } from './cfg'
const sha = (v: Buffer) => createHash('sha256').update(v).digest()
export const nonce = async (uId: string) => {
  const v = randomBytes(32).toString('hex')
  await rd.set('proof:' + v, uId, 'EX', 300)
  return v
}
export const verify = async (uId: string, d: unknown) => {
  const {
    address,
    publicKey,
    proof: p
  } = z
    .object({
      chain: z.literal('-239'),
      address: z.string(),
      publicKey: z.string().regex(/^[a-f0-9]{64}$/i),
      proof: z.object({
        timestamp: z.number().int(),
        domain: z.object({ lengthBytes: z.number(), value: z.string() }),
        payload: z.string().regex(/^[0-9a-f]{64}$/),
        signature: z.string().regex(/^[A-Za-z0-9+/]{86}==$/)
      })
    })
    .parse(d)
  const a = Address.parse(address),
    pk = Buffer.from(publicKey, 'hex'),
    host = new URL(cfg.WEB_URL).host
  ok(
    p.domain.value === host &&
      p.domain.lengthBytes === Buffer.byteLength(host) &&
      Math.abs(Date.now() / 1000 - p.timestamp) < 300
  )
  ok(
    [WalletContractV4, WalletContractV5R1].some(w => w.create({ workchain: 0, publicKey: pk }).address.equals(a)),
    'Поддерживаются стандартные кошельки V4R2 и V5R1'
  )
  const wc = Buffer.alloc(4),
    len = Buffer.alloc(4),
    ts = Buffer.alloc(8)
  wc.writeInt32BE(a.workChain)
  len.writeUInt32LE(p.domain.lengthBytes)
  ts.writeBigUInt64LE(BigInt(p.timestamp))
  const body = Buffer.concat([
    Buffer.from('ton-proof-item-v2/'),
    wc,
    a.hash,
    len,
    Buffer.from(host),
    ts,
    Buffer.from(p.payload)
  ])
  ok(
    signVerify(
      sha(Buffer.concat([Buffer.from([255, 255]), Buffer.from('ton-connect'), sha(body)])),
      Buffer.from(p.signature, 'base64'),
      pk
    )
  )
  ok(
    (await rd.eval(
      "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end return 0",
      1,
      'proof:' + p.payload,
      uId
    )) === 1
  )
  const w = { address: a.toRawString(), uId }
  await db.wallet.upsert({ where: { uId }, update: w, create: w })
}
const api = async (path: string) => {
  const r = await fetch('https://tonapi.io/v2/blockchain/accounts/' + path, {
    headers: { Authorization: 'Bearer ' + cfg.TON_KEY },
    signal: AbortSignal.timeout(10000)
  })
  ok(r.ok, 'TON API недоступен')
  return JSON.parse((await r.text()).replace(/"(value|balance)":\s*(\d+)/g, '"$1":"$2"')) as unknown
}
export const tonBal = async (address: string) =>
  fromNano(z.object({ balance: z.string() }).parse(await api(address)).balance)
export const scan = async () => {
  const deps = await db.deposit.findMany({ where: { hash: null, address: { not: 'XTR' } } })
  if (!deps.length) return
  const byId = new Map(deps.map(d => [d.id, d]))
  const earliest = deps.reduce((t, d) => Math.min(t, +d.at), Infinity)
  const dest = Address.parse(cfg.TON_ADDRESS)
  let before = ''
  for (let i = 0; i < 50; i++) {
    const { transactions: ls } = z
      .object({
        transactions: z.array(
          z.object({
            lt: z.number(),
            hash: z.string(),
            success: z.boolean(),
            aborted: z.boolean(),
            utime: z.number(),
            in_msg: z.unknown()
          })
        )
      })
      .parse(await api(dest.toRawString() + '/transactions?limit=100' + before))
    for (const tx of ls) {
      if (!tx.success || tx.aborted || Date.now() / 1000 - tx.utime < 60) continue
      const msg = z
        .object({
          msg_type: z.literal('int_msg'),
          bounced: z.literal(false),
          source: z.object({ address: z.string() }),
          destination: z.object({ address: z.string() }),
          value: z.string(),
          decoded_op_name: z.literal('text_comment'),
          decoded_body: z.object({ text: z.string() })
        })
        .safeParse(tx.in_msg)
      if (!msg.success) continue
      const m = msg.data,
        dep = byId.get(m.decoded_body.text)
      if (
        !dep ||
        tx.utime < Math.floor(+dep.at / 1000) ||
        !dest.equals(Address.parse(m.destination.address)) ||
        dep.address !== Address.parse(m.source.address).toRawString() ||
        dep.amt !== BigInt(m.value)
      )
        continue
      await db.$transaction(async t => {
        if ((await t.deposit.updateMany({ where: { id: dep.id, hash: null }, data: { hash: tx.hash } })).count)
          await post(t, dep.id, 'TON', '$ton', dep.uId, dep.amt)
      })
      byId.delete(dep.id)
      await live()
      if (!byId.size) return
    }
    if (ls.length < 100 || ls.at(-1)!.utime * 1000 < earliest) break
    before = '&before_lt=' + ls.at(-1)!.lt
  }
}
