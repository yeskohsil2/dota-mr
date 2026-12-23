import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { It } from '@/idx'
import { BSheet, Money } from './ui'
import { useMS, tr, name, open, fmt, val, type Props } from './data'
import { similar } from './find'
export const Related = ({ it, p }: { it: It; p: Props }) => {
  const { s } = p,
    still = useMS(v => v.still)
  const list = useMemo(() => similar(it, s), [it, s.items, s.u.id, s.rate])
  const [low, filter] = useState(false),
    [selected, pick] = useState('')
  const cost = val(it, s),
    strip = useRef<HTMLDivElement>(null)
  const rows = (low ? list.filter(r => r.cost < cost) : list).slice(0, 16)
  const idx = Math.max(
      0,
      rows.findIndex(r => r.it.id === selected)
    ),
    match = rows[idx]
  const delta = match ? match.cost - cost : 0
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const settle = () => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const el = strip.current
      if (!el) return
      const a = Array.from(el.children) as HTMLElement[]
      const center = el.getBoundingClientRect().left + el.clientWidth / 2
      const dist = (v: HTMLElement) => Math.abs(v.getBoundingClientRect().left + v.offsetWidth / 2 - center)
      const near = a.reduce((v, next) => (dist(next) < dist(v) ? next : v), a[0])
      if (near?.dataset.id) pick(near.dataset.id)
    }, 100)
  }
  const move = (i: number) => {
    const target = strip.current?.children[i] as HTMLElement | undefined
    if (!target) return
    pick(rows[i].it.id)
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest', inline: 'center', behavior: still ? 'instant' : 'smooth' })
  }
  return (
    <BSheet title={tr('Похожие подарки', 'Similar gifts')}>
      <button className="match-source" onClick={() => open('detail', it.id)}>
        <img src={it.img} alt="" />
        <span>
          <small>{tr('К исходному NFT', 'Back to gift')}</small>
          <strong>
            {name(it.cId)} #{it.id.split('-')[1]}
          </strong>
        </span>
        {it.ls && <Money cur={it.ls.cur} amt={it.ls.pr} />}
      </button>
      <div className="row between">
        <small>{tr('По коллекции, фону и символу', 'By collection, backdrop and symbol')}</small>
        {cost > 0 && (
          <button
            className={'chip ' + (low ? 'active' : '')}
            aria-pressed={low}
            onClick={() => {
              filter(!low)
              pick('')
              strip.current?.scrollTo(0, 0)
            }}
          >
            {tr('Дешевле', 'Cheaper')}
          </button>
        )}
      </div>
      {match ? (
        <>
          <div
            className="match-strip scroll"
            onScroll={settle}
            ref={strip}
            role="group"
            aria-label={tr('Выберите подарок', 'Choose a gift')}
            onKeyDown={e => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
              e.preventDefault()
              move(
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? rows.length - 1
                    : Math.max(0, Math.min(rows.length - 1, idx + (e.key === 'ArrowLeft' ? -1 : 1)))
              )
            }}
          >
            {rows.map(({ it: v }, i) => (
              <button data-id={v.id} key={v.id} aria-pressed={idx === i} onClick={() => move(i)}>
                <img src={v.img} alt={name(v.cId)} loading="lazy" />
                <small>#{v.id.split('-')[1]}</small>
              </button>
            ))}
          </div>
          <motion.div
            className="match-info"
            key={match.it.id}
            initial={still ? false : { opacity: 0.6, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.17 }}
            aria-live="polite"
          >
            <div className="row between">
              <h3>
                {name(match.it.cId)} #{match.it.id.split('-')[1]}
              </h3>
              <Money cur={match.it.ls!.cur} amt={match.it.ls!.pr} />
            </div>
            {cost > 0 && (
              <small className={delta < 0 ? 'up' : ''}>
                {delta === 0
                  ? tr('Та же цена', 'Same price')
                  : fmt(Math.abs(delta), 9) + ' TON ' + (delta < 0 ? tr('дешевле', 'less') : tr('дороже', 'more'))}
              </small>
            )}
            {[tr('Модель', 'Model'), tr('Фон', 'Backdrop'), tr('Символ', 'Symbol')].map((label, i) => (
              <div className="line" key={i}>
                <small>{label}</small>
                <span>{match.it.attr[i]?.[0] || '—'}</span>
                {match.traits[i] && <small className="up">{tr('Совпадает', 'Match')}</small>}
              </div>
            ))}
          </motion.div>
          <button className="btn" onClick={() => open('detail', match.it.id)}>
            {tr('Открыть подарок', 'Open gift')}
          </button>
        </>
      ) : (
        <div className="quiet">
          <h3>{low ? tr('Нет дешевле', 'No cheaper listings') : tr('Пока нет совпадений', 'No matches yet')}</h3>
          <button className="chip" onClick={() => (low ? filter(false) : open('sniper', it.id))}>
            {low ? tr('Показать все', 'Show all') : tr('Настроить снайпер', 'Create alert')}
          </button>
        </div>
      )}
    </BSheet>
  )
}
