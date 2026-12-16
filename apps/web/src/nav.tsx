import { useRef, useState, useEffect } from 'react'
import { motion, useMotionValue, useSpring, useReducedMotion } from 'framer-motion'
import { hpt, nav, open, useMS, tr } from './data'
import { Avatar } from './ui'
import type { Snap } from '@/idx'
const tabs = [
  <path d="M3.5 9.2 12 2.5l8.5 6.7v10.4c0 1-.7 1.7-1.7 1.7H5.2c-1 0-1.7-.7-1.7-1.7ZM9.1 21V12h5.8v9" />,
  <>
    <circle cx="12" cy="7.7" r="5" />
    <path d="M6.9 21v-5.2c0-3 2.3-5.3 5.1-5.3s5.1 2.3 5.1 5.3V21" stroke="#171719" strokeWidth="4" />
    <path d="M6.9 21v-5.2c0-3 2.3-5.3 5.1-5.3s5.1 2.3 5.1 5.3V21" />
  </>,
  <>
    <rect x="3" y="7.9" width="18" height="4" rx="1.4" />
    <path d="M4.5 12v7.2c0 1 .8 1.8 1.8 1.8h11.4c1 0 1.8-.8 1.8-1.8V12M12 21V8C12 1 5 1 5 5.1 5 7 7 8 12 8c5 0 7-1 7-2.9C19 1 12 1 12 8" />
  </>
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
  return (
    <motion.div
      className="dock"
      aria-label="Навигация"
      animate={{ y: hide && !drag ? 105 : 0, opacity: hide && !drag ? 0 : 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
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
          strokeWidth="1.9"
          strokeLinejoin="round"
        >
          {[0, 90, 180, 270].map(angle => (
            <path
              key={angle}
              transform={'rotate(' + angle + ' 12 12)'}
              d="M9.2 3.2q0-1 1-1h3.6q1 0 1 1v2.5L12 8.4 9.2 5.7Z"
            />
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
                strokeWidth={i === 1 ? 2.55 : 2}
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
