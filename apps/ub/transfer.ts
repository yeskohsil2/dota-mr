import { Api, type TelegramClient } from 'telegram'
import { reason, transferWait } from './gift'
export const wdForm = async (
  cl: TelegramClient,
  stargift: Api.InputSavedStarGiftUser,
  toId: Api.InputPeerUser,
  cap: number,
  expected?: number
) => {
  const invoice = new Api.InputInvoiceStarGiftTransfer({ stargift, toId })
  const form = await cl.invoke(new Api.payments.GetPaymentForm({ invoice }))
  if (!(form instanceof Api.payments.PaymentFormStarGift) || form.invoice.currency !== 'XTR')
    throw Object.assign(Error(), { code: 'STARS_FORM_AMOUNT_MISMATCH' })
  const amount = form.invoice.prices.reduce((a, v) => a + BigInt(v.amount.toString()), 0n)
  if (amount <= 0n || amount > BigInt(cap) || (expected !== undefined && amount !== BigInt(expected)))
    throw Object.assign(Error(), { code: 'STARS_FORM_AMOUNT_MISMATCH' })
  return { invoice, formId: form.formId, cost: Number(amount) }
}
export const recheck = async (cl: TelegramClient, s: Api.SavedStarGift, toId: Api.InputPeerUser, cap: number) => {
  const cost = Number(s.transferStars)
  if (!s.msgId || !Number.isSafeInteger(cost) || cost <= 0 || cost > cap) return
  try {
    await wdForm(cl, new Api.InputSavedStarGiftUser({ msgId: s.msgId }), toId, cap, cost)
    return null
  } catch (e) {
    const wait = transferWait(reason(e))
    if (!wait) throw e
    return new Date(Date.now() + wait * 1000)
  }
}
export const sendGift = async (
  cl: TelegramClient,
  stargift: Api.InputSavedStarGiftUser,
  toId: Api.InputPeerUser,
  cap: number,
  form: Awaited<ReturnType<typeof wdForm>> | null,
  stage: (step: string, price?: number) => void
) => {
  if (!form) {
    stage('TransferStarGift')
    try {
      await cl.invoke(new Api.payments.TransferStarGift({ stargift, toId }))
      return
    } catch (e) {
      if (!cap || !['PAYMENT_REQUIRED', 'STARGIFT_TRANSFER_FEE_REQUIRED'].includes(reason(e))) throw e
      stage('GetPaymentForm')
      form = await wdForm(cl, stargift, toId, cap)
    }
  }
  stage('SendStarsForm', form.cost)
  const paid = await cl.invoke(new Api.payments.SendStarsForm({ formId: form.formId, invoice: form.invoice }))
  if (!(paid instanceof Api.payments.PaymentResult)) throw Error('Payment not confirmed')
}
