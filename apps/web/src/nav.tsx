import { useRef, useState, useEffect } from 'react'
import { motion, useMotionValue, useSpring, useReducedMotion } from 'framer-motion'
import { hpt, nav, open, useMS, tr } from './data'
import { Avatar } from './ui'
import type { Snap } from '@/idx'
const tabs = [
  <path d="M3 11q0-1.7 1.4-2.8l5.5-4.5q2.1-1.7 4.2 0l5.5 4.5Q21 9.3 21 11l-.7 7.2Q20 21 17 21H7q-3 0-3.3-2.8ZM9 14l3-3 3 3-3 3Z" />,
  <path d="M4.5 11v7a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-7M2.5 9l2-5q.4-1 2-1h11q1.6 0 2 1l2 5c0 3.8-5.8 4.2-6.3.4-.3 3.8-6.1 3.8-6.4 0-.5 3.8-6.3 3.4-6.3-.4ZM9 17h6" />,
  <path d="M3 7l8-4.3q1-.5 2 0L21 7l-8 4.4q-1 .5-2 0ZM3 12l8 4.4q1 .5 2 0l8-4.4M3 17l8 4.4q1 .5 2 0l8-4.4" />
]
const routes = [5, 0, 1]
export const NBar = ({ hide, badges, u }: { hide: boolean; badges: number[]; u: Snap['u'] }) => {
  const page = useMS(s => s.tab),
    tab = routes.indexOf(page),
    ref = useRef<HTMLDivElement>(null),
    x = useMotionValue(0),
    spring = useSpring(x, { stiffness: 420, damping: 34, mass: 0.9 }),
    reduce = useReducedMotion()
  const [w, width] = useState(70),
    [drag, hold] = useState(false),
    [idx, pick] = useState(tab),
    [stretch, scale] = useState(1)
  const g = useRef({ x: 0, t: 0, v: 0, start: 0, tm: 0, moved: false, active: false })
  useEffect(() => {
    const el = ref.current!,
      ro = new ResizeObserver(() => width((el.clientWidth - 6) / 3))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    x.set(Math.max(0, tab) * w)
    pick(tab)
  }, [tab, w, x])
  const reset = () => {
    clearTimeout(g.current.tm)
    g.current.active = false
    hold(false)
    scale(1)
  }
  const near = (n: number) => Math.max(0, Math.min(2, Math.round(n / w)))
  const hidden = hide && !drag
  return (
    <motion.div
      className="dock"
      aria-label="Навигация"
      initial={false}
      style={{ pointerEvents: hidden ? 'none' : 'auto' }}
      animate={{ y: hidden && !reduce ? 96 : 0, opacity: hidden ? 0 : 1, scale: hidden && !reduce ? 0.96 : 1 }}
      transition={
        reduce
          ? { duration: 0.12 }
          : hidden
            ? { duration: 0.32, ease: [0.4, 0, 0.7, 1] }
            : { duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }
      }
    >
      <button
        className={'orb more ' + (page === 2 || page === 3 ? 'current' : '')}
        aria-haspopup="dialog"
        onClick={() => open('more')}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        >
          <path d="M5 6h5l2 3h7q2 0 2 2v7q0 2-2 2H5q-2 0-2-2V8q0-2 2-2Z" />
          {[8, 12, 16].map(x => (
            <circle key={x} cx={x} cy="14.5" r="1.1" fill="currentColor" stroke="none" />
          ))}
        </svg>
        {tr('Другое', 'More')}
        {!!badges[3] && <b aria-hidden>{badges[3]}</b>}
      </button>
      <div
        className="nav"
        ref={ref}
        role="tablist"
        aria-label="Разделы"

        onPointerDown={e => {
          const k = g.current
          if (k.active) return
          e.currentTarget.setPointerCapture(e.pointerId)
          Object.assign(k, { x: e.clientX, start: e.clientX, v: 0, t: e.timeStamp, moved: false, active: true })
          if (near(e.clientX - e.currentTarget.getBoundingClientRect().left - 3 - w / 2) === tab)
            k.tm = window.setTimeout(() => {
              hold(true)
              hpt()
            }, 80)
        }}
        onPointerMove={e => {
          const k = g.current
          if (!k.active || (!k.moved && Math.abs(e.clientX - k.start) < 6)) return
          k.moved = true
          hold(true)
          k.v = (e.clientX - k.x) / Math.max(1, e.timeStamp - k.t)
          k.x = e.clientX
          k.t = e.timeStamp
          const p = e.clientX - e.currentTarget.getBoundingClientRect().left - 3 - w / 2
          x.set(p < 0 ? p * 0.35 : p > 2 * w ? 2 * w + (p - 2 * w) * 0.35 : p)
          scale(Math.min(1.35, 1.18 + Math.abs(k.v) * 0.08))
          if (near(p) !== idx) {
            hpt('select')
            pick(near(p))
          }
        }}
        onPointerCancel={() => {
          reset()
          x.set(Math.max(0, tab) * w)
          pick(tab)
        }}
        onPointerUp={e => {
          const k = g.current
          if (!k.active) return
          const p = e.clientX - e.currentTarget.getBoundingClientRect().left - 3 - w / 2
          const i = near(p + (k.moved && !reduce && e.timeStamp - k.t < 80 ? k.v * 60 : 0))
          spring.jump(x.get())
          reset()
          x.set(i * w)
          pick(i)
          nav(routes[i])
        }}
      >
        <motion.div
          className="slider"
          style={{ width: w, opacity: idx < 0 ? 0 : 1, x: drag ? x : spring }}
          animate={{
            scaleX: drag && !reduce ? Math.max(stretch, 1.18) : 1,
            scaleY: drag && !reduce ? 1.12 : 1,
            filter: drag ? 'brightness(1.45)' : 'brightness(1)'
          }}
        />
        {tabs.map((icon, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={i === tab}
            className={i === idx ? 'current' : ''}
            onKeyDown={e => {
              if (['ArrowRight', 'ArrowLeft', 'Enter', ' '].includes(e.key)) {
                e.preventDefault()
                const j = e.key === 'ArrowRight' ? (i + 1) % 3 : e.key === 'ArrowLeft' ? (i + 2) % 3 : i
                nav(routes[j])
                ref.current?.querySelectorAll('button')[j].focus()
              }
            }}
          >
            <motion.span animate={{ scale: reduce ? 1 : i === idx ? (drag ? 1.15 : [1, 1.12, 1]) : 1 }}>
              <svg
                className="glyph"
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="24"
                height="24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {icon}
              </svg>
              {!!badges[routes[i]] && <b aria-hidden>{badges[routes[i]]}</b>}
            </motion.span>
            {tr(['Главная', 'Маркет', 'Инвентарь'][i], ['Home', 'Market', 'Inventory'][i])}
          </button>
        ))}
      </div>
      <button
        className={'orb account ' + (page === 4 ? 'current' : '')}
        aria-label={tr('Профиль', 'Profile')}
        aria-pressed={page === 4}
        onClick={() => nav(4)}
      >
        <Avatar u={u} />
      </button>
    </motion.div>
  )
}
