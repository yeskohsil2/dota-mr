import { warm } from './live'
import { useEffect } from 'react'
import { catalog } from './cat'
import { q, useMS } from './data'
const boot = document.getElementById('boot')
const limit = window.setTimeout(() => done(), 4500)
export const done = () => {
  if (!boot || boot.dataset.ready) return
  clearTimeout(limit)
  boot.dataset.ready = '1'
  boot.dispatchEvent(new Event('finish'))
  setTimeout(() => {
    if (!boot.isConnected) return
    boot.style.opacity = '0'
    boot.dispatchEvent(new Event('reveal'))
    boot.remove()
  }, 1800)
}
export const useBoot = (ok: boolean, error: boolean) => {
  useEffect(() => {
    if (error) return done()
    if (!ok || !boot || boot.dataset.ready) return
    const frame = requestAnimationFrame(() => {
      const fast = !(navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
      const anim = fast && useMS.getState().anim && !useMS.getState().still
      const ids = new Set<string>()
      const tasks: Promise<unknown>[] = [document.fonts.ready]
      for (const el of document.querySelectorAll<HTMLElement>('.art .back')) {
        const r = el.getBoundingClientRect()
        if (!r.width || r.top >= innerHeight || r.bottom < 0) continue
        const img = el.querySelector('img')
        if (img) {
          img.loading = 'eager'
          tasks.push(img.decode())
        }
        if (anim && el.dataset.motion) ids.add(el.dataset.motion)
      }
      for (const id of ids) tasks.push(warm(id))
      let n = 0
      const step = () => {
        boot.dataset.goal = String(52 + (42 * n++) / tasks.length)
      }
      step()
      const tm = window.setTimeout(done, 2300)
      Promise.allSettled(tasks.map(t => t.finally(step))).then(() => {
        clearTimeout(tm)
        done()
      })
      if (fast)
        window.setTimeout(() => {
          const load = () => {
            if (!document.hidden && !q.getQueryData(catalog.queryKey)) void q.prefetchQuery(catalog)
          }
          if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 3000 })
          else load()
        }, 2500)
    })
    return () => cancelAnimationFrame(frame)
  }, [ok, error])
}
