import { GrammyError, InputFile, type Context } from 'grammy'
import { fileURLToPath } from 'node:url'
const banner = fileURLToPath(new URL('./winter.mp4', import.meta.url))
const escape = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const welcome = ({ WEB_URL, SUPPORT }: { WEB_URL: string; SUPPORT: string }) => {
  let video: string | undefined
  const support = 'https://t.me/' + encodeURIComponent(SUPPORT.replace(/^@/, ''))
  return async (ctx: Context) => {
    const { from, chat } = ctx
    if (!from || !chat) return
    const link = `<a href="tg://user?id=${from.id}">${escape(from.first_name)}</a>`
    const play = chat.type === 'private' ? 'web_app' : 'url'
    const send = (custom: boolean) => {
      const icon = (id: string, fallback: string) => (custom ? `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji> ` : '')
      const santa = custom ? icon('5271994423658459676', '🎅') : '🎅 '
      const html = `<video src="tg://video?id=winter"></video>
<p>${santa}<i>${link}, добро пожаловать в <b>Dota Market</b></i></p>
<p>🏷️ <b>Dota Market</b> — это единственный маркет, в котором ты сможешь быстро и надёжно продать свой NFT либо купить себе новый!</p>
<tg-button-row><tg-button type="${play}" style="danger" url="${escape(WEB_URL)}">${icon('5188481279963715781', '🎮')}Играть</tg-button></tg-button-row>
<tg-button-row><tg-button type="url" url="${support}">${icon('5235711188481883685', '💬')}Поддержка</tg-button><tg-button type="url" url="https://t.me/dmrkt_news">${icon('5256244623965204397', '📢')}Канал</tg-button></tg-button-row>`
      return ctx.api.sendRichMessage(
        chat.id,
        {
          html,
          media: [
            { id: 'winter', media: { type: 'video', media: video ?? new InputFile(banner), supports_streaming: true } }
          ]
        },
        { message_thread_id: ctx.msg?.message_thread_id }
      )
    }
    const msg = await send(true).catch(e => {
      if (!(e instanceof GrammyError && e.error_code === 400 && /emoji|premium|button.icon/i.test(e.description))) throw e
      return send(false)
    })
    const block = msg.rich_message.blocks.find(it => it.type === 'video')
    if (block) video = block.video.file_id
  }
}
