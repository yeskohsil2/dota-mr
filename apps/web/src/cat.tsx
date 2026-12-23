import { Live, useView } from './live'
import docs from './ready.json'
import { useReducedMotion } from 'framer-motion'
import { useMS, q as queries } from './data'
import { useEffect, useState, useRef, type ReactElement, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Check, MagnifyingGlass } from './icons'
import { BSheet } from './ui'
import { tr, type Props } from './data'
import type { It } from '@/idx'
import palette from './palette.json'
type Trait = [string, number, string?]
type Gift = { id: string; name: string; models: Trait[]; bg: Trait[]; symbols: Trait[] }
const colors: Record<string, string[]> = palette.bg
export const tint = (v: string) => colors[v]?.[0]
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
const masks = new Map<number, string>()
let atlas: Promise<HTMLImageElement> | undefined
const mask = async (i: number) => {
  if (!atlas) {
    const img = new Image()
    img.src = '/gifts/masks.webp'
    atlas = img
      .decode()
      .then(() => img)
      .catch(e => {
        atlas = undefined
        throw e
      })
  }
  const img = await atlas
  const prev = masks.get(i)
  if (prev) return prev
  const c = document.createElement('canvas')
  c.width = c.height = 192
  const ctx = c.getContext('2d')!
  for (let j = 0; j < 4; j++) {
    const big = j === 0 || j === 3
    const w = big ? 38 : 23
    ctx.save()
    ctx.translate((j % 2) * 96 + 48, Math.floor(j / 2) * 96 + 48)
    ctx.rotate(big ? -0.314 : 0.349)
    ctx.globalAlpha = big ? 0.28 : 0.2
    ctx.drawImage(img, (i % 27) * 128, Math.floor(i / 27) * 128, 128, 128, -w / 2, -w / 2, w, w)
    ctx.restore()
  }
  const src = 'url(' + c.toDataURL() + ')'
  if (masks.size >= 128) masks.delete(masks.keys().next().value!)
  masks.set(i, src)
  return src
}
const Motif = ({ i, color }: { i: number; color: string }) => {
  const [src, set] = useState(() => masks.get(i))
  useEffect(() => {
    if (src) return
    let active = true
    mask(i)
      .then(v => active && set(v))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [i, src])
  return src ? <i style={{ backgroundColor: color, maskImage: src }} /> : null
}
export const Pattern = ({ bg, sym, children }: { bg: string; sym: string; children: ReactNode }) => {
  const i = palette.symbols.indexOf(sym)
  return (
    <span className="pattern" style={background(bg)}>
      {i >= 0 && <Motif key={i} i={i} color={colors[bg]?.[2] ?? '#222'} />}
      {children}
    </span>
  )
}
const ready: Record<string, string> = docs
const indexes = new WeakMap<Gift[], Map<string, string>>()
const lookup = (data: Gift[], key: string) => {
  let index = indexes.get(data)
  if (!index) {
    index = new Map()
    for (const gift of data) {
      const prefix = norm(gift.id) + ':'
      for (const [model, , id] of gift.models) if (id) index.set(prefix + model, id)
    }
    indexes.set(data, index)
  }
  return index.get(key)
}
const useModel = (key: string, play: boolean) => {
  const [hit, set] = useState<{ key: string; id?: string }>()
  useEffect(() => {
    if (!play || hit?.key === key) return
    let active = true
    queries
      .fetchQuery(catalog)
      .then(data => {
        if (active) set({ key, id: lookup(data, key) })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [play, key, hit])
  return hit?.key === key ? hit.id : undefined
}
const save = (navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
const Tile = ({ id, style }: { id?: string; style: ReturnType<typeof sprite> }) => (
  <span className="swatch">
    <Live key={id} id={id} size="tile" label="">
      <span className="poster" style={style} />
    </Live>
  </span>
)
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
  const active = useMS(s => s.anim && (hero || !s.sheet))
  const model = it.attr[0]?.[0],
    bg = it.attr[1]?.[0]
  const docId = ready[it.cId + ':' + model]
  const reduce = useReducedMotion()
  const play = useView(ref, !docId && !!model && !reduce && active && !!colors[bg] && !save)
  const resolved = useModel(norm(it.cId) + ':' + model, play)
  const id = docId ?? resolved
  const cover = !it.img.startsWith('data:') && !it.img.startsWith('/gifts/cards/')
  const pattern = colors[bg] && (id || !cover)
  return (
    <span
      ref={ref}
      className={'back' + (hero ? ' hero' : '') + (cover ? ' cover' : '')}
      data-motion={id}
      onPointerMove={
        hero && !reduce
          ? e => {
              const el = e.currentTarget
              const r = el.getBoundingClientRect()
              el.style.setProperty('--tilt', ((e.clientX - r.left) / r.width - 0.5) * 9 + 'deg')
            }
          : undefined
      }
      onPointerLeave={hero ? e => e.currentTarget.style.removeProperty('--tilt') : undefined}
    >
      {pattern ? (
        <Pattern bg={bg} sym={it.attr[2]?.[0]}>
          <Live key={id} id={id} label={model} size={hero ? 'hero' : 'card'}>
            {children}
          </Live>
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
          <Live key={model[2]} size="model" id={model[2]} label={model[0]}>
            <span className="model" style={sprite(g.id, sel[0], g.models.length, 10)} />
          </Live>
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
  const query = norm(q)
  const rows = data
    ?.map((v, i) => ({ v, i }))
    .filter(({ v }) => !query || norm(v.name).includes(query) || v.models.some(m => norm(m[0]).includes(query)))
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
            <MagnifyingGlass size={18} />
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
