import { type Snap, type Cmd, type It, unit } from '@/idx'
import gifts from './gifts.json'
import samples from './samples.json'
const dt = (min: number) => new Date(Date.now() - min * 60000).toISOString()
const seed = (): Snap => {
  const items: It[] = Array.from({ length: 45 }, (_, i) => {
    const g = gifts[i % 14],
      cId = g.id.split('-')[0],
      id =
        cId +
        '-' +
        ([4281, 1052, 7834, 2160, 3948, 1834, 6372, 942, 3814, 5276, 2971, 7832, 4728, 1837][i % 14] +
          Math.floor(i / 14) * 103),
      ownerId = i > 40 ? '101' : String(300 + i),
      cur = i % 9 === 6 ? 'XTR' : 'TON',
      at = dt(i < 2 ? i + 1 : i * 35)
    const pr = String(
      Math.round(
        [128, 84.5, 32, 46.8, 75, 56, 23, 18.5, 41.9, 8.6, 152, 24, 35, 142][i % 14] *
          (i < 14 ? 1 : 1 + i / 100) *
          unit(cur) *
          (cur === 'XTR' ? 180 : 1)
      )
    )
    return {
      id,
      cId,
      img: '/' + g.id + '.webp',
      ownerId,
      attr: g.attr as It['attr'],
      at,
      status: i > 40 ? 'HELD' : 'LISTED',
      ls: i > 40 ? undefined : { id, ownerId, status: 'LISTED', pr, at, cur }
    }
  })
  return {
    u: { id: '101', name: 'Александр', ntf: true, at: dt(60480) },
    adm: false,
    items,
    fav: [],
    bal: { TON: '284500000000', XTR: '5830' },
    freeWd: false,
    rate: 180,
    usd: 3.45,
    market: '',
    bot: '',
    vault: '',
    support: '',
    bp: 500,
    wd: [],
    ops: [],
    off: [],
    dep: [],
    hist: items.flatMap((it, i) =>
      Array.from({ length: 24 }, (_, j) => ({
        id: it.id + j,
        cId: it.cId,
        nId: it.id,
        cur: 'TON',
        pr: String(
          Math.round(
            (Number(it.ls?.pr ?? 32e9) / unit(it.ls?.cur ?? 'TON') / (it.ls?.cur === 'XTR' ? 180 : 1)) *
              1e9 *
              (1 + Math.sin(j * 0.7 + i) * 0.037 + Math.cos(i * 4 + j * 0.23) * 0.054)
          )
        ),
        at: dt(j * 96 + 30),
        buyer: j === 0 ? it.ownerId : String(900 + j),
        seller: String(901 + j)
      }))
    )
  }
}
export const read = (): Snap => {
  const s: Snap = JSON.parse(localStorage.dm ?? 'null') ?? seed()
  const ids = new Set(s.items.map(v => v.id))
  samples.forEach(({ id, attr }, i) => {
    if (ids.has(id)) return
    const cId = id.split('-')[0],
      at = dt(1500 + i),
      ownerId = String(500 + i)
    s.items.push({
      id,
      cId,
      attr: attr as It['attr'],
      img: '/gifts/cards/' + cId + '.webp',
      at,
      ownerId,
      status: 'LISTED',
      ls: { id, ownerId, status: 'LISTED', at, cur: 'TON', pr: String((15 + ((i * 31) % 903)) * 1e8) }
    })
  })
  s.u.dId = 1
  s.off = s.off.filter(v => Date.parse(v.until) > Date.now())
  s.held = Object.fromEntries(
    ['TON', 'XTR'].map(c => [c, String(s.off.reduce((a, b) => (!b.counter && b.cur === c ? a + BigInt(b.pr) : a), 0n))])
  )
  return s
}
export const write = (body: Cmd) => {
  const s = read(),
    { op, ids, key } = body,
    at = dt(0),
    uId = s.u.id
  if (op === 'reject') s.off = s.off.filter(v => v.revId !== ids[0])
  for (const [i, id] of ids.entries()) {
    const { cur, pr: amt } = op === 'cart' ? body.parts![i] : { cur: body.cur, pr: body.amt ?? '0' }
    const buying = op === 'buy' || op === 'cart'
    if (buying || op === 'offer' || op === 'cancel' || op === 'reprice') s.off = s.off.filter(v => v.lId !== id)
    if (buying || op === 'offer') {
      const held = s.off.reduce((a, v) => (!v.counter && v.cur === cur ? a + BigInt(v.pr) : a), 0n)
      if (held + BigInt(amt) > BigInt(s.bal[cur])) throw Error('Недостаточно свободных средств')
    }
    const it = s.items.find(v => v.id === id)
    if (op === 'ntf') s.u.ntf = id === 'on'
    if (buying && (!it?.ls || it.ls.pr !== amt || it.ls.cur !== cur || it.ownerId === uId || s.bp !== body.bp))
      throw Error('Обновите условия')
    if (!it) continue
    if (op === 'fav')
      s.fav = (body.liked ?? !s.fav.includes(id)) ? [...new Set([...s.fav, id])] : s.fav.filter(v => v !== id)
    if (op === 'reprice' && it.ls) it.ls.pr = amt
    if (op === 'offer') s.off.push({ lId: id, uId, pr: amt, cur, bp: s.bp, revId: key, counter: false, until: dt(-15) })
    if (buying) {
      if (BigInt(s.bal[cur]) < BigInt(amt)) throw Error('Недостаточно средств')
      s.bal[cur] = String(BigInt(s.bal[cur]) - BigInt(amt))
      s.hist.unshift({ nId: id, id: key + i, cId: it.cId, buyer: uId, seller: it.ownerId, pr: amt, cur, at })
      it.ownerId = uId
    }
    if (op === 'cancel' || buying) {
      it.ls = undefined
      it.status = 'HELD'
    }
    if (op === 'sell') {
      it.status = 'LISTED'
      it.ls = { id, cur, pr: amt, ownerId: uId, status: 'LISTED', at }
    }
  }
  if (!['ntf', 'fav', 'reserve'].includes(op)) s.ops.unshift({ id: key, op, body, at })
  localStorage.dm = JSON.stringify(s)
  return { id: key, url: undefined }
}
