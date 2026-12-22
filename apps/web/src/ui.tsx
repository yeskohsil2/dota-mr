import { Live, packSrc, type Pack, type Duck } from './live'
import { stamp } from './quotes'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import { motion, useReducedMotion, useDragControls, useIsPresent } from 'framer-motion'
import { LockKeyhole, ArrowRight, X, Star } from 'lucide-react'
import { unit, type Snap } from '@/idx'
import { open, hpt, fmt } from './data'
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
export const useWdUntil = (at?: string | null) => {
  const [, update] = useState(0)
  const until = Date.parse(at ?? '')
  useEffect(() => {
    if (!Number.isFinite(until)) return
    let tm: number
    const check = () => {
      const ms = until - Date.now()
      if (ms > 0) tm = window.setTimeout(check, Math.min(ms, 2147483647))
      else update(v => v + 1)
    }
    check()
    return () => clearTimeout(tm)
  }, [until])
  return until > Date.now() ? new Date(until) : null
}
export const Sticker = ({ id, small = false }: { id: Pack; small?: boolean }) => {
  const coin = id === 'ton' || id === 'stars'
  return (
    <span
      className={coin ? 'coin' : small ? 'utya mini-duck' : 'utya'}
      data-pack={id}
      role={coin ? 'img' : undefined}
      aria-label={coin ? (id === 'ton' ? 'TON' : 'Telegram Stars') : undefined}
      aria-hidden={!coin}
    >
      <Live key={id} id={id} size={coin ? 'coin' : small ? 'model' : 'card'} label="">
        <img src={packSrc(id) + '.webp'} alt="" />
      </Live>
    </span>
  )
}
export const Money = ({
  amt,
  cur = 'TON',
  coin = false
}: {
  amt: string | number | bigint
  cur?: string
  coin?: boolean
}) => {
  const [a, b] = fmt(Number(amt) / unit(cur), 9).split('.')
  return (
    <span className="money">
      {coin ? (
        <Sticker id={cur === 'TON' ? 'ton' : 'stars'} />
      ) : cur === 'TON' ? (
        <Ton />
      ) : (
        <Star size={16} fill="var(--stars)" color="var(--stars)" />
      )}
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
export const Empty = ({
  title,
  action,
  cb,
  duck,
  hint
}: {
  title: string
  action: string
  cb: () => void
  duck: Duck
  hint: string
}) => (
  <div className="empty">
    <Sticker id={duck} />
    <h2>{title}</h2>
    <p>{hint}</p>
    <button className="btn" onClick={cb}>
      {action}
    </button>
  </div>
)
export const BSheet = ({ children, full = false, title }: { children: ReactNode; full?: boolean; title: string }) => {
  const present = useIsPresent()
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
      style={{ pointerEvents: present ? 'auto' : 'none' }}
      exit={{ opacity: 0, transition: { duration: reduce ? 0.1 : 0.23, ease: 'easeIn' } }}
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
        exit={{ y: reduce ? 0 : '102%', transition: { duration: reduce ? 0.1 : 0.235, ease: [0.42, 0, 0.85, 0.65] } }}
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
            hpt('light')
            submit()
          }
        }}
      >
        {disabled ? <LockKeyhole size={20} /> : <ArrowRight />}
      </motion.button>
    </div>
  )
}
export const Chart = ({
  line,
  times,
  mini = false,
  market = false
}: {
  line: number[]
  times?: number[]
  mini?: boolean
  market?: boolean
}) => {
  const [idx, pick] = useState(-1),
    reduce = useReducedMotion(),
    timer = useRef(0),
    pressed = useRef(false),
    x = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (!line.length) return <small>Нет данных за этот период</small>
  const lo = Math.min(...line),
    hi = Math.max(...line)
  const color = mini ? (line.at(-1)! >= line[0] ? 'var(--up)' : 'var(--down)') : 'var(--accent)'
  const gap = (i: number) => market && times && i > 0 && times[i] - times[i - 1] > 86400000
  const pts = line.map((v, i) => [
    line.length === 1 ? 160 : (i * 320) / (line.length - 1),
    hi === lo ? 50 : 90 - ((v - lo) * 80) / (hi - lo)
  ])
  const path = pts.map(([a, b], i) => (!i || gap(i) ? 'M' : 'L') + a + ' ' + b).join(' ')
  const select = (el: HTMLDivElement, at: number) => {
    const b = el.getBoundingClientRect()
    pick(Math.max(0, Math.min(line.length - 1, Math.round(((at - b.left) / b.width) * (line.length - 1)))))
  }
  const reset = () => {
    clearTimeout(timer.current)
    pressed.current = false
    pick(-1)
  }
  const i = idx >= line.length ? -1 : idx
  const at = times?.[i]
  return (
    <div
      className={mini ? 'mini chart' : 'chart'}
      role="slider"
      aria-label="Цена в TON"
      aria-valuemin={1}
      aria-valuemax={line.length}
      aria-valuenow={i < 0 ? line.length : i + 1}
      aria-valuetext={fmt(line.at(i)!, 5) + ' TON' + (at ? ' · ' + stamp(at) : '')}
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          pick(Math.min(line.length - 1, Math.max(0, (i < 0 ? line.length - 1 : i) + (e.key === 'ArrowRight' ? 1 : -1))))
        }
      }}
      onBlur={reset}
      onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        const el = e.currentTarget
        el.setPointerCapture(e.pointerId)
        clearTimeout(timer.current)
        x.current = e.clientX
        timer.current = window.setTimeout(() => {
          pressed.current = true
          select(el, x.current)
          hpt('select')
        }, 160)
      }}
      onPointerMove={e => {
        if (!e.isPrimary) return
        x.current = e.clientX
        if (pressed.current || (e.pointerType === 'mouse' && !e.buttons)) select(e.currentTarget, e.clientX)
      }}
      onPointerLeave={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) reset()
      }}
      onPointerUp={reset}
      onPointerCancel={reset}
      onLostPointerCapture={reset}
    >
      <svg viewBox="0 0 320 100" preserveAspectRatio="none" aria-hidden>
        {!mini && (
          <>
            <defs>
              <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#e5322d" stopOpacity=".16" />
                <stop offset="1" stopColor="#e5322d" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[10, 50, 90].map(y => (
              <path key={y} d={'M0 ' + y + 'H320'} stroke="#ffffff15" strokeDasharray="3 5" />
            ))}
            {!pts.some((_, j) => gap(j)) && <path d={path + ' L320 100 H0 Z'} fill="url(#fill)" />}
          </>
        )}
        <motion.path
          initial={reduce || mini ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.42, ease: 'easeOut' }}
          d={path}
          fill="none"
          stroke={color}
          strokeWidth={mini ? 5 : 2.25}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {line.length < 25 && pts.map(([a, b], j) => <circle key={j} cx={a} cy={b} r={mini ? 3 : 2.4} fill={color} />)}
        {i >= 0 && <line x1={pts[i][0]} x2={pts[i][0]} y1="0" y2="100" stroke="#ffffff99" strokeDasharray="4 3" />}
      </svg>
      {i >= 0 && (
        <>
          <i className="cursor-dot" style={{ left: pts[i][0] / 3.2 + '%', top: pts[i][1] + '%' }} />
          <output className="tip" style={mini ? undefined : { left: 'clamp(72px,' + pts[i][0] / 3.2 + '%,100% - 72px)' }}>
            <b>{fmt(line[i], 5)} TON</b>
            {!!at && <small>{stamp(at)}</small>}
          </output>
        </>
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
