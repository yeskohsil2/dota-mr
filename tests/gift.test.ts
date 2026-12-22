import { RPCMessageToError } from 'telegram/errors/index.js'
import { expect, it, vi } from 'vitest'
import { Api } from 'telegram'
import bigInt from 'big-integer'
import { receive, reason, transferWait } from '../apps/ub/gift'
const nft = vi.hoisted(() => ({ findUnique: vi.fn(), createMany: vi.fn(), updateMany: vi.fn() }))
vi.mock('../apps/api/db', () => ({
  db: { nft, user: { findUnique: async () => ({ id: '8' }) }, collection: { upsert: vi.fn() } }
}))
const gift = new Api.StarGiftUnique({
  id: bigInt(5),
  title: 'Toy Bear',
  slug: 'ToyBear-7',
  num: 7,
  attributes: [],
  availabilityIssued: 10,
  availabilityTotal: 10
})
const saved = new Api.SavedStarGift({ gift, msgId: 17, date: 100, fromId: new Api.PeerUser({ userId: bigInt(8) }) })
it('Зачисляет NFT без скачивания миниатюры, пропускает повтор', async () => {
  nft.createMany.mockResolvedValue({ count: 1 })
  expect(await receive(saved)).toEqual({ ownerId: '8', id: 'ToyBear-7' })
  expect(nft.createMany).toHaveBeenCalledWith({
    data: [expect.objectContaining({ msg: 17, img: 'https://nft.fragment.com/gift/toybear-7.medium.jpg', status: 'HELD' })],
    skipDuplicates: true
  })
  nft.findUnique.mockResolvedValueOnce({ status: 'HELD', msg: 17 })
  expect(await receive(saved)).toBe('known')
  expect(nft.createMany).toHaveBeenCalledTimes(1)
})
it('Не перезаписывает изменившийся депозит', async () => {
  nft.findUnique.mockResolvedValueOnce({ status: 'WITHDRAWN', msg: 15 })
  nft.updateMany.mockResolvedValueOnce({ count: 0 })
  expect(await receive(saved)).toBe('known')
  expect(nft.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: gift.slug, status: 'WITHDRAWN', msg: 15 } })
  )
})
it('Не печатает текст ошибок и неизвестные коды', () => {
  const e = Object.assign(new Error('secret'), { errorMessage: 'secret' })
  expect(reason(e)).toBe('Error')
  expect(reason({ ...e })).toBe('UNKNOWN')
  expect(reason(Object.assign(e, { errorMessage: 'SESSION_REVOKED' }))).toBe('SESSION_REVOKED')
})
it.each(['BALANCE_TOO_LOW', 'STARGIFT_TRANSFER_TOO_EARLY', 'FLOOD_WAIT_35', 'PEER_ID_INVALID'])(
  'Показывает только код отказа %s',
  errorMessage => {
    expect(reason(Object.assign(new Error('private'), { errorMessage }))).toBe(errorMessage)
  }
)

const rpc = (errorMessage: string) =>
  RPCMessageToError(
    new Api.RpcError({ errorCode: 400, errorMessage }),
    new Api.payments.GetPaymentForm({
      invoice: new Api.InputInvoiceStarGiftTransfer({
        stargift: new Api.InputSavedStarGiftUser({ msgId: 17 }),
        toId: new Api.InputPeerSelf()
      })
    })
  )
it.each([
  'API_GIFT_RESTRICTED_UPDATE_APP',
  'STARGIFT_TRANSFER_TOO_EARLY_86321',
  'TO_ID_INVALID',
  'USER_DISALLOWED_STARGIFTS'
])('Сохраняет код Telegram %s', code => {
  expect(reason(rpc(code))).toBe(code)
})
it('Отделяет ожидание перевода от прочих ошибок и скрывает текст', () => {
  expect(transferWait(reason(rpc('STARGIFT_TRANSFER_TOO_EARLY_86321')))).toBe(86321)
  expect(transferWait('FLOOD_WAIT_35')).toBeUndefined()
  expect(reason(rpc('secret data https://example.org'))).toBe('RPC_400')
})
