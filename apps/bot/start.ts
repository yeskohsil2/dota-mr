import { GrammyError, InputFile, type Context } from 'grammy'
import { fileURLToPath } from 'node:url'
const banner = fileURLToPath(new URL('./winter.mp4', import.meta.url))
export const welcome = ({ WEB_URL, SUPPORT }: { WEB_URL: string; SUPPORT: string }) => {
  let video: string | undefined
  return async (ctx: Context) => {
    if (!ctx.from || !ctx.chat) return
    const name = ctx.from.first_name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    const link = `<a href="tg://user?id=${ctx.from.id}">${name}</a>`
    const play = ctx.chat.type === 'private' ? { web_app: { url: WEB_URL } } : { url: WEB_URL }
    const send = (custom: boolean) => {
      const icon = (id: string) => (custom ? { icon_custom_emoji_id: id } : {})
      const santa = custom ? '<tg-emoji emoji-id="5271994423658459676">🎅</tg-emoji>' : '🎅'
      return ctx.replyWithVideo(video ?? new InputFile(banner), {
        supports_streaming: true,
        parse_mode: 'HTML',
        caption: `${santa} <i>${link}, добро пожаловать в <b>Dota Market</b></i>\n\n🏷️<b> Dota Market</b> — это единственный маркет, в котором ты сможешь быстро и надёжно продать свой NFT либо купить себе новый!`,
        reply_markup: {
          inline_keyboard: [
            [{ text: 'Играть', ...play, ...icon('5188481279963715781') }],
            [
              { text: 'Поддержка', url: 'https://t.me/' + SUPPORT.replace(/^@/, ''), ...icon('5235711188481883685') },
              { text: 'Канал', url: 'https://t.me/dmrkt_news', ...icon('5256244623965204397') }
            ]
          ]
        }
      })
    }
    const msg = await send(true).catch(e => {
      if (!(e instanceof GrammyError && e.error_code === 400 && /emoji|entities|premium|button.icon/i.test(e.description)))
        throw e
      return send(false)
    })
    video = msg.video.file_id
  }
}
