import { create } from 'zustand'
import { Heart } from 'lucide-react'
import { api, demo, err, q, refresh } from './data'
import type { Snap, Cmd } from '@/idx'
const usePending = create(() => new Map<string, boolean>())
export const toggle = async (id: string, initial: boolean) => {
  const prev = usePending.getState()
  usePending.setState(new Map(prev).set(id, !(prev.get(id) ?? initial)), true)
  if (prev.has(id)) return
  try {
    let liked = initial
    while (liked !== usePending.getState().get(id)) {
      liked = !liked
      const d: Cmd = { op: 'fav', cur: 'TON', key: crypto.randomUUID(), ids: [id], liked }
      if (import.meta.env.DEV && demo) (await import('./demo')).write(d)
      else await api('act', d)
      if (q.isFetching({ queryKey: ['snap'] })) void refresh()
      q.setQueryData<Snap>(['snap'], s =>
        s && s.fav.includes(id) !== liked ? { ...s, fav: liked ? [...s.fav, id] : s.fav.filter(v => v !== id) } : s
      )
    }
  } catch (e) {
    err(e)
    void refresh()
  } finally {
    const next = new Map(usePending.getState())
    next.delete(id)
    usePending.setState(next, true)
  }
}
export const Fav = ({ id, initial, card = false }: { id: string; initial: boolean; card?: boolean }) => {
  const liked = usePending(s => s.get(id)) ?? initial
  return (
    <button
      aria-label="Избранное"
      aria-pressed={liked}
      className={'fav' + (card ? ' heart' : '') + (liked ? ' red' : '')}
      onClick={() => void toggle(id, initial)}
    >
      <Heart size={card ? 18 : 24} fill={liked ? 'currentColor' : 'none'} />
    </button>
  )
}
