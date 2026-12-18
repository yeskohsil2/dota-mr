import { expect, it, vi } from 'vitest'
import { GrammyError, InputFile, type Context } from 'grammy'
import { welcome } from '../apps/bot/start'
const WEB_URL = 'https://example.org'
const setup = () => {
  const replyWithVideo = vi.fn().mockResolvedValue({ video: { file_id: 'cached' } })
  const ctx = {
    from: { id: 42, first_name: '<Alex & Bob>' },
    chat: { type: 'private' },
    replyWithVideo
  } as unknown as Context
  const start = welcome({ WEB_URL, SUPPORT: 'help_dm' })
  return { replyWithVideo, run: () => start(ctx) }
}
it('sends the banner with an escaped mention, buttons and reusable file id', async () => {
  const { replyWithVideo, run } = setup()
  await run()
  const [file, msg] = replyWithVideo.mock.calls[0]
  expect(file).toBeInstanceOf(InputFile)
  expect(msg.parse_mode).toBe('HTML')
  expect(msg.caption).toContain('<a href="tg://user?id=42">&lt;Alex &amp; Bob&gt;</a>')
  expect(msg.caption).toContain('<tg-emoji emoji-id="5271994423658459676">🎅</tg-emoji>')
  expect(msg.reply_markup.inline_keyboard).toEqual([
    [{ text: 'Играть', web_app: { url: WEB_URL }, icon_custom_emoji_id: '5188481279963715781' }],
    [
      { text: 'Поддержка', url: 'https://t.me/help_dm', icon_custom_emoji_id: '5235711188481883685' },
      { text: 'Канал', url: 'https://t.me/dmrkt_news', icon_custom_emoji_id: '5256244623965204397' }
    ]
  ])
  await run()
  expect(replyWithVideo.mock.calls[1][0]).toBe('cached')
})
it('retries without custom emoji when Telegram refuses them', async () => {
  const { replyWithVideo, run } = setup()
  replyWithVideo.mockRejectedValueOnce(
    new GrammyError('error', { ok: false, error_code: 400, description: 'CUSTOM_EMOJI_INVALID' }, 'sendVideo', {})
  )
  await run()
  const [, msg] = replyWithVideo.mock.calls[1]
  expect(msg.caption).not.toContain('tg-emoji')
  expect(JSON.stringify(msg.reply_markup)).not.toContain('icon_custom_emoji_id')
  expect(msg.reply_markup.inline_keyboard.flat()).toHaveLength(3)
})
