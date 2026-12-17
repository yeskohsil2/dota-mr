import { useRef, useState, useEffect } from 'react'
import { motion, useMotionValue, useSpring, useReducedMotion } from 'framer-motion'
import { hpt, nav, open, useMS, tr } from './data'
import { Avatar } from './ui'
import type { Snap } from '@/idx'
const tabs = [
  <path d="M3.5 9.2 12 2.5l8.5 6.7v10.4c0 1-.7 1.7-1.7 1.7H5.2c-1 0-1.7-.7-1.7-1.7ZM9.1 21V12h5.8v9" />,
  <path d="M4.5 11v7a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-7M2.5 9l2-5q.4-1 2-1h11q1.6 0 2 1l2 5c0 3.8-5.8 4.2-6.3.4-.3 3.8-6.1 3.8-6.4 0-.5 3.8-6.3 3.4-6.3-.4ZM9 17h6" />,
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
  const snow = useMS(s => s.snow)
  const hidden = hide && !drag
  const paused = useMS(s => !!s.sheet) || hidden
  return (
    <motion.div
      className={snow ? 'dock winter' : 'dock'}
      data-paused={paused || undefined}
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
        <i className="repo other" aria-hidden />
        {tr('Другое', 'More')}
        {!!badges[3] && <b aria-hidden>{badges[3]}</b>}
      </button>
      <div
        className="nav"
        ref={ref}
        role="tablist"
        aria-label="Разделы"

        onContextMenu={e => e.preventDefault()}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return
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
          if (!e.isPrimary || !k.active || (!k.moved && Math.abs(e.clientX - k.start) < 6)) return
          k.moved = true
          hold(true)
          k.v = (e.clientX - k.x) / Math.max(1, e.timeStamp - k.t)
          k.x = e.clientX
          k.t = e.timeStamp
          const p = e.clientX - e.currentTarget.getBoundingClientRect().left - 3 - w / 2
          x.set(Math.max(0, Math.min(2 * w, p)))
          scale(Math.max(1, Math.min(1.22, 1.1 + Math.abs(k.v) * 0.06, 1 + (2 * Math.min(p, 2 * w - p)) / w)))
          if (near(p) !== idx) {
            hpt('select')
            pick(near(p))
          }
        }}
        onLostPointerCapture={() => {
          if (!g.current.active) return
          reset()
          x.set(Math.max(0, tab) * w)
          pick(tab)
        }}
        onPointerCancel={() => {
          reset()
          x.set(Math.max(0, tab) * w)
          pick(tab)
        }}
        onPointerUp={e => {
          const k = g.current
          if (!e.isPrimary || !k.active) return
          const p = e.clientX - e.currentTarget.getBoundingClientRect().left - 3 - w / 2
          const i = p <= 0 || p >= 2 * w ? near(p) : near(p + (k.moved && !reduce && e.timeStamp - k.t < 80 ? k.v * 60 : 0))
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
            scaleX: drag && !reduce ? stretch : 1,
            scaleY: drag && !reduce ? 1.04 : 1,
            filter: drag ? 'brightness(1.45)' : 'brightness(1)'
          }}
        >
          {snow && !reduce && <i className="spray" key={idx} aria-hidden />}
        </motion.div>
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
      {snow && !reduce && (
        <div className="flurry" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
    </motion.div>
  )
}
