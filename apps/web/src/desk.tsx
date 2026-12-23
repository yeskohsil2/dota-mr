import { useMemo } from 'react'
import { Activity, ChevronRight, Trash2, Scale, Tag, Plus, ArrowUpRight } from 'lucide-react'
import { ArrowsLeftRight, Basket, ClockCounterClockwise, Crosshair } from './icons'
import { type It, unit } from '@/idx'
import { useHub, saveList } from './hub'
import { BSheet, Money, Ton, Chart } from './ui'
import { open, nav, fmt, name, row, val, type Props } from './data'
import { EyeBtn } from './studio'
import { stamp } from './quotes'
const labels: Record<string, string> = {
  low: 'Новый флор',
  listed: 'Новый лот',
  price: 'Смена цены',
  sold: 'Продажа',
  rare: 'Редкая модель',
  record: 'Рекорд продаж',
  floor: 'Флор коллекции'
}
export const Tools = () => {
  const { cart, pair } = useHub()
  return (
    <div className="tools-v2">
      {(
        [
          ['sniper', 'Снайпер', Crosshair],
          ['cart', 'Корзина', Basket],
          ['pair', 'Сравнить', ArrowsLeftRight],
          ['seen', 'История', ClockCounterClockwise]
        ] as const
      ).map(([id, title, Icon]) => (
        <button key={id} onClick={() => open(id, '')}>
          <span>
            <Icon aria-hidden size={28} weight={id === 'pair' ? 'regular' : 'duotone'} />
            {(id === 'cart' ? cart.length : id === 'pair' ? pair.length : 0) > 0 && (
              <b>{id === 'cart' ? cart.length : pair.length}</b>
            )}
          </span>
          {title}
        </button>
      ))}
    </div>
  )
}
export const Portfolio = ({ p: { s, st } }: { p: Props }) => {
  const owned = s.items.filter(v => v.ownerId === s.u.id && v.status !== 'PENDING')
  const total = owned.reduce((a, it) => a + (row(st, it.cId)?.fl ?? 0), 0)
  const line = useMemo(() => {
    const values = Array.from({ length: 25 }, () => 0)
    const now = Date.now()
    const prices = new Map<string, { at: number; v: number }[]>()
    for (const h of s.hist) {
      const a = prices.get(h.cId) ?? []
      a.push({ at: Date.parse(h.at), v: Number(h.pr) / unit(h.cur) / (h.cur === 'TON' ? 1 : s.rate) })
      prices.set(h.cId, a)
    }
    for (const list of prices.values()) list.sort((a, b) => b.at - a.at)
    let valid = !!owned.length
    const qty = new Map<string, number>()
    for (const it of owned) qty.set(it.cId, (qty.get(it.cId) ?? 0) + 1)
    for (const [id, n] of qty) {
      const arr = prices.get(id) ?? []
      if (!arr.some(v => v.at <= now - 86400000)) valid = false
      for (let i = 0; i < 24; i++) values[i] += n * (arr.find(v => v.at <= now - (24 - i) * 3600000)?.v ?? 0)
    }
    values[24] = total
    return valid ? values : []
  }, [s.items, s.hist, s.rate, total])
  return (
    <>
      <div className="row between">
        <small>Оценка портфеля NFT</small>
        <EyeBtn />
      </div>
      <div className="portfolio-v2 secret">
        <div>
          <strong>
            {fmt(total)} <span>TON</span>
          </strong>
          {line.length > 0 ? (
            <small className={total >= line[0] ? 'up' : 'down'}>
              {total >= line[0] ? '+' : ''}
              {fmt(total - line[0])} TON к сделкам 24 ч назад
            </small>
          ) : (
            <small>{owned.length} NFT в портфеле</small>
          )}
        </div>
        {!!line.length && <Chart mini line={line} />}
      </div>
      <div className="row big secret">
        <Money coin amt={s.bal.TON} />
        <Money coin amt={s.bal.XTR} cur="XTR" />
      </div>
      <div className="vault-actions">
        <button className="btn" onClick={() => open('dep')}>
          <Plus size={17} />
          Пополнить
        </button>
        <button className="btn alt" onClick={() => open('cash')}>
          <ArrowUpRight size={17} />
          Вывести
        </button>
      </div>
    </>
  )
}
export const Stream = ({ p: { s }, full = false }: { p: Props; full?: boolean }) => {
  const rows = s.pulse?.length ? s.pulse : s.hist.slice(0, 30).map(v => ({ ...v, op: 'sold' }))
  const body = (
    <div className="tape-v2">
      {rows.slice(0, full ? 40 : 3).map(v => {
        const it = s.items.find(it => it.id === v.nId)
        return (
          <button
            className="line"
            key={v.id}
            onClick={() =>
              it
                ? open('detail', it.id)
                : window.open('https://t.me/nft/' + encodeURIComponent(v.nId), '_blank', 'noopener,noreferrer')
            }
          >
            {it ? <img className="avatar" src={it.img} /> : <Tag size={19} />}
            <span>
              {name(v.cId)} #{v.nId.split('-')[1]}
              <small>
                {labels[v.op]} · {stamp(Date.parse(v.at))}
              </small>
            </span>
            {v.pr && <Money amt={v.pr} cur={v.cur} />}
          </button>
        )
      })}
      {!rows.length && <small>Здесь появятся новые лоты и сделки</small>}
    </div>
  )
  if (full) return <BSheet title="Лента рынка">{body}</BSheet>
  return (
    <div>
      <button className="home-link" onClick={() => open('stream')}>
        <Activity size={20} />
        <h2>Лента рынка</h2>
        <ChevronRight />
      </button>
      {body}
    </div>
  )
}
export const Valuation = ({ it, p: { s } }: { it: It; p: Props }) => {
  const { v, n } = useMemo(() => {
    const prices = s.hist
      .filter(h => h.cId === it.cId && Date.parse(h.at) > Date.now() - 30 * 86400000)
      .slice(0, 40)
      .map(h => Number(h.pr) / unit(h.cur) / (h.cur === 'TON' ? 1 : s.rate))
    const same = s.items
      .filter(x => x.id !== it.id && x.cId === it.cId && x.ls?.status === 'LISTED' && x.attr[0]?.[0] === it.attr[0]?.[0])
      .map(x => val(x, s))
      .sort((a, b) => a - b)
    const a = [...prices, ...same.slice(0, Math.max(0, Math.min(prices.length - 1, 4)))].sort((a, b) => a - b)
    return { n: prices.length, v: (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2 }
  }, [it, s.items, s.hist, s.rate])
  return (
    <div className="valuation">
      <div className="row">
        <Scale size={18} />
        Оценка DM {n >= 3 && <b>{fmt(v, 5)} TON</b>}
      </div>
      <small>
        {n >= 3
          ? 'Медиана по сделкам коллекции за 30 дней (' + n + ') и доступным лотам этой модели.'
          : 'Недостаточно данных. Нужно минимум три сделки коллекции за 30 дней.'}
      </small>
      {n >= 3 && it.ls && (
        <small className={val(it, s) <= v ? 'up' : 'down'}>
          Цена {val(it, s) <= v ? 'ниже' : 'выше'} оценки на {fmt(Math.abs(v - val(it, s)), 5)} TON
        </small>
      )}
    </div>
  )
}
export const Desk = ({ p, sheet }: { p: Props; sheet: string }) => {
  const { seen, pair } = useHub(),
    compare = sheet === 'pair',
    ids = compare ? pair : seen
  return (
    <BSheet title={compare ? 'Сравнение NFT' : 'Недавние просмотры'}>
      {compare && <small>Выберите два подарка через «Сравнить» в карточке NFT.</small>}
      <div className={compare ? 'compare-v2' : 'recent-v2'}>
        {ids.map(id => {
          const it = p.s.items.find(v => v.id === id)
          return (
            <div key={id}>
              {it ? (
                <>
                  <button onClick={() => open('detail', id)}>
                    <img src={it.img} loading="lazy" />
                    <b>
                      {name(it.cId)} #{id.split('-')[1]}
                    </b>
                  </button>
                  {it.ls ? (
                    <span className="row">
                      <Ton />
                      {fmt(val(it, p.s), 5)}
                    </span>
                  ) : (
                    <small>Не выставлен</small>
                  )}
                  {compare &&
                    it.attr.map(([a, b], i) => (
                      <small key={i}>
                        {['Модель', 'Фон', 'Символ'][i]}
                        <strong>{a}</strong>
                        {b}
                      </small>
                    ))}
                </>
              ) : (
                <small>{id} · Недоступен</small>
              )}
              <button
                aria-label={'Убрать ' + id}
                className="sq"
                onClick={() =>
                  saveList(
                    compare ? 'pair' : 'seen',
                    ids.filter(v => v !== id)
                  )
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          )
        })}
      </div>
      {!ids.length && !compare && <small>Здесь будут последние 50 открытых подарков</small>}
      <button className="btn" onClick={() => nav(0)}>
        В маркет
      </button>
      {ids.length > 0 && !compare && <button onClick={() => saveList('seen', [])}>Очистить историю</button>}
    </BSheet>
  )
}
