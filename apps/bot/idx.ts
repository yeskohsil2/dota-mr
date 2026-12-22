import { fileURLToPath } from 'node:url'
import { welcome } from './start'
import { Bot, InlineKeyboard, GrammyError, InputFile } from 'grammy'
import { checkChat, chatKey } from '../api/chat'
import { cfg } from '../api/cfg'
import { db, rd, live, lock, ok, run, jobs, post } from '../api/db'
import { WD_ST } from '@/idx'
export const bot = new Bot(cfg.BOT_TOKEN)
export const notify = async (uId: string, msg: string) => {
  if (uId === cfg.ADM || (await db.user.findUnique({ where: { id: uId } }))?.ntf) await run(bot.api.sendMessage(uId, msg))
}
bot.command('start', welcome(cfg))
export const promptChat = async (uId: string) => {
  const key = chatKey(uId) + ':prompt'
  if (!(await rd.set(key, '1', 'EX', 300, 'NX'))) return
  const keyboard = new InlineKeyboard()
    .url('Открыть чат', 'https://t.me/' + cfg.VAULT)
    .row()
    .text('Проверить ещё раз', 'chat')
  await bot.api.sendMessage(
    uId,
    'Отправьте любое сообщение в чат с @' + cfg.VAULT + ', затем нажмите «Проверить ещё раз».',
    { reply_markup: keyboard }
  )
}
bot.callbackQuery('chat', async ctx => {
  if (ctx.chat?.type !== 'private' || ctx.chat.id !== ctx.from.id) return ctx.answerCallbackQuery()
  const uId = String(ctx.from.id)
  if (!(await rd.set(chatKey(uId) + ':retry', '1', 'EX', 3, 'NX')))
    return ctx.answerCallbackQuery('Подождите несколько секунд')
  const found = await checkChat(uId).catch(() => null)
  if (found === null) return ctx.answerCallbackQuery({ text: 'Telegram не отвечает. Попробуйте позже.', show_alert: true })
  if (!found) return ctx.answerCallbackQuery({ text: 'Чат не найден. Отправьте сообщение @' + cfg.VAULT, show_alert: true })
  await ctx.answerCallbackQuery('Чат найден')
  await run(
    ctx.editMessageText('Чат с @' + cfg.VAULT + ' найден. Вернитесь в маркет и продолжите операцию.', {
      reply_markup: new InlineKeyboard().webApp('Открыть маркет', cfg.WEB_URL)
    })
  )
})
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
    where: {
      id,
      status: 'QUEUED',
      OR: [
        { free: true, charge: null },
        { free: false, charge: { not: null } }
      ]
    },
    data: { status: 'SENDING' }
  })
  return r.count === 1
}
export const holdWd = (id: string, status: 'QUEUED' | 'SENDING', wdUntil: Date) =>
  db.$transaction(async t => {
    await lock(t, id)
    const w = await t.withdrawal.findUniqueOrThrow({ where: { id } })
    if (w.status !== status || (w.free ? !!w.charge : !w.charge)) return false
    await t.withdrawal.update({ where: { id, status }, data: { status: w.free ? 'FAILED' : 'REFUNDING' } })
    await t.nft.update({
      where: { id: w.nId, ownerId: w.uId, status: 'PENDING' },
      data: { wdUntil, status: w.free ? 'HELD' : 'PENDING' }
    })
    return true
  })
export const notifyHold = async (uId: string, nId: string, until: Date, free: boolean) => {
  if (uId !== cfg.ADM && !(await db.user.findUnique({ where: { id: uId } }))?.ntf) return
  const at = until.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow', dateStyle: 'long', timeStyle: 'medium' })
  const msg =
    'Telegram установил временную блокировку NFT ' +
    nId +
    '. Вывод будет доступен с ' +
    at +
    ' МСК.\n\n' +
    (free ? 'Подарок снова в инвентаре.' : 'Возврат Stars оформляется.')
  await bot.api.sendMessage(uId, msg)
  await bot.api.sendSticker(uId, new InputFile(fileURLToPath(new URL('./lock.tgs', import.meta.url))), {
    disable_notification: true
  })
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
