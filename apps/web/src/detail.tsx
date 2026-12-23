import { Bids, ItemActions } from './orders'
import { Valuation } from './desk'
import { acquired, useHub } from './hub'
import { useQuery } from '@tanstack/react-query'
import { Fav } from './fav'
import { ChatGate } from './chat'
import { GiftArt, tint } from './cat'
import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, Star, Check } from 'lucide-react'
import { WD_ST, minor, split, unit, type It } from '@/idx'
import { stamp, source } from './quotes'
import { api, tr, open, set, act, demo, name, diff, fmt, val, type Props, nav } from './data'
import { useWdUntil, BSheet, Sticker, Money, Chart, Swipe } from './ui'
export const Detail = ({ it, p, sheet }: { it: It; p: Props; sheet: string }) => {
  const aura = useHub(v => v.aura),
    color = tint(it.attr[1]?.[0])
  useEffect(() => {
    if (!color || !aura) return
    const el = document.documentElement
    el.style.setProperty('--gift-color', color)
    return () => {
      el.style.removeProperty('--gift-color')
    }
  }, [color, aura])
  const { s } = p,
    l = it.ls,
    cur = l?.cur ?? 'TON',
    amt = l?.pr ?? '0',
    mine = it.ownerId === s.u.id,
    n = val(it, s),
    pct = diff(it, p)
  const until = useWdUntil(it.wdUntil)
  const [bid, edit] = useState(''),
    [range, choose] = useState(1),
    [chart, setChart] = useState('market'),
    [tab, pick] = useState(0)
  const hist = s.hist.filter(v => v.nId === it.id).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    off = s.off.filter(v => v.lId === l?.id)
  const market = p.st.find(v => v.cId === it.cId)?.market ?? []
  const { data: ticks = [] } = useQuery({
    queryKey: ['floors', it.cId],
    enabled: !demo && sheet === 'detail',
    staleTime: 10000,
    queryFn: ({ signal }) =>
      api<{ at: number; v: number | null }[]>('floors/' + encodeURIComponent(it.cId), undefined, signal)
  })
  const external = chart === 'market' && !!market.length
  const dm = !!ticks.length && (chart === 'dm' || (chart === 'market' && !external))
  const empty = dm && ticks.at(-1)?.v === null
  const points = external
    ? market
    : dm
      ? ticks.flatMap(({ at, v }) => (v === null ? [] : [{ at, v }]))
      : hist.map(v => ({ at: Date.parse(v.at), v: Number(v.pr) / unit(v.cur) / (v.cur === 'XTR' ? s.rate : 1) })).reverse()
  const last = points.at(-1)
  const visible = points.filter(v => v.at >= (last?.at ?? 0) - [1, 7, 30, Infinity][range] * 86400000)
  const pr = BigInt(amt),
    bp = l?.bp ?? s.bp,
    bal =
      BigInt(s.bal[cur]) -
      BigInt(s.held?.[cur] ?? 0) +
      off.reduce((a, v) => (v.uId === s.u.id && !v.counter && Date.parse(v.until) > Date.now() ? a + BigInt(v.pr) : a), 0n) +
      (l?.buyer === s.u.id && l.status === 'RESERVED' ? pr : 0n),
    { fee } = split(pr, bp)
  const buy = async () => {
    if (!l) return
    const pm = { amt, cur, bp }
    if (!(await act('reserve', [l.id], pm))) return
    if (await act('buy', [l.id], pm, demo ? 'Тестовая покупка выполнена' : 'Покупка выполнена')) {
      open()
      acquired(it)
      document.body.classList.add('success')
      setTimeout(() => document.body.classList.remove('success'), 600)
    }
  }
  if (sheet === 'buy' && l)
    return (
      <BSheet title="Подтверждение покупки">
        <div className="receipt row">
          <img className="thumb" src={it.img} alt="" />
          <div>
            <h3>{name(it.cId)}</h3>
            <small>
              #{it.id.split('-')[1]} · {it.attr[0]?.[0]}
            </small>
          </div>
        </div>
        <div className="summary">
          {['Цена', 'Комиссия продавца ' + bp / 100 + '%', 'Баланс до', 'Баланс после'].map((a, i) => (
            <div className={'line ' + (i > 1 ? 'secret' : '')} key={a}>
              {a}
              <Money amt={[pr, fee, bal, bal - pr][i]} cur={cur} />
            </div>
          ))}
        </div>
        <small>
          {demo ? 'Демо · реальные средства не списываются' : 'Комиссия уже включена в цену. Бронь действует две минуты.'}
        </small>
        {pr > bal ? (
          <button className="btn" onClick={() => open('dep')}>
            Пополнить баланс
          </button>
        ) : (
          <Swipe key={[l.id, amt, cur, bp].join('-')} label="Свайп для покупки" cb={buy} />
        )}
      </BSheet>
    )
  if (sheet === 'reprice' && l && mine)
    return (
      <BSheet title="Изменить цену">
        <input
          className="big"
          inputMode="decimal"
          value={bid}
          placeholder={fmt(Number(l.pr) / unit(cur)) + ' ' + cur}
          onChange={e => edit(e.target.value)}
        />
        <button
          className="btn"
          disabled={!minor(bid, cur)}
          onClick={async () => {
            if (await act('reprice', [l.id], { amt: String(minor(bid, cur)), cur }, 'Цена обновлена')) open()
          }}
        >
          Сохранить
        </button>
      </BSheet>
    )
  if (sheet === 'offer' && l)
    return (
      <BSheet title="Предложить цену">
        <p>
          Сумма резервируется на 15 минут. Если продавец примет ставку, покупка пройдёт автоматически. Встречная цена
          освобождает резерв.
        </p>
        <input
          className="big"
          placeholder={'0 ' + cur}
          inputMode="decimal"
          value={bid}
          onChange={e => edit(e.target.value)}
        />
        <button
          className="btn"
          disabled={minor(bid, cur) <= 0n || minor(bid, cur) >= pr}
          onClick={async () => {
            if (await act('offer', [l.id], { binding: true, cur, amt: String(minor(bid, cur)) }, 'Предложение отправлено'))
              open('detail')
          }}
        >
          Предложить {cur}
        </button>
      </BSheet>
    )
  if (sheet === 'wd') {
    const wd = s.wd.find(v => v.nId === it.id)
    if (until) {
      const locale = tr('ru-RU', 'en-US')
      return (
        <BSheet title={tr('Вывод временно недоступен', 'Withdrawal temporarily unavailable')}>
          <div className="quiet wd-lock" role="status">
            <Sticker id="sell" />
            <small>
              {name(it.cId)} #{it.id.split('-')[1]}
            </small>
            <p>
              {tr(
                'Telegram установил временную блокировку NFT. Вывод будет доступен',
                'Telegram temporarily locked this NFT. You can withdraw it on'
              )}
            </p>
            <time dateTime={until.toISOString()}>
              <strong>{until.toLocaleDateString(locale, { dateStyle: 'long' })}</strong>
              <span>
                {until.toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  timeZoneName: 'short'
                })}
              </span>
            </time>
            {wd?.status === 'REFUNDING' && <small>{tr('Оформляем возврат Stars', 'Refunding Stars')}</small>}
            {wd?.status === 'REFUNDED' && <small>{tr('Stars возвращены', 'Stars refunded')}</small>}
          </div>
          <button className="btn" onClick={() => open()}>
            {tr('Понятно', 'Got it')}
          </button>
        </BSheet>
      )
    }
    const free = it.status === 'PENDING' ? wd?.free : s.freeWd
    const steps = ['В очереди', 'Отправляется', 'Готово']
    if (!free) steps.unshift('Оплачено')
    const idx = ['PAID', 'QUEUED', 'SENDING', 'WITHDRAWN'].slice(free ? 1 : 0).indexOf(wd?.status ?? '')
    return (
      <BSheet title="Вывести подарок">
        <img className="thumb" src={it.img} />
        <h2>
          {name(it.cId)} #{it.id.split('-')[1]}
        </h2>
        <ChatGate vault={s.vault} skip={it.status === 'PENDING' || demo}>
          <p>Подарок будет отправлен в ваш Telegram. {free ? 'Вывод бесплатный.' : `Стоимость вывода — ${WD_ST} Stars.`}</p>
          {it.status === 'PENDING' ? (
            <>
              <progress max={steps.length} value={idx + 1} />
              {steps.map((a, i) => (
                <div key={a} className={'row ' + (idx >= i ? 'up' : '')}>
                  {idx >= i && <Check />}
                  {a}
                </div>
              ))}
              {idx < 0 && (
                <small>
                  {wd?.status === 'PENDING' ? 'Ожидается оплата. Неоплаченная заявка истекает через 30 минут.' : wd?.status}
                </small>
              )}
            </>
          ) : (
            <button disabled={demo} className="btn" onClick={() => act('wd', [it.id], { freeWd: s.freeWd })}>
              {!free && <Star size={18} />}
              {demo ? 'Вывод доступен в Telegram' : free ? 'Вывести бесплатно' : `Оплатить ${WD_ST} Stars`}
            </button>
          )}
        </ChatGate>
      </BSheet>
    )
  }
  return (
    <BSheet full={sheet === 'detail'} title={name(it.cId) + ' #' + it.id.split('-')[1]}>
      {sheet === 'detail' && (
        <GiftArt it={it} hero>
          <motion.img layoutId={'gift' + it.id} src={it.img} className="hero" />
        </GiftArt>
      )}
      <div className="row between">
        <button
          className="row"
          onClick={() => {
            set({ col: it.cId })
            nav(0)
          }}
        >
          {name(it.cId)}
          <ChevronRight size={16} />
        </button>
        <small>Владелец · {mine ? 'Вы' : it.ownerId}</small>
        <Fav id={it.id} initial={s.fav.includes(it.id)} />
      </div>
      {l && (
        <div>
          <div className="row big">
            <Money amt={amt} cur={cur} />
            {!!pct && (
              <span className={'tag ' + (pct < 0 ? 'up' : 'down')}>
                {pct > 0 ? '+' : ''}
                {pct}% к флору
              </span>
            )}
          </div>
          <small>
            {demo ? 'Демо · ' : ''}≈ ${fmt(n * s.usd)} · {fmt(n * s.rate, 0)} Stars · {fmt(n)} TON
          </small>
        </div>
      )}
      {sheet === 'detail' && (
        <>
          <ItemActions mine={mine} it={it} />
          <Valuation it={it} p={p} />
        </>
      )}
      <div className="attrs">
        {it.attr.slice(0, 3).map(([a, b], i) => {
          const prices = s.items
            .filter(v => v.cId === it.cId && v.attr[i]?.[0] === a && v.ls?.status === 'LISTED')
            .map(v => val(v, s))
          return (
            <div key={i}>
              <small>{['Модель', 'Фон', 'Символ'][i]}</small>
              <b>{a}</b>
              <small>{b}</small>
              {!!prices.length && <small>Флор {fmt(Math.min(...prices))}</small>}
            </div>
          )
        })}
      </div>
      {sheet === 'detail' && (
        <>
          <div className="quote-panel">
            {(market.length > 0 || ticks.length > 0) && (
              <div className="row seg">
                {!!market.length && (
                  <button className={external ? 'chosen' : ''} onClick={() => setChart('market')}>
                    Флор рынка
                  </button>
                )}
                {!!ticks.length && (
                  <button className={dm ? 'chosen' : ''} onClick={() => setChart('dm')}>
                    Флор DM
                  </button>
                )}
                <button className={!external && !dm ? 'chosen' : ''} onClick={() => setChart('sales')}>
                  Сделки NFT
                </button>
              </div>
            )}
            <div className="row between quote-head">
              <h3>{empty ? 'Нет лотов' : last ? fmt(last.v, 5) + ' TON' : 'Нет сделок'}</h3>
              {last && <small>{stamp(empty ? ticks.at(-1)!.at : last.at)}</small>}
            </div>
            <small>
              {dm
                ? 'Dota Market · ' + name(it.cId)
                : external
                  ? name(it.cId) + ' · ' + (p.offline ? 'сохранённые цены' : 'рынок')
                  : demo
                    ? 'Демо · история сделок NFT'
                    : 'Сделки этого NFT'}
            </small>
            <Chart key={chart + range} line={visible.map(x => x.v)} times={visible.map(x => x.at)} market={external || dm} />
            <div className="row seg">
              {['1D', '7D', '30D', 'ALL'].map((a, i) => (
                <button key={a} className={range === i ? 'chosen' : ''} onClick={() => choose(i)}>
                  {a}
                </button>
              ))}
            </div>
            <small className="hint">
              {visible.length > 0 && 'Удерживайте график и ведите пальцем'}
              {external && (
                <>
                  {' '}
                  ·{' '}
                  <a href={source} target="_blank" rel="noreferrer">
                    Источник
                  </a>
                </>
              )}
            </small>
          </div>
          <div className="row seg scroll">
            {['Предложения', 'Сделки', 'Владельцы'].map((a, i) => (
              <button key={a} className={tab === i ? 'chosen' : ''} onClick={() => pick(i)}>
                {a}
              </button>
            ))}
          </div>
          {!tab ? (
            off.length ? (
              <Bids it={it} p={p} bids={off} />
            ) : (
              <div className="quiet">
                <Sticker id="offers" small />
                <small>Пока нет предложений</small>
              </div>
            )
          ) : hist.length ? (
            hist.map(v => (
              <div key={v.id} className="line">
                {new Date(v.at).toLocaleString('ru')}
                {tab === 1 ? <Money amt={v.pr} cur={v.cur} /> : v.buyer}
              </div>
            ))
          ) : (
            <small>История пуста</small>
          )}
        </>
      )}
      <div className="sticky stack">
        {mine ? (
          l ? (
            <>
              <button onClick={() => open('reprice')}>Изменить цену</button>
              <button
                className="btn"
                onClick={async () => {
                  if (await act('cancel', [l.id], {}, 'Снято с продажи')) open()
                }}
              >
                Снять с продажи
              </button>
            </>
          ) : (
            <>
              {it.status === 'HELD' && (
                <button
                  className="btn"
                  onClick={() => {
                    set({ sel: [it.id] })
                    nav(2)
                  }}
                >
                  Продать
                </button>
              )}
              <button onClick={() => open('wd')}>{until ? tr('Срок блокировки', 'Unlock time') : 'Вывод'}</button>
            </>
          )
        ) : (
          l && (
            <>
              <button className="btn" disabled={l.status !== 'LISTED' && l.buyer !== s.u.id} onClick={() => open('buy')}>
                Купить <Money amt={amt} cur={cur} />
              </button>
              <button onClick={() => open('offer')}>Предложить цену</button>
            </>
          )
        )}
      </div>
    </BSheet>
  )
}
