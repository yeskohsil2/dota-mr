import { useRef, useState, useEffect } from 'react'
import { motion, useMotionValue, useSpring, useReducedMotion } from 'framer-motion'
import { Box, LayoutGrid, CirclePlus, Zap, UserRound } from 'lucide-react'
import { hpt, nav, useMS, tr } from './data'
const tabs = [LayoutGrid, Box, CirclePlus, Zap, UserRound]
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
      {tabs.map((Icon, i) => (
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
            <Icon size={24} />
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
