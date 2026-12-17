import { it, expect, vi } from 'vitest'
import { Api, type TelegramClient } from 'telegram'
import bigInt from 'big-integer'
import { chatPeer } from '../apps/ub/chat'
const userId = bigInt(12345)
const p = new Api.InputPeerUser({ userId, accessHash: bigInt(1) })
const dialog = (id = userId, topMessage = 1) =>
  Object.assign(Object.create(Api.Dialog.prototype) as Api.Dialog, { peer: new Api.PeerUser({ userId: id }), topMessage })
it('После сообщения юзербот находит личный чат и сверяет его при каждой проверке', async () => {
  const dialogs = [{ inputEntity: new Api.InputPeerChat({ chatId: userId }) as Api.TypeInputPeer, dialog: dialog() }]
  const invoke = vi
    .fn()
    .mockResolvedValueOnce({ dialogs: [dialog()] })
    .mockResolvedValueOnce({ dialogs: [] })
  const peer = chatPeer({ connected: true, iterDialogs: () => dialogs, invoke } as unknown as TelegramClient)
  expect(await peer('12345')).toBeUndefined()
  dialogs.push({ inputEntity: p, dialog: dialog() })
  expect(await peer('12345')).toBe(p)
  expect(await peer('12345')).toBeUndefined()
  expect(invoke).toHaveBeenCalledTimes(2)
})
it.each([dialog(bigInt(456)), dialog(userId, 0)])('Пустой или чужой диалог не подходит', async d => {
  const peer = chatPeer({
    connected: true,
    iterDialogs: () => [{ inputEntity: p, dialog: dialog() }],
    invoke: async () => ({ dialogs: [d] })
  } as unknown as TelegramClient)
  expect(await peer('12345')).toBeUndefined()
})
it('Ошибка Telegram не считается отсутствием чата', async () => {
  const peer = chatPeer({ connected: false } as TelegramClient)
  await expect(peer('12345')).rejects.toThrow()
})
