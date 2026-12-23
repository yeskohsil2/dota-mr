import { create } from 'zustand'
import { toast } from '@yusufceng1z/ding-react'
import type { It } from '@/idx'
const themes = ['Classic', 'Winter', 'Obsidian', 'Crimson', 'Frost', 'OLED']
export { themes }
const init = {
  theme: themes.find(v => v === localStorage.theme) ?? 'Winter',
  accent: localStorage.accent ?? '',
  glass: localStorage.glass ?? '2',
  privacy: localStorage.privacy === 'on',
  sound: localStorage.sound === 'on',
  shake: localStorage.shake === 'on',
  strength: localStorage.strength ?? 'select',
  aura: localStorage.aura !== 'off'
}
type Lists = { seen: string[]; cart: string[]; pair: string[] }
export const useHub = create(() => ({
  ...init,
  uid: '',
  seen: [] as string[],
  cart: [] as string[],
  pair: [] as string[],
  island: ''
}))
export const bind = (uid: string) => {
  if (useHub.getState().uid === uid) return
  const lists: Lists = { seen: [], cart: [], pair: [] }
  try {
    const d = JSON.parse(localStorage.getItem('dm2-' + uid) ?? '{}')
    for (const k of Object.keys(lists) as (keyof Lists)[])
      if (Array.isArray(d[k]))
        lists[k] = d[k].filter((v: unknown) => typeof v === 'string').slice(0, k === 'seen' ? 50 : k === 'cart' ? 12 : 2)
  } catch {}
  useHub.setState({ uid, ...lists })
}
export const saveList = (key: keyof Lists, v: string[]) => {
  useHub.setState({ [key]: v })
  const { uid, cart, pair, seen } = useHub.getState()
  try {
    if (uid) localStorage.setItem('dm2-' + uid, JSON.stringify({ cart, pair, seen }))
  } catch {
    toast.error('Не удалось сохранить список')
  }
}
export const toggleList = (key: 'cart' | 'pair', id: string) => {
  const a = useHub.getState()[key],
    has = a.includes(id)
  if (!has && a.length >= (key === 'cart' ? 12 : 2))
    return toast.info(key === 'cart' ? 'В корзине уже 12 лотов' : 'Сначала уберите один подарок из сравнения')
  saveList(key, has ? a.filter(v => v !== id) : [...a, id])
  toast.success(has ? 'Убрано из списка' : key === 'cart' ? 'Добавлено в корзину' : 'Добавлено в сравнение', {
    duration: 1500
  })
}
const style = () => {
  const s = useHub.getState(),
    el = document.documentElement
  el.dataset.theme = s.theme
  el.dataset.glass = s.glass
  el.dataset.private = String(s.privacy)
  el.dataset.accent = s.accent
}
style()
export const pref = <K extends keyof typeof init>(k: K, v: (typeof init)[K], msg: string) => {
  try {
    localStorage.setItem(k, typeof v === 'boolean' ? (v ? 'on' : 'off') : v)
    useHub.setState({ [k]: v })
    style()
    toast.success(msg, { duration: 1800 })
  } catch {
    toast.error('Настройки не сохранены')
  }
}
let audio: AudioContext | undefined
export const arm = () => {
  if (!useHub.getState().sound || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(() => {})
  } catch {}
}
export const tone = (sale = false) => {
  const ctx = audio
  if (!ctx || !useHub.getState().sound || ctx.state !== 'running') return
  for (const [i, v] of (sale ? [660, 990] : [520, 780]).entries()) {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * 0.065
    osc.frequency.value = v
    gain.gain.setValueAtTime(0.001, t)
    gain.gain.exponentialRampToValueAtTime(0.045, t + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.18)
  }
}
let timer = 0
export const flash = (island: string) => {
  useHub.setState({ island })
  clearTimeout(timer)
  timer = window.setTimeout(() => useHub.setState({ island: '' }), 3100)
}
export const acquired = (it: It) => {
  tone()
  flash('В инвентаре · ' + it.id)
  const el = document.querySelector('.nav [role="tab"]:last-child')
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const r = el.getBoundingClientRect(),
    img = new Image()
  img.src = it.img
  img.className = 'fly-gift'
  img.alt = ''
  document.body.append(img)
  const x = r.left + r.width / 2 - innerWidth / 2,
    y = r.top + r.height / 2 - innerHeight / 2
  img.animate(
    [
      { opacity: 0, transform: 'scale(.6)' },
      { opacity: 1, transform: 'scale(1)', offset: 0.25 },
      { opacity: 0, transform: 'translate(' + x + 'px,' + y + 'px) scale(.15)' }
    ],
    { duration: 780, easing: 'ease-in-out' }
  ).onfinish = () => img.remove()
  setTimeout(() => img.remove(), 1000)
}
