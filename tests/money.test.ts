import { expect, it } from 'vitest'
import { minor, split, cmd } from '../packages/shared/idx'
it.each([
  ['0.000000001', 'TON', 1n],
  ['1,25', 'TON', 1250000000n],
  ['2.5', 'XTR', 0n],
  ['25', 'XTR', 25n],
  ['-5', 'TON', 0n],
  ['1e3', 'TON', 0n]
])('Цена %s %s', (a, c, v) => expect(minor(a, c)).toBe(v))
it.each([
  [100n, 5n],
  [19n, 0n],
  [100000000000001n, 5000000000000n]
])('Продажа %s', (pr, fee) => {
  const r = split(pr, 500)
  expect(r.fee).toBe(fee)
  expect(r.net + r.fee).toBe(pr)
})
it.each(['0', '-2', '0.1', '1e5'])('Запрет суммы %s', amt =>
  expect(cmd.safeParse({ key: crypto.randomUUID(), amt, op: 'sell', ids: ['a'] }).success).toBe(false)
)
it('Одна команда вывода и уникальные лоты', () => {
  const d = { key: crypto.randomUUID(), ids: ['a', 'b'], amt: '100', op: 'sell' }
  expect(cmd.safeParse(d).success).toBe(true)
  expect(cmd.safeParse({ ...d, ids: ['a', 'a'] }).success).toBe(false)
  expect(cmd.safeParse({ ...d, op: 'wd' }).success).toBe(false)
  expect(cmd.safeParse({ ...d, ownerId: 'other' }).success).toBe(false)
})
