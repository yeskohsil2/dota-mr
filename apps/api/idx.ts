import { notices } from './notices'
import { expire, poll, recordFloors } from './floor'
import { app } from './app'
import { scan } from './ton'
import { bot, dispatch } from '../bot/idx'
import { cfg } from './cfg'
import { db, run } from './db'
const cycle = async () => {
  await Promise.all([run(scan()), run(dispatch()), run(expire())])
  setTimeout(cycle, 10000)
}
const cols = await db.listing.findMany({ where: { status: 'LISTED' }, distinct: ['cId'], select: { cId: true } })
for (const { cId } of cols) await db.$transaction(t => recordFloors(t, [cId]))
const check = () => void run(poll(), () => console.warn('Floor feed unavailable'))
check()
setInterval(check, 60000)
await app.listen({ host: '0.0.0.0', port: 3000 })
void cycle()
const deliver = async () => {
  await run(notices())
  setTimeout(deliver, 4000)
}
void deliver()
if (process.env.REGISTER_WEBHOOK === '1') run(bot.api.setWebhook(cfg.WEB_URL + '/hook', { secret_token: cfg.HOOK_KEY }))
