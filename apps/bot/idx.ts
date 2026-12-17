import { Bot, InlineKeyboard, GrammyError } from 'grammy'
import { cfg } from '../api/cfg'
import { db, live, lock, ok, run, jobs, post } from '../api/db'
import { WD_ST } from '@/idx'
export const bot = new Bot(cfg.BOT_TOKEN)
export const notify = async (uId: string, msg: string) => {
  if (uId === cfg.ADM || (await db.user.findUnique({ where: { id: uId } }))?.ntf) await run(bot.api.sendMessage(uId, msg))
}
bot.command('start', ctx =>
  ctx.reply('Dota Market', { reply_markup: new InlineKeyboard().webApp('Открыть маркет', cfg.WEB_URL) })
)
export const invoice = async (id: string, uId: string) => {
  const w = await db.withdrawal.findUnique({ where: { id, uId, free: false, status: 'PENDING' } })
  const dep = await db.deposit.findFirst({ where: { id, uId, address: 'XTR', hash: null } })
  ok(w || dep)
  const label = w ? 'Вывод ' + w.nId : 'Пополнение Stars'
  return bot.api.createInvoiceLink(label, 'Dota Market · ' + label, id, '', 'XTR', [
    { label, amount: w ? WD_ST : Number(dep!.amt) }
  ])
}
bot.on('pre_checkout_query', async ctx => {
  const { currency, invoice_payload: id, total_amount, from } = ctx.preCheckoutQuery,
    uId = String(from.id)
  const valid =
    currency === 'XTR' &&
    !!(
      ((await db.withdrawal.findUnique({ where: { id, uId, free: false, status: 'PENDING' } })) && total_amount === WD_ST) ||
      (await db.deposit.findFirst({ where: { id, uId, address: 'XTR', amt: total_amount, hash: null } }))
    )
  await ctx.answerPreCheckoutQuery(valid, { error_message: valid ? undefined : 'Заказ недоступен' })
})
export const hPay = (uId: string, id: string, total_amount: number, charge: string, currency: string) =>
  db.$transaction(async t => {
    await lock(t, id)
    await lock(t, 'charge' + charge)
    const seen = await t.charge.findUnique({ where: { id: charge } })
    if (seen) return seen.oId === id && seen.uId === uId
    const w = await t.withdrawal.findUnique({ where: { id, uId } })
    const dep = await t.deposit.findFirst({ where: { id, uId, address: 'XTR' } })
    if (w?.charge === charge || dep?.hash === charge) return true
    if (currency !== 'XTR') return false
    if (w?.status === 'PENDING' && !w.free && total_amount === WD_ST)
      await t.withdrawal.update({ where: { id }, data: { charge, status: 'PAID' } })
    else if (dep && !dep.hash && dep.amt === BigInt(total_amount))
      await t.deposit.update({ where: { id }, data: { hash: charge } })
    else return false
    await t.charge.create({ data: { id: charge, oId: id, uId } })
    const amt = BigInt(total_amount)
    await t.ledgerEntry.createMany({
      data: [
        { uId: '$stars', amt: -amt },
        { uId: w ? '$delivery' : uId, amt }
      ].map(v => ({ ...v, cur: 'XTR', oId: id }))
    })
    return true
  })
bot.on('message:successful_payment', async ctx => {
  const { currency, invoice_payload: id, total_amount, telegram_payment_charge_id: charge } = ctx.msg.successful_payment
  const valid = await hPay(String(ctx.from.id), id, total_amount, charge, currency)
  if (!valid) await bot.api.refundStarPayment(ctx.from.id, charge)
  await live()
})
export const claimWd = async (id: string) => {
  const r = await db.withdrawal.updateMany({
    where: { id, status: 'QUEUED', OR: [{ free: true, charge: null }, { free: false, charge: { not: null } }] },
    data: { status: 'SENDING' }
  })
  return r.count === 1
}
export const failFree = (id: string) =>
  db.$transaction(async t => {
    await lock(t, id)
    const w = await t.withdrawal.findUniqueOrThrow({ where: { id } })
    if (!w.free || w.charge || w.status !== 'QUEUED') return false
    await t.withdrawal.update({ where: { id, status: 'QUEUED' }, data: { status: 'FAILED' } })
    await t.nft.update({ where: { id: w.nId, status: 'PENDING', ownerId: w.uId }, data: { status: 'HELD' } })
    return true
  })
export const finishRefund = async (id: string) =>
  db.$transaction(async t => {
    await lock(t, id)
    const w = await t.withdrawal.findUniqueOrThrow({ where: { id } })
    if (w.status !== 'REFUNDING' || w.free || !w.charge) return
    await post(t, id, 'XTR', '$delivery', '$stars', BigInt(WD_ST))
    await t.withdrawal.update({ where: { id }, data: { status: 'REFUNDED' } })
    await t.nft.update({ where: { id: w.nId, status: 'PENDING', ownerId: w.uId }, data: { status: 'HELD' } })
  })
const refund = async (id: string, charge: string, uId: string) => {
  try {
    await bot.api.refundStarPayment(Number(uId), charge)
  } catch (e) {
    if (!(e instanceof GrammyError && e.description.includes('CHARGE_ALREADY_REFUNDED'))) throw e
  }
  await finishRefund(id)
  await live()
  await notify(uId, 'Платёж возвращён')
}
export const dispatch = async () => {
  for (const w of await db.withdrawal.findMany({ where: { status: 'REFUNDING' } }))
    if (!w.free && w.charge) await run(refund(w.id, w.charge, w.uId))

  await db.withdrawal.updateMany({ where: { status: 'PAID' }, data: { status: 'QUEUED' } })
  for (const w of await db.withdrawal.findMany({ where: { status: 'QUEUED' } }))
    await jobs.add('transfer', { id: w.id }, { jobId: w.id, attempts: 6, backoff: { type: 'exponential', delay: 15000 } })
  const cutoff = new Date(Date.now() - 1800000)
  await db.$transaction(async t => {
    for (const w of await t.withdrawal.findMany({ where: { status: 'PENDING', at: { lt: cutoff } } })) {
      await lock(t, w.id)
      if ((await t.withdrawal.updateMany({ where: { id: w.id, status: 'PENDING' }, data: { status: 'EXPIRED' } })).count)
        await t.nft.update({ where: { id: w.nId }, data: { status: 'HELD' } })
    }
  })
}
