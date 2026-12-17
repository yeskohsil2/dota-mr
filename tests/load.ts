import './env'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DOC_REV } from '@/idx'
assert.equal(process.env.TEST_DB, '1')
for (const key of ['DATABASE_URL', 'REDIS_URL']) assert.equal(new URL(process.env[key]!).hostname, '127.0.0.1')
const { app } = await import('../apps/api/app')
const { db, rd, jobs } = await import('../apps/api/db')
const tag = randomUUID(),
  sub = String(Date.now()),
  cId = tag,
  other = '12345678'
const list = Array.from({ length: 300 }, (_, i) => ({
  id: tag + i,
  cId,
  ownerId: other,
  status: 'LISTED',
  img: '/image.webp',
  attr: []
}))
const auth = app.jwt.sign({ sub, accepted: true, rev: DOC_REV, start: Date.now() }, { expiresIn: '10m' })
try {
  await db.user.create({ data: { id: sub, name: 'test' } })
  await db.nft.createMany({ data: list })
  await db.listing.createMany({
    data: list.map(v => ({ nId: v.id, cId, ownerId: other, cur: 'TON', pr: 1000000000n, status: 'LISTED' }))
  })
  await db.priceHistory.createMany({
    data: Array.from({ length: 5000 }, (_, i) => ({
      id: tag + i,
      nId: list[i % list.length].id,
      cId,
      buyer: String(10000 + (i % 200)),
      seller: other,
      pr: 123456789n,
      cur: 'TON'
    }))
  })
  const times: number[] = []
  const shot = async (check = false) => {
    const t = performance.now()
    const res = await app.inject({
      url: '/api/snap',
      headers: { authorization: 'Bearer ' + auth, 'accept-encoding': 'gzip' }
    })
    times.push(performance.now() - t)
    assert.equal(res.statusCode, 200)
    if (check) {
      assert.equal(res.headers['content-encoding'], 'gzip')
      assert.equal(res.headers['cache-control'], 'private, no-store')
      const payload = JSON.parse(gunzipSync(res.rawPayload).toString())
      assert.equal(payload.u.id, sub)
      assert.equal(payload.hist.length, 5000)
      assert.equal(payload.items.filter((it: { cId: string }) => it.cId === cId).length, 300)
      assert(!JSON.stringify(payload).includes('"' + other + '"'))
    }
    return res.rawPayload.length
  }
  const bytes = await shot(true)
  times.length = 0
  const start = performance.now()
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let i = 0; i < 6; i++) await shot()
    })
  )
  times.sort((a, b) => a - b)
  console.log(
    JSON.stringify({
      bytes,
      rps: +(24000 / (performance.now() - start)).toFixed(1),
      p50: Math.round(times[11]),
      p95: Math.round(times[22])
    })
  )
} finally {
  await db.$transaction([
    db.priceHistory.deleteMany({ where: { cId } }),
    db.listing.deleteMany({ where: { cId } }),
    db.nft.deleteMany({ where: { cId } }),
    db.user.deleteMany({ where: { id: sub } })
  ])
  await app.close()
  await jobs.close()
  rd.disconnect()
  await db.$disconnect()
}
