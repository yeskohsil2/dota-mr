import { Queue, QueueEvents } from 'bullmq'
import { connection, rd } from './db'
import { cfg } from './cfg'
export const chatKey = (uId: string) => 'chat:' + cfg.VAULT.toLowerCase() + ':' + uId
const queue = () => {
  const q = new Queue<{ uId: string; vault: string }, boolean>('chat', { connection })
  const ev = new QueueEvents('chat', { connection })
  ev.on('error', () => console.error('Chat events unavailable'))
  q.on('error', () => console.error('Chat queue unavailable'))
  return { q, ev }
}
let state: ReturnType<typeof queue> | undefined
export const closeChat = async () => {
  if (state) await Promise.all([state.ev.close(), state.q.close()])
  state = undefined
}
const active = new Map<string, Promise<boolean>>()
const check = async (uId: string) => {
  const k = chatKey(uId)
  const { q, ev } = (state ??= queue())
  const job = await q.add(
    'check',
    { uId, vault: cfg.VAULT },
    { removeOnComplete: { age: 30, count: 500 }, removeOnFail: 100 }
  )
  const found = await job.waitUntilFinished(ev, 8000)
  if (typeof found !== 'boolean') throw Error('Chat unavailable')
  if (found) await rd.set(k, '1', 'EX', 180)
  else await rd.del(k)
  return found
}
export const checkChat = (uId: string) => {
  const prev = active.get(uId)
  if (prev) return prev
  const task = check(uId)
    .catch(async e => {
      await rd.del(chatKey(uId))
      throw e
    })
    .finally(() => active.delete(uId))
  active.set(uId, task)
  return task
}
