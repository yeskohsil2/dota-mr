import { app } from './app'
import { scan } from './ton'
import { bot, dispatch } from '../bot/idx'
import { cfg } from './cfg'
import { db, run } from './db'
const cycle = async () => {
  await Promise.all([
    run(scan()),
    run(dispatch()),
    run(
      db.listing.updateMany({
        where: { status: 'RESERVED', until: { lte: new Date() } },
        data: { status: 'LISTED', buyer: null, bp: null, until: null }
      })
    )
  ])
  setTimeout(cycle, 10000)
}
await app.listen({ host: '0.0.0.0', port: 3000 })
void cycle()
if (process.env.REGISTER_WEBHOOK === '1') run(bot.api.setWebhook(cfg.WEB_URL + '/hook', { secret_token: cfg.HOOK_KEY }))
