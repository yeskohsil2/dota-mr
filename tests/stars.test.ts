import { describe, it, expect, vi } from 'vitest'
import { Api, type TelegramClient } from 'telegram'
import bigInt from 'big-integer'
import { Redis } from 'ioredis'
import { autoStars, convert, incoming, eligible } from '../apps/ub/stars'
const fromId = new Api.PeerUser({ userId: bigInt(8) })
const gift = new Api.StarGift({
  id: bigInt(11),
  stars: bigInt(15),
  convertStars: bigInt(13),
  sticker: new Api.DocumentEmpty({ id: bigInt(1) })
})
const saved = (opts: Partial<Api.SavedStarGift> = {}) =>
  new Api.SavedStarGift({ msgId: 7, fromId, date: 101, gift, convertStars: bigInt(13), ...opts })
const update = (out = false) =>
  new Api.UpdateNewMessage({
    pts: 1,
    ptsCount: 1,
    message: new Api.MessageService({
      id: 7,
      peerId: fromId,
      out,
      date: 101,
      action: new Api.MessageActionStarGift({ gift })
    })
  })
const ref = { msg: 7, gift: '11' }
it('Входящее событие запускает проверку только после первого запуска', () => {
  expect(incoming(update(), 100)).toEqual(ref)
  expect(incoming(update(true), 100)).toBeUndefined()
  expect(incoming(update(), 101)).toBeUndefined()
})
it.each([
  saved({ date: 99 }),
  saved({ date: 100 }),
  saved({ refunded: true }),
  saved({ convertStars: bigInt(0) }),
  saved({ convertStars: undefined }),
  saved({ fromId: undefined }),
  saved({ fromId: new Api.PeerUser({ userId: bigInt(9) }) }),
  saved({ fromId: new Api.PeerChannel({ channelId: bigInt(8) }) }),
  saved({ gift: new Api.StarGiftUnique({ id: bigInt(11) } as ConstructorParameters<typeof Api.StarGiftUnique>[0]) })
])('Пропуск недоступного для обмена подарка %#', async s => {
  expect(eligible(s, '9', 100)).toBe(false)
  const invoke = vi.fn().mockResolvedValue({ gifts: [s] })
  await convert({ invoke } as unknown as TelegramClient, '9', 100, ref)
  expect(invoke).toHaveBeenCalledTimes(1)
})
it('Сверка сообщения, подарка и результата Telegram', async () => {
  const invoke = vi
    .fn()
    .mockImplementation(async req => (req instanceof Api.payments.GetSavedStarGift ? { gifts: [saved()] } : false))
  const cl = { invoke } as unknown as TelegramClient
  await convert(cl, '9', 100, { ...ref, msg: 8 })
  await convert(cl, '9', 100, { ...ref, gift: '123' })
  expect(invoke).toHaveBeenCalledTimes(2)
  await expect(convert(cl, '9', 100, ref)).rejects.toThrow('Conversion rejected')
  expect(invoke.mock.calls[3][0]).toBeInstanceOf(Api.payments.ConvertStarGift)
  expect(invoke.mock.calls[3][0].stargift.msgId).toBe(7)
})
describe.skipIf(!process.env.TEST_STARS_REDIS)('Redis', () => {
  it('Событие и повторный обход после перезапуска обменивают подарок единожды', async () => {
    const url = process.env.TEST_STARS_REDIS!
    expect(new URL(url).hostname).toBe('127.0.0.1')
    const rd = new Redis(url),
      vault = String(Date.now())
    const send = vi.fn().mockResolvedValue(true),
      config = vi.fn().mockResolvedValue({ date: 100 })
    const cl = {
      addEventHandler: vi.fn(),
      removeEventHandler: vi.fn(),
      invoke: async (req: unknown) => {
        if (req instanceof Api.help.GetConfig) return config()
        if (req instanceof Api.payments.GetSavedStarGift)
          return { gifts: [saved({ msgId: (req.stargift[0] as Api.InputSavedStarGiftUser).msgId })] }
        if (req instanceof Api.payments.ConvertStarGift) return send(req)
        throw Error()
      }
    }
    const start = () => autoStars(cl as unknown as TelegramClient, vault, rd, { url }, vi.fn())
    let w = await start()
    try {
      cl.addEventHandler.mock.calls[0][0](update())
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1), { timeout: 3000 })
      await w.sync(saved())
      await w.close()
      w = await start()
      await w.sync(saved({ date: 90, msgId: 3 }))
      await w.sync(saved())
      await w.sync(saved({ msgId: 8 }))
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2), { timeout: 3000 })
      expect(send.mock.calls.map(([r]) => r.stargift.msgId)).toEqual([7, 8])
      expect(config).toHaveBeenCalledTimes(1)
    } finally {
      await w.close()
      rd.disconnect()
    }
  })
})
