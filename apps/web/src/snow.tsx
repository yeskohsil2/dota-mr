import { rates, nextFrame } from './fps'
import { useEffect, useRef } from 'react'
import { useMS } from './data'
export const Snow = () => {
  const ref = useRef<HTMLCanvasElement>(null)
  const on = useMS(s => s.snow),
    reduce = useMS(s => s.still)
  useEffect(() => {
    const el = ref.current,
      ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const boot = document.getElementById('boot')
    let paused = !!useMS.getState().sheet,
      w = 0,
      h = 0,
      frame = 0,
      next = 0,
      last = 0,
      t = 0
    const flakes = Array.from({ length: 200 }, () => {
      const z = Math.random()
      return {
        x: Math.random(),
        y: Math.random(),
        r: 0.55 + z * z * 1.4,
        v: 13 + z * 29,
        a: Math.random() * 6.28,
        star: Math.random() < 0.09
      }
    })
    const resize = () => {
      w = el.clientWidth
      h = el.clientHeight
      const d = Math.min(devicePixelRatio, document.body.classList.contains('lite') ? 1 : 1.5)
      el.width = w * d
      el.height = h * d
      ctx.setTransform(d, 0, 0, d, 0, 0)
      ctx.fillStyle = ctx.strokeStyle = '#eef5ff'
      ctx.lineCap = 'round'
    }
    const draw = (now: number) => {
      const lite = document.body.classList.contains('lite')
      if (lite && !reduce) {
        ctx.clearRect(0, 0, w, h)
        return
      }
      if (document.body.classList.contains('rolling')) {
        frame = requestAnimationFrame(draw)
        return
      }
      if (now + 0.7 >= next || !last) {
        next = nextFrame(now, next || now, rates(useMS.getState().fps, lite, document.body.classList.contains('fast')).snow)
        t += Math.min(80, now - last) / 1000
        last = now
        ctx.clearRect(0, 0, w, h)
        const n = Math.min(flakes.length, Math.ceil((w * h) / (lite ? 7200 : 3350)))
        for (let i = 0; i < n; i++) {
          const { x, y, r, v, a, star } = flakes[i]
          const px = ((x * (w + 48) + t * v * 0.16 + 22 * Math.sin(a + t * 0.56) + 48) % (w + 48)) - 24
          const py = ((y * (h + 28) + t * v) % (h + 28)) - 14
          ctx.globalAlpha = (0.23 + 0.2 * r) * (0.83 + 0.17 * Math.cos(t + a))
          ctx.beginPath()
          if (star) {
            ctx.save()
            ctx.translate(px, py)
            ctx.rotate(a + t * 0.24)
            ctx.lineWidth = 0.8
            const l = 2.8 + r
            for (let j = 0; j < 6; j++) {
              ctx.rotate(Math.PI / 3)
              ctx.moveTo(0, 0)
              ctx.lineTo(l, 0)
              ctx.moveTo(l * 0.72, -1)
              ctx.lineTo(l * 0.49, 0)
              ctx.lineTo(l * 0.72, 1)
            }
            ctx.stroke()
            ctx.restore()
          } else {
            ctx.arc(px, py, r, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
      if (!paused && !reduce && !document.hidden && !lite) frame = requestAnimationFrame(draw)
    }
    const resume = () => {
      cancelAnimationFrame(frame)
      if (!document.hidden && (!boot || boot.style.opacity)) draw(performance.now())
    }
    const ro = new ResizeObserver(() => {
      resize()
      last = 0
      resume()
    })
    const off = useMS.subscribe(s => {
      if (paused === !!s.sheet) return
      paused = !!s.sheet
      resume()
    })
    boot?.addEventListener('reveal', resume, { once: true })
    ro.observe(el)
    document.addEventListener('visibilitychange', resume)
    return () => {
      cancelAnimationFrame(frame)
      off()
      boot?.removeEventListener('reveal', resume)
      ro.disconnect()
      document.removeEventListener('visibilitychange', resume)
    }
  }, [on, reduce])
  return on ? <canvas ref={ref} className="snowfall" aria-hidden /> : null
}
