import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useInView, useReducedMotion } from 'framer-motion'
import type { AnimationItem } from 'lottie-web'
import { useMS } from './data'
import docs from './ready.json'
const local = new Set(Object.values(docs))
const save = (navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
const cache = new Map<string, string>()
const pending = new Map<string, Promise<string>>()
const player = () => import('lottie-web/build/player/lottie_light_canvas')
const get = (id: string) => {
  const hit = cache.get(id) ?? pending.get(id)
  if (hit) return hit
  const task = fetch('/anim/' + id + '.tgs', { signal: AbortSignal.timeout(8000) })
    .then(async res => {
      if (!res.ok) throw Error('TGS')
      const text = await res.text()
      if (text.length > 4194304) throw Error('TGS')
      cache.set(id, text)
      let size = 0
      for (const [key, src] of [...cache].reverse()) {
        size += src.length
        if (size > 6000000) cache.delete(key)
      }
      return text
    })
    .finally(() => pending.delete(id))
  pending.set(id, task)
  return task
}
export const warm = (id: string) => Promise.all([player(), get(id)])
type Size = 'hero' | 'card' | 'tile' | 'model'
const rates = { hero: 60, model: 60, card: 30, tile: 24 }
const limits = { hero: 768, model: 512, card: 368, tile: 168 }
type Job = { item: AnimationItem; size: Size; start: number; next: number; failed: () => void }
const jobs = new Set<Job>()
const queue = new Set<() => void>()
const drain = () => {
  const [cb] = queue
  if (!cb) return
  queue.delete(cb)
  cb()
  if (queue.size) requestAnimationFrame(drain)
}
const slot = () =>
  new Promise<void>(ok => {
    if (!queue.size) requestAnimationFrame(drain)
    queue.add(ok)
  })
let raf = 0
const tick = (now: number) => {
  raf = 0
  if (document.hidden) return
  const end = performance.now() + 10
  const overlay = !!useMS.getState().sheet
  for (const job of [...jobs]) {
    const { item, size } = job
    if (now + 1 < job.next || (size === 'card' && overlay)) continue
    if (size === 'tile' && performance.now() > end) continue
    const fps = Math.min(item.frameRate, rates[size])
    job.next = Math.max(now, job.next + 1000 / fps)
    try {
      item.goToAndStop(Math.floor((Math.max(0, now - job.start) * item.frameRate) / 1000) % item.totalFrames, true)
    } catch {
      job.failed()
    }
    if (size === 'tile' && jobs.delete(job)) jobs.add(job)
  }
  start()
}
const start = () => {
  if (!raf && jobs.size && !document.hidden && (!useMS.getState().sheet || [...jobs].some(j => j.size !== 'card')))
    raf = requestAnimationFrame(tick)
}
document.addEventListener('visibilitychange', start)
useMS.subscribe((s, prev) => {
  if (prev.sheet && !s.sheet) start()
})
export const Live = ({ id, size, children, label }: { id?: string; size: Size; children?: ReactNode; label: string }) => {
  const ref = useRef<HTMLSpanElement>(null)
  const visible = useInView(ref)
  const enabled = useMS(s => s.anim)
  const reduce = useReducedMotion()
  const play = !!id && visible && enabled && !save && !reduce
  const [state, show] = useState('')
  useEffect(() => {
    const el = ref.current
    if (!id || !play || !el) {
      show('')
      return
    }
    let disposed = false,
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
      if (size === 'tile' || size === 'card') await slot()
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
      item.setSubframe(false)
      item.addEventListener('error', () => queueMicrotask(fail))
      item.goToAndStop(0, true)
      if (!item.totalFrames || !el.querySelector('canvas')) throw Error('TGS')
      const now = performance.now()
      job = { item, size, start: now, next: now, failed: fail }
      jobs.add(job)
      start()
      ro = new ResizeObserver(() => item?.resize())
      ro.observe(el)
      show('ready')
    }
    const tm = window.setTimeout(() => load().catch(fail), size === 'tile' ? 160 : size === 'card' ? 50 : 0)
    return () => {
      disposed = true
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
      {play && state === 'fallback' ? (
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
