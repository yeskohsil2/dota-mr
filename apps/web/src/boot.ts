import { warm } from './live'
import { useEffect } from 'react'
import { catalog } from './cat'
import { q, useMS } from './data'
const boot = document.getElementById('boot')
export const done = () => {
  if (!boot || boot.style.opacity) return
  boot.style.opacity = '0'
  boot.style.pointerEvents = 'none'
  setTimeout(() => boot.remove(), 260)
}
setTimeout(done, 4500)
export const useBoot = (ok: boolean, error: boolean) => {
  useEffect(() => {
    if (error) return done()
    if (!ok || !boot) return
    const frame = requestAnimationFrame(() => {
      const fast = !(navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
      const anim = fast && useMS.getState().anim && !matchMedia('(prefers-reduced-motion: reduce)').matches
      const bar = boot.querySelector('progress')!
      const ids = new Set<string>()
      const urls = new Set<string>()
      for (const el of document.querySelectorAll<HTMLElement>('.art .back')) {
        const r = el.getBoundingClientRect()
        if (!r.width || r.top >= innerHeight || r.bottom < 0) continue
        const src = el.querySelector('img')?.src
        if (src) urls.add(src)
        if (anim && el.dataset.motion) ids.add(el.dataset.motion)
      }
      if (anim && urls.size) urls.add('/gifts/masks.webp')
      const tasks: Promise<unknown>[] = [
        document.fonts.ready,
        ...Array.from(ids, warm),
        ...Array.from(urls, src => {
          const img = new Image()
          img.src = src
          return img.decode()
        })
      ]
      bar.max = tasks.length + 1
      const count = boot.querySelector('b')!
      const step = () => {
        bar.value++
        boot.style.setProperty('--fill', String(bar.position))
        count.textContent = Math.round(bar.position * 100) + '%'
      }
      step()
      const tm = setTimeout(done, 2300)
      Promise.allSettled(tasks.map(t => t.finally(step))).then(() => {
        clearTimeout(tm)
        done()
      })
      if (fast) window.setTimeout(() => q.prefetchQuery(catalog), 2500)
    })
    return () => cancelAnimationFrame(frame)
  }, [ok, error])
}
