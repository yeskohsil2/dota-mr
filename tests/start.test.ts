import { expect, it, vi } from 'vitest'
import { GrammyError, InputFile, type Context } from 'grammy'
import { welcome } from '../apps/bot/start'
const WEB_URL = 'https://example.org'
const setup = (type = 'private') => {
  const sendRichMessage = vi
    .fn()
    .mockResolvedValue({ rich_message: { blocks: [{ type: 'video', video: { file_id: 'cached' } }] } })
  const ctx = {
    from: { id: 42, first_name: '<Alex & Bob>' },
    chat: { type, id: 77 },
    api: { sendRichMessage }
  } as unknown as Context
  const start = welcome({ WEB_URL, SUPPORT: '@help_dm' })
  return { sendRichMessage, run: () => start(ctx) }
}
it('embeds the video, mention and two button rows in one rich message', async () => {
  const { sendRichMessage, run } = setup()
  await run()
  expect(sendRichMessage).toHaveBeenCalledTimes(1)
  const [id, { html, media }] = sendRichMessage.mock.calls[0]
  expect(id).toBe(77)
  expect(media).toEqual([{ id: 'winter', media: { type: 'video', media: expect.any(InputFile), supports_streaming: true } }])
  expect(html).toContain('<video src="tg://video?id=winter"></video>')
  expect(html).toContain('<a href="tg://user?id=42">&lt;Alex &amp; Bob&gt;</a>')
  expect(html).toContain('<tg-emoji emoji-id="5271994423658459676">🎅</tg-emoji>')
  expect(html.match(/<tg-button-row>/g)).toHaveLength(2)
  expect(html).toContain(
    'type="web_app" style="danger" url="https://example.org"><tg-emoji emoji-id="5188481279963715781">🎮</tg-emoji> Играть'
  )
  expect(html).toContain('url="https://t.me/help_dm"><tg-emoji emoji-id="5235711188481883685">💬</tg-emoji> Поддержка')
  expect(html).toContain('url="https://t.me/dmrkt_news"><tg-emoji emoji-id="5256244623965204397">📢</tg-emoji> Канал')
  await run()
  expect(sendRichMessage.mock.calls[1][1].media[0].media.media).toBe('cached')
})
it('uses a URL outside private chats', async () => {
  const { sendRichMessage, run } = setup('group')
  await run()
  expect(sendRichMessage.mock.calls[0][1].html).toContain('type="url" style="danger" url="https://example.org"')
})
it('keeps all three rich buttons when Telegram refuses custom emoji', async () => {
  const { sendRichMessage, run } = setup()
  sendRichMessage.mockRejectedValueOnce(
    new GrammyError('error', { ok: false, error_code: 400, description: 'CUSTOM_EMOJI_INVALID' }, 'sendRichMessage', {})
  )
  await run()
  const { html } = sendRichMessage.mock.calls[1][1]
  expect(html).not.toContain('tg-emoji')
  expect(html.match(/<tg-button type=/g)).toHaveLength(3)
})
