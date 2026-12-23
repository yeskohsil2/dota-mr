import { db, run, live } from './db'
import { cfg } from './cfg'
import { bot } from '../bot/idx'
import { InlineKeyboard } from 'grammy'
export const notices = async () => {
  const now = new Date()
  if ((await db.bid.deleteMany({ where: { until: { lte: now } } })).count) await live()
  const rows = await db.notice.findMany({ where: { at: { lte: now }, tries: { lt: 6 } }, orderBy: { at: 'asc' }, take: 12 })
  for (const v of rows) {
    const r = await db.notice.updateMany({
      where: { id: v.id, tries: v.tries },
      data: { tries: { increment: 1 }, at: new Date(Date.now() + 60000 * 2 ** v.tries) }
    })
    if (!r.count) continue
    if ((await db.user.findUnique({ where: { id: v.uId } }))?.ntf) {
      const url = new URL(cfg.WEB_URL)
      url.searchParams.set('gift', v.nId)
      const sent = await run(
        bot.api.sendMessage(v.uId, v.msg, {
          reply_markup: new InlineKeyboard().webApp(
            v.msg.startsWith('Снайпер') ? 'Посмотреть и купить' : 'Открыть подарок',
            url.href
          )
        })
      )
      if (!sent) continue
    }
    await db.notice.deleteMany({ where: { id: v.id } })
  }
}
