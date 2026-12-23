import { Fav, toggle } from './fav'
import { stamp } from './quotes'
import { memo, useMemo, useState, useRef, useEffect, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Broadcast,
  BookOpen,
  Heart,
  MagnifyingGlass,
  SlidersHorizontal,
  SquaresFour,
  List,
  ChartLineUp,
  ArrowUp,
  ArrowDown,
  Check,
  Stack,
  Clock,
  X
} from './icons'
import { Catalog, GiftArt, background } from './cat'
import { type It } from '@/idx'
import { useMS, nav, open, set, hpt, fmt, val, row, diff, name, tr, type Props, type St } from './data'
import { BSheet, Ton, Money, Chart, Empty } from './ui'
export const fresh = (it: It) => Date.now() - Date.parse(it.ls?.at ?? it.at) < 600000
export const NCard = memo(({ it, p, list = false, action }: { it: It; p: Props; list?: boolean; action?: ReactNode }) => {
  useMS(s => s.lng)
  const { s } = p,
    l = it.ls,
    market = row(p.st, it.cId)?.market.at(-1),
    pct = diff(it, p),
    tm = useRef(0),
    prev = useRef(l?.pr)
  const [flash, color] = useState('')
  useEffect(() => {
    const old = prev.current
    prev.current = l?.pr
    if (l?.pr && old && l.pr !== old) {
      color(BigInt(l.pr) > BigInt(old) ? 'up' : 'down')
      const timer = setTimeout(() => color(''), 600)
      return () => clearTimeout(timer)
    }
  }, [l?.pr])
  const detail = () => open('detail', it.id)
  const tap = useRef(0)
  useEffect(
    () => () => {
      clearTimeout(tap.current)
      clearTimeout(tm.current)
    },
    []
  )
  const click = (e: React.MouseEvent) => {
    if (!e.detail || list) return detail()
    if (tap.current) {
      clearTimeout(tap.current)
      tap.current = 0
      if (!s.fav.includes(it.id)) void toggle(it.id, false)
      hpt('light')
      if (!useMS.getState().still)
        e.currentTarget
          .closest('article')
          ?.querySelector('.heart')
          ?.animate([{ scale: 1 }, { scale: 1.45 }, { scale: 1 }], { duration: 300 })
      return
    }
    tap.current = window.setTimeout(() => {
      tap.current = 0
      if (!useMS.getState().sheet) detail()
    }, 215)
  }
  return (
    <article
      className={'card ' + (list ? 'compact' : '')}
      onPointerDown={e => {
        if ((e.target as Element).closest('.fav')) return
        tm.current = window.setTimeout(() => {
          hpt()
          open('peek', it.id)
        }, 520)
      }}
      onPointerMove={e => {
        if (Math.abs(e.movementX) + Math.abs(e.movementY) > 4) clearTimeout(tm.current)
      }}
      onPointerCancel={() => clearTimeout(tm.current)}
      onPointerUp={() => clearTimeout(tm.current)}
      onPointerLeave={e => {
        clearTimeout(tm.current)
        for (const k of ['--tilt-x', '--tilt-y', '--shine']) e.currentTarget.style.removeProperty(k)
      }}
    >
      <button className="art" onClick={click}>
        <GiftArt it={it}>
          <motion.img
            loading="lazy"
            decoding="async"
            layoutId={'gift' + it.id}
            src={it.img}
            alt={name(it.cId)}
            draggable={false}
          />
        </GiftArt>
        {!list && l && (
          <span className="arttags">
            {fresh(it) ? (
              <span className="tag new">
                <Clock size={12} /> {tr('Новое', 'New')}
              </span>
            ) : (
              pct !== 0 && (
                <span className={'tag ' + (pct < 0 ? 'up' : 'down')}>
                  {pct > 0 ? '+' : ''}
                  {pct}%
                </span>
              )
            )}
          </span>
        )}
      </button>
      {!list && <Fav id={it.id} initial={s.fav.includes(it.id)} card />}
      <button className="meta" onClick={detail}>
        <strong>
          {name(it.cId)} <small>#{it.id.split('-')[1]}</small>
        </strong>
        <small>
          {it.attr[0]?.[0]} · {it.attr[0]?.[1]}
        </small>
        {!action && (
          <small className="reference" title={market ? stamp(market.at) : undefined}>
            {market ? (p.offline ? 'Архив' : 'Флор рынка') + ' · ' + fmt(market.v, 4) + ' TON' : 'Нет котировки'}
          </small>
        )}
      </button>
      {action ??
        (l && (
          <div className="price">
            <span className={flash}>
              <Money amt={l.pr} cur={l.cur} />
            </span>
            <button
              className="buy"
              disabled={l.status === 'RESERVED' && l.buyer !== s.u.id}
              onClick={() => open(l.ownerId === s.u.id ? 'detail' : 'buy', it.id)}
            >
              {l.ownerId === s.u.id
                ? 'Мой лот'
                : l.status === 'RESERVED' && l.buyer !== s.u.id
                  ? 'Бронь'
                  : tr('Купить', 'Buy')}
            </button>
          </div>
        ))}
    </article>
  )
})
const defaults = { fields: [[], [], [], []] as string[][], min: '', max: '', cur: '', low: false, new: false }
const Filter = ({ ls, p, f, apply }: { ls: It[]; p: Props; f: typeof defaults; apply: (v: typeof defaults) => void }) => {
  const [v, edit] = useState(f),
    [search, find] = useState(''),
    [idx, pick] = useState(0)
  const lim = Math.ceil(Math.max(1, ...ls.map(it => val(it, p.s))))
  const fields = v.fields,
    vals = new Map(ls.map(it => (idx ? (it.attr[idx - 1] ?? ['', '']) : ([it.cId, ''] as [string, string]))))
  const change = (d: Partial<typeof v>) => edit({ ...v, ...d })
  return (
    <BSheet title="Фильтры">
      <input placeholder="Поиск атрибутов" value={search} onChange={e => find(e.target.value)} />
      <div className="row scroll">
        {['Коллекция', 'Модель', 'Фон', 'Символ'].map((s, i) => (
          <button
            className={'chip ' + (idx === i ? 'active' : '')}
            key={i}
            onClick={() => {
              pick(i)
              find('')
            }}
          >
            {s} {fields[i].length || ''}
          </button>
        ))}
      </div>
      <div className="options">
        {[...vals]
          .filter(([a]) => a && name(a).toLowerCase().includes(search.toLowerCase()))
          .map(([a, b]) => (
            <button
              key={a}
              className={'chip ' + (fields[idx].includes(a) ? 'active' : '')}
              onClick={() =>
                change({
                  fields: fields.map((arr, i) =>
                    i !== idx ? arr : arr.includes(a) ? arr.filter(s => s !== a) : [...arr, a]
                  )
                })
              }
            >
              {idx === 2 && <span className="dot" style={background(a)} />}
              {name(a)} {b}
            </button>
          ))}
      </div>
      <h3>Цена в TON</h3>
      <div className="row">
        {(['min', 'max'] as const).map(k => (
          <input
            key={k}
            inputMode="decimal"
            value={v[k]}
            placeholder={k === 'min' ? 'От' : 'До'}
            onChange={e => change({ [k]: e.target.value.replace(',', '.') })}
          />
        ))}
      </div>
      <div className="range">
        {(['min', 'max'] as const).map(k => (
          <input
            key={k}
            aria-label={k}
            type="range"
            max={lim}
            step=".1"
            value={Number(v[k] || (k === 'min' ? 0 : lim))}
            onChange={e => change({ [k]: e.target.value })}
          />
        ))}
      </div>
      <div className="row">
        {['', 'TON', 'XTR'].map((cur, i) => (
          <button className={'chip ' + (v.cur === cur ? 'active' : '')} key={cur} onClick={() => change({ cur })}>
            {['Все валюты', 'TON', 'Stars'][i]}
          </button>
        ))}
      </div>
      {(['low', 'new'] as const).map(k => (
        <button className="line" key={k} onClick={() => change({ [k]: !v[k] })}>
          {k === 'low' ? 'Только ниже флора' : 'Только новые'}
          <span className={'check ' + (v[k] ? 'checked' : '')}>{v[k] && <Check size={16} />}</span>
        </button>
      ))}
      <div className="sticky row">
        <button onClick={() => edit(defaults)}>Сбросить</button>
        <button
          className="btn"
          onClick={() => {
            apply(v)
            open()
          }}
        >
          Показать {filter(ls, v, p).length} результатов
        </button>
      </div>
    </BSheet>
  )
}
const filter = (ls: It[], f: typeof defaults, p: Props) =>
  ls.filter(
    it =>
      f.fields.every((arr, i) => !arr.length || arr.includes(i ? it.attr[i - 1]?.[0] : it.cId)) &&
      (!f.cur || f.cur === it.ls?.cur) &&
      (!f.new || fresh(it)) &&
      (!f.low || diff(it, p) < 0) &&
      val(it, p.s) >= Number(f.min) &&
      (!f.max || val(it, p.s) <= Number(f.max))
  )
const Analytics = ({ p }: { p: Props }) => {
  const [k, sort] = useState<keyof St[number] | 'marketPrice'>('marketPrice'),
    [asc, flip] = useState(false),
    [usd, toggle] = useState(false),
    [dir, pick] = useState(0)
  const rows = p.st
    .map(it => ({ ...it, marketPrice: it.market.at(-1)?.v ?? 0 }))
    .filter(it => !dir || it.pct * dir > 0)
    .sort(
      (a, b) =>
        (asc ? 1 : -1) *
        (typeof a[k] === 'number'
          ? Number(a[k]) - Number(b[k])
          : String(a[k]).localeCompare(String(b[k]), 'en', { numeric: true }))
    )
  const price = (n: number) => (usd ? '$' + fmt(n * p.s.usd) : fmt(n))
  return (
    <>
      <div className="row scroll">
        {['Все', 'Рост', 'Падение'].map((a, i) => (
          <button key={a} className={'chip ' + (dir === [0, 1, -1][i] ? 'active' : '')} onClick={() => pick([0, 1, -1][i])}>
            {a}
          </button>
        ))}
        <button className="chip ml-auto" onClick={() => toggle(!usd)}>
          {usd ? 'USD' : 'TON'}
        </button>
      </div>
      <small className="source-note">Рынок · внешний флор{p.offline ? ' · архив' : ''}. DM · данные площадки.</small>
      <div className="table">
        <table>
          <thead>
            <tr>
              {(['cId', 'marketPrice', 'fl', 'pct', 'vol', 'n', 'line'] as const).map((a, i) => (
                <th key={a}>
                  <button
                    onClick={() => {
                      sort(a)
                      flip(k === a ? !asc : false)
                    }}
                  >
                    {['Коллекция', 'Рынок', 'Флор DM', '24ч DM', 'Объём DM', 'Лоты', 'График, TON'][i]}{' '}
                    {k === a ? (asc ? '↑' : '↓') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(it => (
              <tr key={it.cId}>
                <td>
                  <span className="row">
                    <img className="avatar" src={it.img} />
                    {name(it.cId)}
                  </span>
                </td>
                <td>{it.marketPrice ? price(it.marketPrice) : '—'}</td>
                <td>{price(it.fl)}</td>
                <td className={it.pct >= 0 ? 'up' : 'down'}>{fmt(it.pct)}%</td>
                <td>{price(it.vol)}</td>
                <td>{it.n}</td>
                <td>
                  {it.market.length ? (
                    <Chart mini market line={it.market.map(v => v.v)} times={it.market.map(v => v.at)} />
                  ) : (
                    <Chart mini line={it.line} times={it.times} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
const useGrid = (list = false) => {
  const ref = useRef<HTMLDivElement>(null),
    [top, offset] = useState(0),
    [w, width] = useState(innerWidth - 32)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(entries => {
      const v = entries.find(v => v.target === ref.current)
      if (v?.contentRect.width) width(v.contentRect.width)
      if (ref.current) offset(ref.current.offsetTop)
    })
    ro.observe(ref.current)
    if (ref.current.parentElement) ro.observe(ref.current.parentElement)
    return () => ro.disconnect()
  }, [])
  const n = list ? 1 : w >= 1080 ? 5 : w >= 830 ? 4 : w >= 570 ? 3 : 2
  return { ref, w, n, top, gridTemplateColumns: 'repeat(' + n + ',minmax(0,1fr))' }
}
export const Cards = ({ children }: { children: ReactNode }) => {
  const { ref, gridTemplateColumns } = useGrid()
  return (
    <div ref={ref} className="owned" style={{ gridTemplateColumns }}>
      {children}
    </div>
  )
}
const Grid = memo(({ p, el, sorted, list }: { p: Props; el: HTMLElement | null; sorted: It[]; list: boolean }) => {
  const { ref, w, n, top, gridTemplateColumns } = useGrid(list)
  const size = list ? 98 : (w - (n - 1) * 10) / n + (w < 570 ? 133 : 150)
  const virtual = useVirtualizer({
    count: Math.ceil(sorted.length / n),
    getScrollElement: () => el,
    estimateSize: () => size,
    overscan: list ? 2 : 1,
    scrollMargin: top,
    useFlushSync: false
  })
  useEffect(() => {
    virtual.measure()
  }, [size, virtual])
  return (
    <div ref={ref} style={{ height: virtual.getTotalSize(), position: 'relative' }}>
      {virtual.getVirtualItems().map(v => (
        <div
          key={v.key.toString()}
          className="gridrow"
          style={{
            transform: 'translateY(' + (v.start - virtual.options.scrollMargin) + 'px)',
            gridTemplateColumns
          }}
        >
          {sorted.slice(v.index * n, v.index * n + n).map(it => (
            <NCard key={it.id} it={it} p={p} list={list} />
          ))}
        </div>
      ))}
    </div>
  )
})
export const Mkt = memo(({ p, el }: { p: Props; el: HTMLElement | null }) => {
  useMS(s => s.lng)
  const sheet = useMS(s => s.sheet),
    col = useMS(s => s.col),
    { s, st } = p,
    [search, find] = useState(''),
    [fav, like] = useState(false),
    [list, view] = useState(false),
    [an, analytics] = useState(false),
    [sort, order] = useState(2),
    [f, apply] = useState(defaults)
  const query = search.trim().toLowerCase()
  const liked = useMemo(() => (fav ? new Set(s.fav) : null), [fav, s.fav])
  const ls = useMemo(
    () =>
      s.items.filter(
        it =>
          it.ls &&
          ['LISTED', 'RESERVED'].includes(it.ls.status) &&
          (!liked || liked.has(it.id)) &&
          (!col || it.cId === col) &&
          (!query ||
            [it.id, name(it.cId), '#' + it.id.split('-')[1], it.attr.flat()].join(' ').toLowerCase().includes(query))
      ),
    [s.items, liked, col, query]
  )
  const sorted = useMemo(
    () =>
      filter(ls, f, p).sort((a, b) => {
        if (sort === 2) return Date.parse(b.ls!.at) - Date.parse(a.ls!.at)
        if (sort === 3) return parseFloat(a.attr[0]?.[1]) - parseFloat(b.attr[0]?.[1])
        if (sort === 4) return diff(a, p) - diff(b, p)
        return (val(a, s) - val(b, s)) * (sort ? -1 : 1)
      }),
    [ls, f, st, sort, s.rate]
  )
  const available = useMemo(() => s.items.some(it => it.ls && ['LISTED', 'RESERVED'].includes(it.ls.status)), [s.items])
  const clear = () => {
    apply(defaults)
    set({ col: '' })
    like(false)
    find('')
  }
  return (
    <>
      <div className="heading row">
        <h1>{an ? tr('Аналитика', 'Analytics') : tr('Маркет', 'Market')}</h1>
        <div className="row market-links">
          {!an && (
            <button className="chip" onClick={() => open('catalog')}>
              <BookOpen size={17} />
              {tr('Каталог', 'Catalog')}
            </button>
          )}
          <button className="chip" onClick={() => analytics(!an)}>
            {an ? <SquaresFour size={17} /> : <ChartLineUp size={18} />}
            {an ? tr('Маркет', 'Market') : tr('Аналитика', 'Analytics')}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {sheet === 'catalog' && (
          <Catalog
            p={p}
            show={id => {
              clear()
              set({ col: id })
              open()
              el?.scrollTo(0, 0)
            }}
          />
        )}
      </AnimatePresence>
      {an ? (
        <Analytics p={p} />
      ) : (
        <>
          <div className="row tools">
            <label className="search">
              <MagnifyingGlass size={20} />
              <input
                placeholder={tr('Название, модель или номер', 'Name, model or number')}
                value={search}
                onChange={e => find(e.target.value)}
              />
              {search && (
                <button onClick={() => find('')}>
                  <X size={18} />
                </button>
              )}
            </label>
            <button
              aria-label="Фильтры"
              className={'sq ' + (JSON.stringify(f) !== JSON.stringify(defaults) ? 'active' : '')}
              onClick={() => open('filters')}
            >
              <SlidersHorizontal />
            </button>
            <button aria-label="Только избранное" className={'sq ' + (fav ? 'active' : '')} onClick={() => like(!fav)}>
              <Heart weight={fav ? 'fill' : 'regular'} />
            </button>
          </div>
          <div className="row scroll cols">
            <button className={'chip ' + (!col ? 'active' : '')} onClick={() => set({ col: '' })}>
              <Stack size={17} />
              {tr('Все', 'All')}
            </button>
            <button className="chip radar-chip" onClick={() => open('radar')}>
              <Broadcast size={17} />
              {tr('Радар цен', 'Price radar')}
            </button>
            {st
              .filter(v => v.n)
              .map(v => (
                <button
                  key={v.cId}
                  className={'chip ' + (col === v.cId ? 'active' : '')}
                  onClick={() => set({ col: col === v.cId ? '' : v.cId })}
                >
                  <img loading="lazy" src={v.img} />
                  {name(v.cId)}
                  <span className="row">
                    <Ton size={13} />
                    {fmt(v.fl)}
                  </span>
                </button>
              ))}
          </div>
          <div className="row between sorts">
            <div className="row scroll seg">
              {tr('Цена,Цена,Новые,Редкость,Скидка к флору', 'Price,Price,Newest,Rarity,Discount')
                .split(',')
                .map((a, i) => (
                  <button key={i} className={sort === i ? 'chosen' : ''} onClick={() => order(i)}>
                    {a}
                    {i === 0 ? <ArrowUp size={14} /> : i === 1 ? <ArrowDown size={14} /> : null}
                  </button>
                ))}
            </div>
            <div className="row modes">
              {[SquaresFour, List].map((C, i) => (
                <button
                  aria-label={i ? 'Список' : 'Сетка'}
                  key={i}
                  className={list === !!i ? 'chosen' : ''}
                  onClick={() => view(!!i)}
                >
                  <C size={18} />
                </button>
              ))}
            </div>
          </div>
          {!sorted.length &&
            (available || query || fav || col || f !== defaults ? (
              <Empty
                duck="search"
                title={tr('Ничего не найдено', 'Nothing found')}
                hint={tr('Попробуйте другой запрос или сбросьте фильтры.', 'Try a different search or reset the filters.')}
                action={tr('Сбросить фильтры', 'Reset filters')}
                cb={clear}
              />
            ) : (
              <Empty
                duck="market"
                title={tr('Пока нет лотов', 'No listings yet')}
                hint={tr('Выставьте подарок из инвентаря первым.', 'Be the first to list a gift.')}
                action={tr('В инвентарь', 'Inventory')}
                cb={() => nav(1)}
              />
            ))}
          <Grid p={p} el={el} sorted={sorted} list={list} />
          <AnimatePresence>{sheet === 'filters' && <Filter f={f} apply={apply} p={p} ls={ls} />}</AnimatePresence>
        </>
      )}
    </>
  )
})
