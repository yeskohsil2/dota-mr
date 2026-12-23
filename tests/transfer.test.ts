import { Api, type TelegramClient } from 'telegram'
import bigInt from 'big-integer'
import { it, vi, expect } from 'vitest'
import { outside } from '../apps/ub/stock'
import { recheck, wdForm, sendGift } from '../apps/ub/transfer'
vi.mock('../apps/api/db', () => ({}))
vi.mock('../apps/api/floor', () => ({}))
const ref = { id: 'ToyBear-1', ownerId: '8', msg: 17 }
const gift = (owner: number) =>
  new Api.StarGiftUnique({
    id: bigInt(1),
    slug: ref.id,
    title: 'Toy Bear',
    num: 1,
    attributes: [],
    availabilityIssued: 1,
    availabilityTotal: 1,
    ownerId: owner ? new Api.PeerUser({ userId: bigInt(owner) }) : undefined
  })
const to = new Api.InputPeerUser({ userId: bigInt(8), accessHash: bigInt(10) })
const saved = new Api.SavedStarGift({ gift: gift(7), msgId: 17, transferStars: bigInt(25), date: 100 })
const input = new Api.InputSavedStarGiftUser({ msgId: 17 })
const client = (invoke: ReturnType<typeof vi.fn>) => ({ invoke }) as unknown as TelegramClient
it.each([
  [8, 'delivered'],
  [9, 'other'],
  [7, undefined],
  [0, 'unknown']
] as const)('Сверяет получателя ручного перевода %s', async (owner, result) => {
  const invoke = vi
    .fn()
    .mockResolvedValueOnce({ gifts: [], count: 0 })
    .mockResolvedValueOnce({ gift: gift(owner) })
  expect(await outside(client(invoke), ref, '7')).toBe(result)
  expect(invoke.mock.calls[1][0].slug).toBe(ref.id)
})
it('Не считает пропуск страницы или сетевую ошибку передачей', async () => {
  const invoke = vi
    .fn()
    .mockResolvedValueOnce({ gifts: [saved] })
    .mockRejectedValueOnce(Error('timeout'))
  expect(await outside(client(invoke), ref, '7')).toBeUndefined()
  await expect(outside(client(invoke), ref, '7')).rejects.toThrow('timeout')
  expect(invoke).toHaveBeenCalledTimes(2)
})
const form = (amount: number, currency = 'XTR') =>
  new Api.payments.PaymentFormStarGift({
    formId: bigInt(2),
    invoice: new Api.Invoice({ currency, prices: [new Api.LabeledPrice({ label: 'Gift', amount: bigInt(amount) })] })
  })
it('Проверка блокировки не отправляет NFT и не платит', async () => {
  const invoke = vi
    .fn()
    .mockResolvedValueOnce(form(25))
    .mockRejectedValueOnce(Object.assign(Error(), { errorMessage: 'STARGIFT_TRANSFER_TOO_EARLY_600' }))
  expect(await recheck(client(invoke), saved, to, 10)).toBeUndefined()
  expect(await recheck(client(invoke), saved, to, 50)).toBeNull()
  const now = Date.now()
  expect(+(await recheck(client(invoke), saved, to, 50))!).toBeGreaterThanOrEqual(now + 600000)
  expect(invoke).toHaveBeenCalledTimes(2)
  for (const [req] of invoke.mock.calls) expect(req).toBeInstanceOf(Api.payments.GetPaymentForm)
})
it.each([
  [51, 'XTR'],
  [0, 'XTR'],
  [25, 'USD'],
  [27, 'XTR']
] as const)('Отклоняет неподходящий счёт %i %s', async (n, cur) => {
  await expect(wdForm(client(vi.fn().mockResolvedValue(form(n, cur))), input, to, 50, 25)).rejects.toMatchObject({
    code: 'STARS_FORM_AMOUNT_MISMATCH'
  })
})
const fee = Object.assign(Error(), { errorMessage: 'PAYMENT_REQUIRED' })
it('Переходит к оплате только при явном требовании Telegram', async () => {
  const invoke = vi
    .fn()
    .mockRejectedValueOnce(fee)
    .mockResolvedValueOnce(form(25))
    .mockResolvedValueOnce(new Api.payments.PaymentResult({ updates: new Api.UpdatesTooLong() }))
  await sendGift(client(invoke), input, to, 50, null, vi.fn())
  expect(invoke.mock.calls.map(([v]) => v.className)).toEqual([
    'payments.TransferStarGift',
    'payments.GetPaymentForm',
    'payments.SendStarsForm'
  ])
  expect(invoke.mock.calls[2][0].invoice).toBe(invoke.mock.calls[1][0].invoice)
})
it('При неизвестном исходе или нулевом лимите не делает второй запрос', async () => {
  for (const [cap, e] of [
    [50, Error('timeout')],
    [0, fee]
  ] as const) {
    const invoke = vi.fn().mockRejectedValueOnce(e)
    await expect(sendGift(client(invoke), input, to, cap, null, vi.fn())).rejects.toBe(e)
    expect(invoke).toHaveBeenCalledTimes(1)
  }
})
