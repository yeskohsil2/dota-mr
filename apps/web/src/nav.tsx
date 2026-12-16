import { useRef, useState, useEffect } from 'react'
import { motion, useMotionValue, useSpring, useReducedMotion } from 'framer-motion'
import { hpt, nav, useMS, tr } from './data'
const tabs = [
  <>
    <rect x="2.7" y="3.4" width="7.2" height="7.2" rx="2.25" />
    <path
      d="M15.9 2.9q1.4-1.4 2.8 0l2.6 2.6q1.4 1.4 0 2.8l-2.6 2.6q-1.4 1.4-2.8 0l-2.6-2.6q-1.4-1.4 0-2.8Z"
      className="facet"
    />
    <rect x="2.7" y="14" width="7.2" height="7.2" rx="2.25" />
    <rect x="13.5" y="14" width="7.2" height="7.2" rx="2.25" />
  </>,
  <>
    <path d="m3.1 7.1 8.9 5 8.9-5v9a2 2 0 0 1-1 1.7l-6.9 4a2 2 0 0 1-2 0l-6.9-4a2 2 0 0 1-1-1.7Z" />
    <path d="m3.1 7.1 8-4.5a2 2 0 0 1 1.8 0l8 4.5-8.9 5Z" className="facet" />
    <path d="M12 12.1V22m-4.6-17.3 8.9 5v3.4" fill="none" />
  </>,
  <>
    <circle cx="12" cy="12" r="9.6" className="facet" />
    <path d="M12 7.9v8.2M7.9 12h8.2" strokeWidth="2.1" />
  </>,
  <>
    <path
      d="M14.6 2.3 4.4 13a.85.85 0 0 0 .62 1.45h5.4L9.2 21a.58.58 0 0 0 1 .53L20 10.8a.85.85 0 0 0-.63-1.43H14l1.6-6.5a.58.58 0 0 0-1-.57Z"
      className="facet"
    />
  </>,
  <>
    <circle cx="12" cy="7" r="4.35" className="facet" />
    <path d="M3.65 19.1c.38-3.3 3.72-5.1 8.35-5.1s7.97 1.8 8.35 5.1c.15 1.35-1 2.2-2.38 2.2H6.03c-1.38 0-2.53-.85-2.38-2.2Z" />
  </>
]
export const NBar = ({ hide, badges }: { hide: boolean; badges: number[] }) => {
  const { tab } = useMS(),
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
      ro = new ResizeObserver(() => width((el.clientWidth - 12) / 5))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    x.set(tab * w)
    pick(tab)
  }, [tab, w, x])
  const reset = () => {
    clearTimeout(g.current.tm)
    g.current.active = false
    hold(false)
    scale(1)
  }
  const near = (n: number) => Math.max(0, Math.min(4, Math.round(n / w)))
  return (
    <motion.div
      className="nav glass l3"
      ref={ref}
      role="tablist"
      aria-label="Разделы"
      animate={{ y: hide && !drag ? 95 : 0, opacity: hide && !drag ? 0 : 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      onPointerDown={e => {
        const k = g.current
        if (k.active) return
        e.currentTarget.setPointerCapture(e.pointerId)
        Object.assign(k, { x: e.clientX, start: e.clientX, v: 0, t: e.timeStamp, moved: false, active: true })
        if (near(e.clientX - e.currentTarget.getBoundingClientRect().left - 6 - w / 2) === tab)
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
        const p = e.clientX - e.currentTarget.getBoundingClientRect().left - 6 - w / 2
        x.set(p < 0 ? p * 0.35 : p > 4 * w ? 4 * w + (p - 4 * w) * 0.35 : p)
        scale(Math.min(1.35, 1.18 + Math.abs(k.v) * 0.08))
        if (near(p) !== idx) {
          hpt('select')
          pick(near(p))
        }
      }}
      onPointerCancel={() => {
        reset()
        x.set(tab * w)
        pick(tab)
      }}
      onPointerUp={e => {
        const k = g.current
        if (!k.active) return
        const p = e.clientX - e.currentTarget.getBoundingClientRect().left - 6 - w / 2
        const i = near(p + (k.moved && !reduce && e.timeStamp - k.t < 80 ? k.v * 60 : 0))
        spring.jump(x.get())
        reset()
        x.set(i * w)
        pick(i)
        nav(i)
      }}
    >
      <motion.div
        className="slider"
        style={{ width: w - 8, x: drag ? x : spring }}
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
              const j = e.key === 'ArrowRight' ? (i + 1) % 5 : e.key === 'ArrowLeft' ? (i + 4) % 5 : i
              nav(j)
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
            {!!badges[i] && <b>{badges[i]}</b>}
          </motion.span>
          {tr(
            ['Маркет', 'Мои NFT', 'Продать', 'Активность', 'Профиль'][i],
            ['Market', 'My NFTs', 'Sell', 'Activity', 'Profile'][i]
          )}
        </button>
      ))}
    </motion.div>
  )
}
