import { series, type Quote } from './quotes'
import tg from '@twa-dev/sdk'
import { create } from 'zustand'
import { QueryClient } from '@tanstack/react-query'
import { toast } from '@yusufceng1z/ding-react'
import { DOC_REV, unit, type It, type Snap, type Cmd } from '@/idx'
export { tg }
export const demo = import.meta.env.DEV && !tg.initData,
  q = new QueryClient({ defaultOptions: { queries: { retry: 1 } } })
type MS = {
  tab: number
  dir: number
  sheet: string
  id: string
  col: string
  sel: string[]
  lng: string
  hpt: boolean
  snow: boolean
  anim: boolean
}
export const useMS = create<MS>(() => ({
    tab: 0,
    dir: 1,
    sheet: '',
    id: '',
    col: '',
    sel: [],
    lng: localStorage.lng ?? 'ru',
    snow: localStorage.snow !== 'off',
    anim: localStorage.anim !== 'off',
    hpt: localStorage.hpt !== 'off'
  })),
  set = useMS.setState
export const tr = (ru: string, en: string) => (useMS.getState().lng === 'ru' ? ru : en)
export const open = (sheet = '', id = useMS.getState().id) => set({ sheet, id })
export const hpt = (v: 'light' | 'medium' | 'select' | 'success' | 'error' = 'light') => {
  if (!useMS.getState().hpt || !tg.isVersionAtLeast('6.1')) return
  const h = tg.HapticFeedback
  if (v === 'select') h.selectionChanged()
  else if (v === 'success' || v === 'error') h.notificationOccurred(v)
  else h.impactOccurred(v)
}
export const nav = (tab: number) => {
  const order = [2, 3, 5, 0, 1, 4]
  set({ dir: Math.sign(order.indexOf(tab) - order.indexOf(useMS.getState().tab)), tab, sheet: '' })
  hpt('medium')
}
export const err = (e: unknown) => {
  hpt('error')
  toast.error(e instanceof Error ? e.message : 'Ошибка сети')
}
let token = '',
  renew = 0
export const api = async <T>(path: string, d?: unknown): Promise<T> => {
  const r = await fetch('/api/' + path, {
    method: d === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(d)
  })
  const v = await r.json()
  if (!r.ok) {
    if (r.status === 401) token = ''
    throw Error(v.error)
  }
  return v
}
type Session = { token: string; accepted: boolean }
const login = async (path: string, d: unknown) => {
  const v = await api<Session>(path, d)
  token = v.token
  renew = Date.now() + 480000
  return v.accepted
}
export const gate = async () => {
  if (demo) return localStorage.dmConsent === DOC_REV
  if (!tg.initData) throw Error('Откройте Dota Market в Telegram')
  return login('auth', tg.initData)
}
export const accept = async () => {
  if (demo) {
    localStorage.dmConsent = DOC_REV
    return true
  }
  return login('accept', { terms: DOC_REV, privacy: DOC_REV })
}
export const snap = async () => {
  if (import.meta.env.DEV && demo) return (await import('./demo')).read()
  if (!token || renew < Date.now()) {
    const ok = token ? await login('renew', {}) : await gate()
    if (!ok) throw Error('Откройте приложение заново')
  }
  return api<Snap>('snap')
}
export const refresh = () => q.invalidateQueries({ queryKey: ['snap'] })
let busy = false
export const act = async (op: Cmd['op'], ids: string[], extra: Partial<Cmd> = {}, msg = '') => {
  if (busy) return
  busy = true
  try {
    const d = { op, ids, cur: 'TON' as const, key: crypto.randomUUID(), ...extra }
    const r =
      import.meta.env.DEV && demo ? (await import('./demo')).write(d) : await api<{ id: string; url?: string }>('act', d)
    await refresh()
    if (r.url)
      tg.openInvoice(r.url, () => {
        void refresh()
      })
    if (msg) {
      hpt('success')
      toast.success(msg, { duration: 3000 })
    }
    return r
  } catch (e) {
    err(e)
  } finally {
    busy = false
  }
}
export const name = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2')
export const fmt = (v: number, d = 2) => v.toLocaleString('en-US', { maximumFractionDigits: d, useGrouping: false })
export const val = (it: It, s: Snap) =>
  Number(it.ls?.pr ?? 0) / unit(it.ls?.cur ?? 'TON') / (it.ls?.cur === 'XTR' ? s.rate : 1)
export const stats = (s: Snap, rows: Quote[] = []) =>
  [...new Set(s.items.map(it => it.cId))].map(cId => {
    const items = s.items.filter(it => it.cId === cId),
      ls = items.filter(it => it.ls?.status === 'LISTED'),
      hist = s.hist.filter(h => h.cId === cId).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    const cost = (h: Snap['hist'][number]) => Number(h.pr) / unit(h.cur) / (h.cur === 'XTR' ? s.rate : 1)
    const day = hist.filter(h => Date.parse(h.at) > Date.now() - 86400000)
    const old = hist.filter(h => Date.parse(h.at) <= Date.now() - 86400000).at(-1)
    const fl = ls.length ? Math.min(...ls.map(it => val(it, s))) : hist.length ? cost(hist.at(-1)!) : 0
    return {
      cId,
      fl,
      market: series(rows, cId),
      times: hist.map(v => Date.parse(v.at)),
      img: items[0].img,
      n: ls.length,
      pct: old && day.length ? (cost(day.at(-1)!) / cost(old) - 1) * 100 : 0,
      vol: day.reduce((a, h) => a + cost(h), 0),
      line: hist.map(cost)
    }
  })
export type St = ReturnType<typeof stats>
export type Props = { s: Snap; st: St; offline?: boolean }
export const diff = (it: It, { s, st }: Props) => {
  const comp = s.items.filter(v => v.cId === it.cId && v.id !== it.id && v.ls?.status === 'LISTED').map(v => val(v, s))
  const fl = comp.length ? Math.min(...comp) : st.find(v => v.cId === it.cId)?.fl
  return fl ? Math.round((val(it, s) / fl - 1) * 100) : 0
}
