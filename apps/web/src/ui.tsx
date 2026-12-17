import { useState, useRef, useEffect, type ReactNode } from 'react'
import { motion, useReducedMotion, useDragControls } from 'framer-motion'
import { LockKeyhole, ArrowRight, Box, X, Star } from 'lucide-react'
import { unit, type Snap } from '@/idx'
import { open, hpt, fmt, tr } from './data'
export const Ton = ({ size = 17 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-label="TON">
    <circle cx="12" cy="12" r="12" fill="var(--ton)" />
    <path
      d="M12 19 5.1 7.7Q4.4 6.3 6.1 6.3H18Q19.6 6.3 18.8 7.7L12 19V6.3"
      fill="none"
      stroke="white"
      strokeWidth="1.65"
      strokeLinejoin="round"
    />
  </svg>
)
export const Money = ({ amt, cur = 'TON' }: { amt: string | number | bigint; cur?: string }) => {
  const [a, b] = fmt(Number(amt) / unit(cur), 9).split('.')
  return (
    <span className="money">
      {cur === 'TON' ? <Ton /> : <Star size={16} fill="var(--stars)" color="var(--stars)" />}
      <motion.span
        style={{ display: 'inline-block' }}
        key={String(amt)}
        initial={{ y: 4, opacity: 0.65 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.18 }}
      >
        {a}
        {b && <em>.{b}</em>}
      </motion.span>
    </span>
  )
}
export const Glass = ({ level = 1, children, cls = '' }: { level?: 1 | 2 | 3; children: ReactNode; cls?: string }) => (
  <div className={'glass l' + level + ' ' + cls}>{children}</div>
)
export const Empty = ({ title, action, cb }: { title: string; action: string; cb: () => void }) => (
  <div className="empty">
    <Box size={36} />
    <h2>{title}</h2>
    <p>{tr('Здесь появятся ваши данные', 'Your data will appear here')}</p>
    <button className="btn" onClick={cb}>
      {action}
    </button>
  </div>
)
export const BSheet = ({ children, full = false, title }: { children: ReactNode; full?: boolean; title: string }) => {
  const ref = useRef<HTMLDivElement>(null),
    controls = useDragControls(),
    reduce = useReducedMotion()
  useEffect(() => {
    const prev = document.activeElement
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') open()
      if (e.key !== 'Tab' || !ref.current) return
      const list = Array.from(
        ref.current.querySelectorAll<HTMLElement>(
          'button:enabled,a[href],input:enabled,select:enabled,textarea:enabled,[tabindex="0"]'
        )
      ).filter(el => el.getClientRects().length)
      const first = list[0],
        last = list.at(-1)
      if (document.activeElement === ref.current || document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first)?.focus()
      }
    }
    document.addEventListener('keydown', f)
    ref.current?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('keydown', f)
      if (prev instanceof HTMLElement && prev.isConnected) prev.focus({ preventScroll: true })
    }
  }, [])
  return (
    <motion.div
      className="veil"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      onClick={e => {
        if (e.target === e.currentTarget) open()
      }}
    >
      <motion.div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal
        aria-label={title}
        className={'sheet glass l2 ' + (full ? 'full' : '')}
        initial={{ y: reduce ? 0 : '36%' }}
        animate={{ y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 34 }}
        drag="y"
        dragListener={false}
        dragControls={controls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.03, bottom: 0.66 }}
        dragMomentum={false}
        onDragEnd={(_, v) => {
          if (v.offset.y > 85 || (v.offset.y > 20 && v.velocity.y > 600)) open()
        }}
      >
        <div className="sheet-head">
          <div className="handle" onPointerDown={e => controls.start(e)}>
            <i />
          </div>
          <div className="row between">
            <h2>{title}</h2>
            <button className="round" aria-label="Закрыть" onClick={() => open()}>
              <X size={19} />
            </button>
          </div>
        </div>
        {children}
      </motion.div>
    </motion.div>
  )
}
export const Swipe = ({
  cb,
  label,
  disabled = false,
  children
}: {
  cb: () => void
  label: string
  disabled?: boolean
  children?: ReactNode
}) => {
  const ref = useRef<HTMLDivElement>(null),
    [done, setDone] = useState(false)
  const submit = () => {
    if (done || disabled) return
    setDone(true)
    cb()
    setTimeout(() => setDone(false), 1500)
  }
  return (
    <div ref={ref} className={disabled ? 'swipe locked' : 'swipe'}>
      {children ?? (done ? '…' : label)}
      <motion.button
        disabled={disabled}
        aria-label={label}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') submit()
        }}
        drag={disabled ? false : 'x'}
        dragConstraints={ref}
        dragElastic={0}
        dragMomentum={false}
        dragSnapToOrigin
        onDragEnd={(_, v) => {
          if (v.offset.x > (ref.current!.clientWidth - 58) * 0.86) {
            hpt('medium')
            submit()
          }
        }}
      >
        {disabled ? <LockKeyhole size={20} /> : <ArrowRight />}
      </motion.button>
    </div>
  )
}
export const Chart = ({ line, mini = false }: { line: number[]; mini?: boolean }) => {
  const [idx, pick] = useState(-1),
    reduce = useReducedMotion()
  const lo = Math.min(...line),
    span = Math.max(...line) - lo || 1,
    color = mini ? (line.at(-1)! >= line[0] ? 'var(--up)' : 'var(--down)') : 'var(--accent)'
  const pts = line.map((v, i) => [(i * 320) / (line.length - 1), 95 - ((v - lo) * 85) / span])
  if (line.length < 2) return <small>Нет данных</small>
  return (
    <div
      className={mini ? 'mini chart' : 'chart'}
      onPointerLeave={() => pick(-1)}
      onPointerMove={e => {
        const b = e.currentTarget.getBoundingClientRect()
        pick(Math.round(((e.clientX - b.left) / b.width) * (line.length - 1)))
      }}
    >
      <svg viewBox="0 0 320 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#e5322d" stopOpacity=".12" />
            <stop offset="1" stopOpacity="0" />
          </linearGradient>
        </defs>
        {!mini && <path d={'M' + pts.join(' L') + ' L320 100 H0 Z'} fill="url(#fill)" />}
        <motion.polyline
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          points={pts.join(' ')}
          fill="none"
          stroke={color}
          strokeWidth={mini ? 5 : 2}
          strokeLinejoin="round"
        />
      </svg>
      {!mini && line[idx] !== undefined && (
        <small className="tip" style={{ left: Math.min(80, (idx / line.length) * 100) + '%' }}>
          {fmt(line[idx])} TON
        </small>
      )}
    </div>
  )
}

export const Avatar = ({ u }: { u: Snap['u'] }) => {
  const [bad, fail] = useState('')
  const initial = Array.from(u.name.replace(/^@/, '').trim())[0]?.toUpperCase() ?? '•'
  return (
    <span className="tg-avatar">
      {u.photo && u.photo !== bad ? (
        <img src={u.photo} alt="" referrerPolicy="no-referrer" onError={() => fail(u.photo ?? '')} />
      ) : (
        initial
      )}
    </span>
  )
}
