import docs from './ready.json'
import { useReducedMotion, useInView } from 'framer-motion'
import { useMS } from './data'
import { useState, useRef, useEffect, cloneElement, type ReactElement, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Check, Search } from 'lucide-react'
import { BSheet } from './ui'
import { tr, type Props } from './data'
import type { It } from '@/idx'
import palette from './palette.json'
type Trait = [string, number, string?]
type Gift = { id: string; name: string; models: Trait[]; bg: Trait[]; symbols: Trait[] }
const colors: Record<string, string[]> = palette.bg
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9а-яё]/g, '')
const pos = (i: number, n: number) => (n === 1 ? '0%' : (100 * i) / (n - 1) + '%')
const sprite = (file: string, i: number, n: number, w: number) => ({
  backgroundImage: 'url(/gifts/' + file + '.webp)',
  backgroundSize: w * 100 + '% auto',
  backgroundPosition: pos(i % w, w) + ' ' + pos(Math.floor(i / w), Math.ceil(n / w))
})
const symbol = (i: number) => sprite('patterns', i, palette.symbols.length, 27)
export const background = (v: string) => {
  const c = colors[v]
  return c ? { background: 'radial-gradient(circle,' + c[0] + ',' + c[1] + ' 72%)', color: c[3] } : undefined
}
export const Pattern = ({ bg, sym, children }: { bg: string; sym: string; children: ReactNode }) => {
  const i = palette.symbols.indexOf(sym)
  const mask = sprite('masks', i, palette.symbols.length, 27)
  return (
    <span className="pattern" style={background(bg)}>
      {i >= 0 &&
        Array.from({ length: 25 }, (_, j) => (
          <i
            key={j}
            style={{
              backgroundColor: colors[bg]?.[2] ?? '#222',
              maskImage: mask.backgroundImage,
              maskSize: mask.backgroundSize,
              maskPosition: mask.backgroundPosition
            }}
          />
        ))}
      {children}
    </span>
  )
}
const ready: Record<string, string> = docs
const local = new Set(Object.values(ready))
const url = (id?: string) => (id ? (local.has(id) ? '/motion/' : '/anim/') + id + '.webp' : '')
const save = (navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
const useAnim = (src: string) => {
  const reduce = useReducedMotion(),
    enabled = useMS(s => s.anim)
  const [img, set] = useState('')
  useEffect(() => {
    if (!enabled || !src || reduce || save) return
    const im = new Image()
    const tm = window.setTimeout(
      () => {
        im.onload = () => set(src)
        im.src = src
      },
      src.startsWith('/motion/') ? 0 : 180
    )
    return () => {
      clearTimeout(tm)
      im.onload = null
    }
  }, [src, reduce, enabled])
  return enabled && !reduce && img === src ? img : ''
}
const Tile = ({ id, style }: { id?: string; style: ReturnType<typeof sprite> }) => {
  const ref = useRef<HTMLSpanElement>(null)
  const visible = useInView(ref)
  const anim = useAnim(visible ? url(id) : '')
  return (
    <span className="swatch" style={anim ? undefined : style} ref={ref}>
      {anim && <img width="84" height="84" src={anim} alt="" />}
    </span>
  )
}
export const GiftArt = ({
  it,
  children,
  hero = false
}: {
  it: It
  children: ReactElement<{ src: string }>
  hero?: boolean
}) => {
  const ref = useRef<HTMLSpanElement>(null)
  const visible = useInView(ref)
  const active = useMS(s => s.anim && (hero || !s.sheet))
  const model = it.attr[0]?.[0],
    bg = it.attr[1]?.[0]
  const docId = ready[it.cId + ':' + model]
  const play = visible && active && !!colors[bg] && !save
  const { data } = useQuery({ ...catalog, enabled: play && !docId && !!model })
  const src = url(docId ?? data?.find(g => norm(g.id) === norm(it.cId))?.models.find(m => m[0] === model)?.[2])
  const anim = useAnim(play ? src : '')
  const pattern = colors[bg] && (anim || it.img.startsWith('data:') || it.img.startsWith('/gifts/cards/'))
  return (
    <span ref={ref} className={hero ? 'back hero' : 'back'} data-motion={docId && !save ? src : undefined}>
      {pattern ? (
        <Pattern bg={bg} sym={it.attr[2]?.[0]}>
          {anim ? cloneElement(children, { src: anim }) : children}
        </Pattern>
      ) : (
        children
      )}
    </span>
  )
}
const load = async (): Promise<Gift[]> => {
  const r = await fetch('/gifts/index.json')
  if (!r.ok) throw Error('Каталог недоступен')
  return r.json()
}
export const catalog = { queryKey: ['gift-catalog'], queryFn: load, staleTime: Infinity }
const tabs = ['models', 'bg', 'symbols'] as const
const labels = ['Модели', 'Фоны', 'Символы']
const Builder = ({
  g,
  back,
  show,
  p,
  query
}: {
  g: Gift
  query: string
  back: () => void
  show: (id: string) => void
  p: Props
}) => {
  const [idx, pick] = useState(0),
    [q, find] = useState(''),
    [sel, set] = useState([
      norm(g.name).includes(norm(query))
        ? 0
        : Math.max(
            0,
            g.models.findIndex(m => norm(m[0]).includes(norm(query)))
          ),
      0,
      0
    ])
  const options = g[tabs[idx]],
    model = g.models[sel[0]],
    bg = g.bg[sel[1]][0],
    sym = g.symbols[sel[2]][0]
  const anim = useAnim(url(model[2]))
  const lots = p.s.items.filter(it => norm(it.cId) === norm(g.id) && it.ls?.status === 'LISTED')
  return (
    <>
      <div className="row between">
        <button className="chip" onClick={back}>
          <ArrowLeft size={16} />
          Все коллекции
        </button>
        <button className="chip" disabled={!lots.length} onClick={() => show(lots[0].cId)}>
          Лоты · {lots.length}
        </button>
      </div>
      <div className="sample">
        <Pattern bg={bg} sym={sym}>
          {anim ? (
            <img className="model" src={anim} alt={model[0]} />
          ) : (
            <span className="model" style={sprite(g.id, sel[0], g.models.length, 10)} />
          )}
          <span className="legend">
            <b>{model[0]}</b>
            <span>
              {bg} · {sym}
            </span>
          </span>
        </Pattern>
      </div>
      <div className="row seg scroll choices">
        {tabs.map((k, i) => (
          <button
            key={k}
            className={idx === i ? 'chosen' : ''}
            onClick={() => {
              pick(i)
              find('')
            }}
          >
            {labels[i]} {g[k].length}
          </button>
        ))}
      </div>
      <input type="search" placeholder={'Поиск · ' + labels[idx]} value={q} onChange={e => find(e.target.value)} />
      <div className="tiles" key={idx + q}>
        {options.map(
          ([v, r], i) =>
            norm(v).includes(norm(q)) && (
              <button
                className="tile"
                key={i}
                aria-pressed={sel[idx] === i}
                onClick={() => set(sel.map((n, j) => (j === idx ? i : n)))}
              >
                {idx === 0 ? (
                  <Tile id={g.models[i][2]} style={sprite(g.id, i, g.models.length, 10)} />
                ) : (
                  <span
                    className={'swatch t' + idx}
                    style={idx === 1 ? background(v) : symbol(palette.symbols.indexOf(v))}
                  />
                )}
                <span>{v}</span>
                <small>{r / 10}%</small>
                {sel[idx] === i && <Check size={15} />}
              </button>
            )
        )}
        {!options.some(([v]) => norm(v).includes(norm(q))) && <p>Нет совпадений</p>}
      </div>
    </>
  )
}
export const Catalog = ({ p, show }: { p: Props; show: (id: string) => void }) => {
  const { data, error, refetch } = useQuery(catalog)
  const [q, find] = useState(''),
    [g, pick] = useState<Gift>()
  const rows = data
    ?.map((v, i) => ({ v, i }))
    .filter(({ v }) => [v.name, ...v.models.map(m => m[0])].some(a => norm(a).includes(norm(q))))
  return (
    <BSheet title={g?.name ?? tr('Каталог подарков', 'Gift catalog')} full>
      {!data ? (
        error ? (
          <button onClick={() => refetch()}>Повторить загрузку</button>
        ) : (
          <div className="skeleton" />
        )
      ) : g ? (
        <Builder query={q} g={g} p={p} back={() => pick(undefined)} show={show} />
      ) : (
        <>
          <label className="search catsearch">
            <Search size={18} />
            <input type="search" placeholder="Коллекция или модель" value={q} onChange={e => find(e.target.value)} />
          </label>
          <small>
            {rows?.length} из {data.length} коллекций · {Object.keys(colors).length} фонов ·{' '}
            <a href="https://changes.tg" target="_blank" rel="noreferrer">
              Changes
            </a>
          </small>
          <div className="tiles" key={q}>
            {rows?.map(({ v, i }) => (
              <button key={v.id} className="tile" onClick={() => pick(v)}>
                <Tile id={v.models[0][2]} style={sprite('covers', i, data.length, 12)} />
                <span>{v.name}</span>
                <small>{v.models.length} мод.</small>
              </button>
            ))}
            {!rows?.length && <p>Ничего не найдено</p>}
          </div>
        </>
      )}
    </BSheet>
  )
}
