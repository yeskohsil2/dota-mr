import { Portfolio, Tools, Stream } from './desk'
import { useHub } from './hub'
import { memo, useMemo } from 'react'
import { Plus, Box, ArrowUpRight, ChevronRight, Radar as Scope } from 'lucide-react'
import { deals } from './calc'
import { tr, set, nav, open, name, fmt, useMS, type Props } from './data'
import { BSheet, Money, Sticker, Ton } from './ui'
import { Cards, NCard } from './mkt'
const Radar = ({ p, full = false }: { p: Props; full?: boolean }) => {
  const { s } = p
  const list = useMemo(() => deals(s), [s.items, s.rate, s.u.id])
  const title = tr('Радар цен', 'Price radar')
  const body = (
    <div className={full ? 'offers-list' : 'offers-strip scroll'}>
      {(full ? list : list.slice(0, 8)).map(({ it, price, other, gap }) => (
        <button className="deal" key={it.id} onClick={() => open('detail', it.id)}>
          <img alt="" loading="lazy" decoding="async" src={it.img} />
          <span className="deal-info">
            <strong>{name(it.cId)}</strong>
            <small>#{it.id.split('-')[1]}</small>
            <span className="row">
              <Ton size={15} />
              {fmt(price, 5)}
              <small>
                {tr('против', 'vs')} {fmt(other, 5)}
              </small>
            </span>
          </span>
          <span className="tag up">−{-Math.round(-gap * 100)}%</span>
        </button>
      ))}
    </div>
  )
  if (full)
    return (
      <BSheet title={title}>
        <p>
          {tr(
            'Два самых дешёвых лота в каждой коллекции от разных продавцов. Сравнение в TON без ваших лотов.',
            'The two lowest listings per collection from different sellers, in TON. Your listings are excluded.'
          )}
        </p>
        {list.length ? (
          body
        ) : (
          <div className="quiet">
            <Scope size={36} />
            <p>{tr('Пока нет пар лотов с разницей от 1%.', 'No pairs with a price gap of at least 1% yet.')}</p>
          </div>
        )}
      </BSheet>
    )
  return (
    <div>
      <button className="home-link" onClick={() => open('radar')}>
        <Scope size={21} />
        <h2>{title}</h2>
        {!list.length && <small>{tr('Как работает', 'How it works')}</small>}
        <ChevronRight size={19} />
      </button>
      {list.length > 0 && body}
    </div>
  )
}
export const RadarSheet = ({ p }: { p: Props }) => <Radar p={p} full />
export const Home = memo(({ p }: { p: Props }) => {
  useMS(v => v.lng)
  const { s } = p
  const latest = useMemo(() => {
    const rows: typeof s.items = []
    for (const it of s.items) {
      if (it.ls?.status !== 'LISTED') continue
      const at = it.ls.at
      const i = rows.findIndex(v => v.ls!.at < at)
      if (i >= 0) rows.splice(i, 0, it)
      else if (rows.length < 6) rows.push(it)
      if (rows.length > 6) rows.pop()
    }
    return rows
  }, [s.items])
  const classic = useHub(v => v.theme === 'Classic'),
    n = s.items.filter(v => v.ownerId === s.u.id).length
  const ids = useHub(v => v.seen)
  const recent = ids
    .slice(0, 10)
    .map(id => s.items.find(it => it.id === id))
    .filter(v => !!v)
  return (
    <section className="stack home">
      {classic ? (
        <h1>{tr('Главная', 'Home')}</h1>
      ) : (
        <div className="home-head">
          <div>
            <small>{tr('Добро пожаловать', 'Welcome')}</small>
            <h1>{s.u.name}</h1>
          </div>
          <button className="chip" onClick={() => open('club', '')}>
            Dota ID
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      <div className="vault-card">
        <svg viewBox="0 0 260 190" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} d={`M${30 + i * 7} 230 Q${90 + i * 10} 88 ${178 + i * 9} ${72 + i * 5} T340 -20`} />
          ))}
        </svg>
        {classic ? (
          <>
            {' '}
            <small>{tr('Мой баланс', 'My balance')}</small>
            <div className="row big secret classic-money">
              <Money coin amt={s.bal.TON} />
              <Money coin amt={s.bal.XTR} cur="XTR" />
            </div>
            <div className="vault-actions">
              <button className="btn" onClick={() => open('dep')}>
                <Plus size={17} />
                {tr('Пополнить', 'Deposit')}
              </button>
              <button className="btn alt" onClick={() => nav(1)}>
                <Box size={16} />
                {tr('Инвентарь', 'Inventory')}
                <span>{n}</span>
              </button>
            </div>
          </>
        ) : (
          <Portfolio p={p} />
        )}
      </div>
      {!classic && (
        <>
          <Tools />
          <div className="home-trade">
            <button className="chip" onClick={() => nav(0)}>
              Купить
            </button>
            <button className="chip" onClick={() => nav(2)}>
              Продать
            </button>
            <button className="chip" onClick={() => open('bids', '')}>
              Торг{s.off.length ? ' · ' + s.off.length : ''}
            </button>
          </div>
        </>
      )}
      <Radar p={p} />
      <div>
        <button className="home-link" onClick={() => nav(0)}>
          <h2>{tr('Новые лоты', 'Latest listings')}</h2>
          <ArrowUpRight size={20} />
        </button>
        {latest.length ? (
          <Cards>
            {latest.map(it => (
              <NCard key={it.id} it={it} p={p} />
            ))}
          </Cards>
        ) : (
          <div className="quiet">
            <Sticker id="home" small />
            <p>{tr('Пока нет лотов', 'No listings yet')}</p>
          </div>
        )}
      </div>
      {!classic && (
        <>
          <div>
            <h2>Объём торгов за 24 ч</h2>
            <div className="tape-v2">
              {p.st
                .filter(v => v.vol > 0)
                .sort((a, b) => b.vol - a.vol)
                .slice(0, 3)
                .map(v => (
                  <button
                    className="line"
                    key={v.cId}
                    onClick={() => {
                      set({ col: v.cId })
                      nav(0)
                    }}
                  >
                    <img className="avatar" src={v.img} />
                    <span>
                      {name(v.cId)}
                      <small>{v.n ? 'Флор ' + fmt(v.fl) + ' TON' : 'Нет лотов'}</small>
                    </span>
                    <span className="money">
                      <Ton />
                      {fmt(v.vol)}
                    </span>
                  </button>
                ))}
              {!p.st.some(v => v.vol > 0) && <small>За сутки ещё нет сделок</small>}
            </div>
          </div>
          <Stream p={p} />
          {!!recent.length && (
            <div>
              <button className="home-link" onClick={() => open('seen')}>
                <h2>Вы смотрели</h2>
                <ChevronRight />
              </button>
              <div className="seen-strip scroll">
                {recent.map(v => (
                  <button key={v.id} onClick={() => open('detail', v.id)}>
                    <img src={v.img} alt={v.id} />
                    <small>#{v.id.split('-')[1]}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
})
