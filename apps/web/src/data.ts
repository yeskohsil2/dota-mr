import { useHub } from './hub'
import { target, type Fps } from './fps'
export { val, stats, diff, row, type Props, type St } from './calc'
import tg from '@twa-dev/sdk'
import { create } from 'zustand'
import { QueryClient } from '@tanstack/react-query'
import { toast } from '@yusufceng1z/ding-react'
import { DOC_REV, type Snap, type Cmd } from '@/idx'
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
  fps: Fps
  still: boolean
  anim: boolean
}
const motionPref = matchMedia('(prefers-reduced-motion: reduce)')
export const useMS = create<MS>(() => ({
    fps: target(localStorage.getItem('fps')),
    still: motionPref.matches,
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
const syncMotion = () => set({ still: motionPref.matches })
motionPref.addEventListener('change', syncMotion)
if (import.meta.hot) import.meta.hot.dispose(() => motionPref.removeEventListener('change', syncMotion))
export const tr = (ru: string, en: string) => (useMS.getState().lng === 'ru' ? ru : en)
export const open = (sheet = '', id = useMS.getState().id) => set({ sheet, id })
let lastTap = -Infinity
export const hpt = (v: 'light' | 'select' | 'success' | 'error' = 'select') => {
  if (!useMS.getState().hpt || !tg.isVersionAtLeast('6.1')) return
  const h = tg.HapticFeedback
  if (v === 'success' || v === 'error') return h.notificationOccurred(v)
  const now = performance.now()
  if (now - lastTap < 45) return
  lastTap = now
  const strength = useHub.getState().strength
  if (strength === 'light' || strength === 'soft') h.impactOccurred(strength)
  else if (v === 'select') h.selectionChanged()
  else h.impactOccurred(v)
}
export const nav = (tab: number) => {
  const order = [2, 3, 5, 0, 1, 4]
  set({ dir: Math.sign(order.indexOf(tab) - order.indexOf(useMS.getState().tab)), tab, sheet: '' })
}
export const err = (e: unknown) => {
  hpt('error')
  toast.error(e instanceof Error ? e.message : 'Ошибка сети', { duration: 3000 })
}
let token = '',
  renew = 0
export const liveToken = () => token
export const api = async <T>(path: string, d?: unknown, signal?: AbortSignal): Promise<T> => {
  const sent = token
  const r = await fetch('/api/' + path, {
    signal,
    method: d === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(d)
  })
  const v = await r.json()
  if (!r.ok) {
    if (r.status === 401 && token === sent) token = ''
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
const formats = new Map<number, Intl.NumberFormat>()
export const fmt = (v: number, d = 2) => {
  let f = formats.get(d)
  if (!f) {
    f = new Intl.NumberFormat('en-US', { maximumFractionDigits: d, useGrouping: false })
    formats.set(d, f)
  }
  return f.format(v)
}
