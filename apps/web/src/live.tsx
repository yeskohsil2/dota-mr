import { rates, nextFrame } from './fps'
import { useEffect, useRef, useState, type RefObject, type ReactNode } from 'react'
import type { AnimationItem } from 'lottie-web'
import { useMS } from './data'
import docs from './ready.json'
const local = new Set(Object.values(docs))
const save = (navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
const cache = new Map<string, string>()
let cached = 0
const pending = new Map<string, Promise<string>>()
const player = () => import('lottie-web/build/player/lottie_light_canvas')
export type Duck = 'utya' | 'market' | 'search' | 'sell' | 'events' | 'home' | 'offers'
export type Pack = Duck | 'ton' | 'stars'
export const packSrc = (id: string) => (id === 'utya' ? '/utya' : '/stickers/' + id)
const packs = new Set<string>(['utya', 'market', 'search', 'sell', 'events', 'home', 'offers', 'ton', 'stars'])
const get = (id: string) => {
  const src = cache.get(id)
  if (src) {
    cache.delete(id)
    cache.set(id, src)
    return src
  }
  const hit = pending.get(id)
  if (hit) return hit
  const packed = packs.has(id)
  const task = fetch(packed ? packSrc(id) + '.lottie' : '/anim/' + id + '.tgs', { signal: AbortSignal.timeout(8000) })
    .then(async res => {
      if (!res.ok) throw Error('TGS')
      const text = packed ? await import('./duck').then(m => m.readPack(res, id)) : await res.text()
      if (!text.startsWith('{') && !text.trimStart().startsWith('{')) throw Error('TGS')
      if (text.length > 4194304) throw Error('TGS')
      cache.set(id, text)
      cached += text.length
      while (cached > 6000000) {
        const key = cache.keys().next().value!
        cached -= cache.get(key)!.length
        cache.delete(key)
      }
      return text
    })
    .finally(() => pending.delete(id))
  pending.set(id, task)
  return task
}
export const warm = (id: string) => Promise.all([player(), get(id)])
type Size = 'coin' | 'hero' | 'card' | 'tile' | 'model'
const limits = { coin: 96, hero: 768, model: 512, card: 368, tile: 168 }
type Job = { front: boolean; item: AnimationItem; size: Size; start: number; next: number; failed: () => void }
const jobs = new Set<Job>()
const batch: Job[] = []
const queue = new Set<() => void>()
const boot = document.getElementById('boot')
let loading = !!boot && !boot.style.opacity
let raf = 0,
  rolling = 0
const start = () => {
  if (!loading && !raf && !rolling && !document.hidden && (queue.size || jobs.size)) raf = requestAnimationFrame(tick)
}
const tick = (now: number) => {
  raf = 0
  if (rolling || document.hidden) return
  const cls = document.body.classList
  const lite = cls.contains('lite')
  const end = performance.now() + (lite ? 2 : cls.contains('fast') ? 3 : 5)
  const state = useMS.getState(),
    limitsFps = rates(state.fps, lite, cls.contains('fast'))
  const overlay = !!state.sheet
  const init = queue.values().next().value
  if (init) {
    queue.delete(init)
    init()
  }
  let active = false,
    tiles = 0
  batch.length = 0
  for (const job of jobs) batch.push(job)
  for (const job of batch) {
    const { size, item } = job
    if (overlay && !job.front) continue
    active = true
    if (now + 0.7 < job.next) continue
    if ((size === 'tile' || size === 'card') && performance.now() > end) continue
    if (size === 'tile' && ++tiles > 4) continue
    const smooth = size === 'hero' || size === 'model'
    const fps = smooth ? limitsFps[size] : Math.min(item.frameRate, limitsFps[size])
    job.next = nextFrame(now, job.next, fps)
    try {
      const frame = ((Math.max(0, now - job.start) * item.frameRate) / 1000) % item.totalFrames
      item.goToAndStop(smooth ? frame : Math.floor(frame), true)
    } catch {
      job.failed()
    }
    if ((size === 'card' || size === 'tile') && jobs.delete(job)) jobs.add(job)
  }
  batch.length = 0
  if (active || queue.size) start()
}
const watchers = new Map<Element, (on: boolean) => void>()
const changed = new Map<Element, boolean>()
const observer = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (rolling) changed.set(target, isIntersecting)
    else watchers.get(target)?.(isIntersecting)
  }
})
export const useView = (ref: RefObject<HTMLElement>, watch = true) => {
  const [visible, set] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !watch) return
    watchers.set(el, set)
    observer.observe(el)
    return () => {
      observer.unobserve(el)
      watchers.delete(el)
      changed.delete(el)
    }
  }, [watch, ref])
  return watch && visible
}
const scroll = (e: Event) => {
  if (!(e.target instanceof HTMLElement) || !e.target.matches('main,.tiles,.sheet')) return
  if (!rolling) document.body.classList.add('rolling')
  clearTimeout(rolling)
  rolling = window.setTimeout(() => {
    rolling = 0
    document.body.classList.remove('rolling')
    for (const [el, on] of changed) watchers.get(el)?.(on)
    changed.clear()
    start()
  }, 105)
}
const resume = () => {
  loading = false
  start()
}
if (loading) boot?.addEventListener('reveal', resume, { once: true })
document.addEventListener('scroll', scroll, { capture: true, passive: true })
document.addEventListener('visibilitychange', start)
const off = useMS.subscribe((s, prev) => {
  if (prev.fps !== s.fps) for (const job of jobs) job.next = performance.now()
  if (prev.sheet !== s.sheet || prev.fps !== s.fps) start()
})
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    off()
    boot?.removeEventListener('reveal', resume)
    observer.disconnect()
    cancelAnimationFrame(raf)
    clearTimeout(rolling)
    document.body.classList.remove('rolling')
    document.removeEventListener('scroll', scroll, true)
    document.removeEventListener('visibilitychange', start)
  })
export const Live = ({ id, size, children, label }: { id?: string; size: Size; children?: ReactNode; label: string }) => {
  const ref = useRef<HTMLSpanElement>(null)
  const enabled = useMS(s => s.anim)
  const reduce = useMS(s => s.still)
  const play = useView(ref, !!id && enabled && !save && !reduce)
  const [state, show] = useState('')
  useEffect(() => {
    const el = ref.current
    if (!id || !play || !el) {
      show('')
      return
    }
    let release: (() => void) | undefined,
      disposed = false,
      item: AnimationItem | undefined,
      job: Job | undefined,
      ro: ResizeObserver | undefined
    const stop = () => {
      if (job) jobs.delete(job)
      ro?.disconnect()
      item?.destroy()
      item = undefined
    }
    const fail = () => {
      if (disposed) return
      stop()
      show('fallback')
    }
    const load = async () => {
      const [{ default: lottie }, text] = await warm(id)
      if (disposed) return
      if (size === 'tile' || size === 'card')
        await new Promise<void>(ok => {
          release = ok
          queue.add(ok)
          start()
        })
      if (disposed) return
      const data = JSON.parse(text)
      if (
        !(data.fr > 0 && data.fr <= 120 && data.op > (data.ip ?? 0) && data.layers?.length) ||
        data.assets?.some((v: { p?: string; u?: string }) => v.p || v.u)
      )
        throw Error('TGS')
      const width = Math.max(1, el.clientWidth)
      const dpr = Math.min(limits[size] / width, Math.max(2, devicePixelRatio))
      item = lottie.loadAnimation({
        container: el,
        renderer: 'canvas',
        animationData: data,
        loop: true,
        autoplay: false,
        rendererSettings: { dpr, clearCanvas: true }
      })
      item.setSubframe(size === 'hero' || size === 'model')
      item.addEventListener('error', () => queueMicrotask(fail))
      item.goToAndStop(0, true)
      if (!item.totalFrames || !el.querySelector('canvas')) throw Error('TGS')
      const now = performance.now()
      job = { front: !!el.closest('.veil'), item, size, start: now, next: now, failed: fail }
      if (item.totalFrames > 1) {
        jobs.add(job)
        start()
      }
      let w = width,
        h = el.clientHeight
      ro = new ResizeObserver(() => {
        if (el.clientWidth === w && el.clientHeight === h) return
        w = el.clientWidth
        h = el.clientHeight
        item?.resize()
      })
      ro.observe(el)
      show('ready')
    }
    const begin = () => load().catch(fail)
    const tm = window.setTimeout(
      () => {
        if (rolling && (size === 'tile' || size === 'card')) {
          release = begin
          queue.add(begin)
        } else begin()
      },
      size === 'tile' ? 140 : size === 'card' ? 50 : 0
    )
    return () => {
      disposed = true
      if (release) queue.delete(release)
      clearTimeout(tm)
      stop()
      el.replaceChildren()
    }
  }, [play, id, size])
  const ready = play && state === 'ready'
  return (
    <>
      <span
        ref={ref}
        aria-hidden={!ready || !label}
        role="img"
        aria-label={label}
        className={'vector ' + size + '-vector' + (ready ? ' playing' : '')}
      />
      {play && state === 'fallback' && !packs.has(id!) ? (
        <img
          className={size === 'model' ? 'model fallback' : 'fallback'}
          src={(local.has(id!) ? '/motion/' : '/anim/') + id + '.webp'}
          alt={label}
          onError={() => show('static')}
        />
      ) : (
        children
      )}
    </>
  )
}
