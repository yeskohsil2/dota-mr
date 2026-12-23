import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from '@yusufceng1z/ding-react'
import { X } from 'lucide-react'
import { ArrowsLeftRight, Basket, Crosshair } from './icons'
import { minor, unit, split, type Bid, type It, type Rule } from '@/idx'
import { tr, act, open, api, demo, err, refresh, fmt, name, type Props } from './data'
import { useHub, saveList, toggleList, acquired } from './hub'
import { BSheet, Money, Swipe } from './ui'
import { catalog } from './cat'
export const ItemActions = ({ it, mine }: { it: It; mine: boolean }) => {
  const { pair, cart } = useHub(),
    l = it.ls
  return (
    <div className="row quick">
      {!mine && l?.status === 'LISTED' && (
        <button className="chip" aria-pressed={cart.includes(l.id)} onClick={() => toggleList('cart', l.id)}>
          <Basket aria-hidden size={16} />
          {cart.includes(l.id) ? 'Убрать' : 'В корзину'}
        </button>
      )}
      <button className="chip" aria-pressed={pair.includes(it.id)} onClick={() => toggleList('pair', it.id)}>
        <ArrowsLeftRight aria-hidden size={16} />
        {pair.includes(it.id) ? 'Убрать из пары' : 'Сравнить'}
      </button>
      <button className="chip" onClick={() => open('sniper', it.id)}>
        <Crosshair aria-hidden size={16} />
        Снайпер
      </button>
      <button className="chip" onClick={() => open('similar', it.id)}>
        {tr('Похожие', 'Similar')}
      </button>
      {pair.length === 2 && (
        <button className="chip active" onClick={() => open('pair')}>
          Открыть пару
        </button>
      )}
      {!!cart.length && (
        <button className="chip active" onClick={() => open('cart')}>
          Корзина · {cart.length}
        </button>
      )}
    </div>
  )
}
export const Cart = ({ p: { s } }: { p: Props }) => {
  const cart = useHub(v => v.cart)
  const items = cart.map(id => s.items.find(v => v.ls?.id === id && v.ls.status === 'LISTED' && v.ownerId !== s.u.id))
  const parts = items.flatMap(v => (v?.ls ? [{ cur: v.ls.cur, pr: v.ls.pr }] : []))
  const sums = (['TON', 'XTR'] as const)
    .map(cur => {
      const rows = parts.filter(v => v.cur === cur)
      const total = rows.reduce((a, v) => a + BigInt(v.pr), 0n)
      const fee = rows.reduce((a, v) => a + split(BigInt(v.pr), s.bp).fee, 0n)
      const bids = s.off.filter(
        v => cart.includes(v.lId) && v.uId === s.u.id && v.cur === cur && !v.counter && Date.parse(v.until) > Date.now()
      )
      const free = BigInt(s.bal[cur]) - BigInt(s.held?.[cur] ?? 0) + bids.reduce((a, v) => a + BigInt(v.pr), 0n)
      return { cur, total, fee, free }
    })
    .filter(v => v.total > 0n)
  const buy = async () => {
    if (await act('cart', cart, { parts, bp: s.bp }, 'Покупка завершена')) {
      saveList('cart', [])
      open()
      if (items[0]) acquired(items[0])
    } else await refresh()
  }
  return (
    <BSheet title="Корзина">
      {!cart.length && <p>Добавьте до 12 подарков из карточек маркета.</p>}
      {cart.map((id, i) => (
        <div className="line" key={id}>
          {items[i] ? (
            <>
              <img className="avatar" src={items[i]!.img} />
              <small>{items[i]!.id}</small>
              <Money cur={parts.length === items.length ? parts[i].cur : items[i]!.ls!.cur} amt={items[i]!.ls!.pr} />
            </>
          ) : (
            <small>Лот недоступен</small>
          )}
          <button className="sq" aria-label="Удалить" onClick={() => toggleList('cart', id)}>
            <X size={16} />
          </button>
        </div>
      ))}
      {sums.map(v => (
        <div key={v.cur}>
          <div className="line">
            Итого
            <Money cur={v.cur} amt={v.total} />
          </div>
          <small>
            Комиссия продавцов {s.bp / 100}% включена · {fmt(Number(v.fee) / unit(v.cur), 9)} {v.cur}
          </small>
          <div className="line secret">
            Доступно после покупки
            <Money cur={v.cur} amt={v.free - v.total} />
          </div>
        </div>
      ))}
      {!!cart.length &&
        (parts.length !== cart.length ? (
          <p>Уберите недоступные лоты</p>
        ) : sums.some(v => v.total > v.free) ? (
          <button className="btn" onClick={() => open('dep')}>
            Пополнить баланс
          </button>
        ) : (
          <Swipe key={JSON.stringify([cart, parts, s.bp])} label="Свайп для покупки" cb={buy} />
        ))}
    </BSheet>
  )
}
export const Bids = ({ it, p, bids }: { it: It; p: Props; bids: Bid[] }) => {
  const [now, time] = useState(Date.now)
  useEffect(() => {
    const tm = setInterval(() => time(Date.now()), 1000)
    return () => clearInterval(tm)
  }, [])
  return (
    <>
      {bids.map(v => {
        const sec = Math.ceil((Date.parse(v.until) - now) / 1000)
        const own = v.uId === p.s.u.id
        return (
          <div key={v.revId} className="bid-box">
            <div className="line">
              <span>{v.counter ? 'Встречная цена' : own ? 'Ваша ставка' : 'Предложение'}</span>
              <Money amt={v.pr} cur={v.cur} />
            </div>
            {sec > 0 ? (
              <>
                <small>
                  {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')} ·{' '}
                  {v.counter ? 'Без резерва' : 'Средства зарезервированы'}
                </small>
                <div className="row quick">
                  {own === v.counter && (
                    <button className="chip active" onClick={() => open('accept', v.revId)}>
                      Принять
                    </button>
                  )}
                  {!own && !v.counter && (
                    <button className="chip" onClick={() => open('counter', v.revId)}>
                      Своя цена
                    </button>
                  )}
                  <button
                    className="chip"
                    onClick={async () => {
                      if (await act('reject', [v.revId], {}, 'Предложение закрыто')) open('detail', it.id)
                    }}
                  >
                    Закрыть
                  </button>
                </div>
              </>
            ) : (
              <small>Срок истёк</small>
            )}
          </div>
        )
      })}
    </>
  )
}
export const Reply = ({ p: { s }, id, sheet }: { p: Props; id: string; sheet: string }) => {
  const v = s.off.find(b => b.revId === id),
    it = s.items.find(it => it.ls?.id === v?.lId && it.ls)
  const [bid, edit] = useState('')
  if (!v || !it?.ls || Date.parse(v.until) <= Date.now())
    return (
      <BSheet title="Торг">
        <p>Предложение изменено или истекло</p>
      </BSheet>
    )
  const counter = sheet === 'counter',
    pr = counter ? minor(bid, v.cur) : BigInt(v.pr)
  const send = async () => {
    if (
      await act(
        counter ? 'counter' : 'accept',
        [id],
        { cur: v.cur, amt: String(pr), bp: s.bp },
        counter ? 'Встречная цена отправлена' : 'Сделка завершена'
      )
    ) {
      open()
      if (!counter && v.counter) acquired(it)
    }
  }
  return (
    <BSheet title={counter ? 'Встречная цена' : 'Подтвердить сделку'}>
      <div className="line">
        {it.id}
        <Money cur={v.cur} amt={v.pr} />
      </div>
      {counter && (
        <>
          <input inputMode="decimal" value={bid} onChange={e => edit(e.target.value)} placeholder={'Цена в ' + v.cur} />
          <small>
            Выше ставки, до {fmt(Number(it.ls.pr) / unit(v.cur), 9)} {v.cur}. Срок 15 минут.
          </small>
        </>
      )}
      <div className="line">
        {v.counter ? 'К оплате' : 'Вы получите'}
        <Money amt={v.counter ? pr : split(pr, s.bp).net} cur={v.cur} />
      </div>
      <small>Комиссия продавца {s.bp / 100}%</small>
      {counter ? (
        <button className="btn" disabled={pr <= BigInt(v.pr) || pr > BigInt(it.ls.pr)} onClick={send}>
          Отправить
        </button>
      ) : (
        <Swipe label={v.counter ? 'Свайп для покупки' : 'Свайп для продажи'} cb={send} />
      )}
    </BSheet>
  )
}
export const Sniper = ({ p: { s }, id }: { p: Props; id: string }) => {
  const it = s.items.find(v => v.id === id),
    { data = [], isError, refetch } = useQuery(catalog)
  const [cId, pick] = useState(it?.cId ?? ''),
    [model, m] = useState(''),
    [bg, b] = useState(''),
    [max, limit] = useState(''),
    [pct, cut] = useState(0),
    [busy, wait] = useState(false)
  const g = data.find(v => v.id === cId)
  const save = async (v: Omit<Rule, 'id'> | { remove: string }) => {
    wait(true)
    try {
      if (import.meta.env.DEV && demo) {
        const d = await import('./demo')
        const row = d.read()
        row.rules =
          'remove' in v
            ? row.rules?.filter(a => a.id !== v.remove)
            : [...(row.rules ?? []), { ...v, id: crypto.randomUUID() }]
        localStorage.dm = JSON.stringify(row)
      } else await api('rules', v)
      await refresh()
      toast.success('remove' in v ? 'Фильтр удалён' : 'Фильтр сохранён')
    } catch (e) {
      err(e)
    } finally {
      wait(false)
    }
  }
  return (
    <BSheet title="Снайпер NFT">
      <p>Бот сообщит о новом лоте или смене цены. Покупку подтверждаете вы.</p>
      {demo ? (
        <small>В демо уведомления не отправляются.</small>
      ) : (
        !s.u.ntf && (
          <button className="chip" onClick={() => act('ntf', ['on'], {}, 'Уведомления включены')}>
            Включить уведомления бота
          </button>
        )
      )}
      {isError && <button onClick={() => refetch()}>Повторить загрузку коллекций</button>}
      <select
        aria-label="Коллекция"
        value={cId}
        onChange={e => {
          pick(e.target.value)
          m('')
          b('')
        }}
      >
        <option value="">Коллекция</option>
        {data.map(v => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      <select aria-label="Модель" value={model} onChange={e => m(e.target.value)}>
        <option value="">Любая модель</option>
        {g?.models.map(v => (
          <option key={v[0]}>{v[0]}</option>
        ))}
      </select>
      <select aria-label="Фон" value={bg} onChange={e => b(e.target.value)}>
        <option value="">Любой фон</option>
        {g?.bg.map(v => (
          <option key={v[0]}>{v[0]}</option>
        ))}
      </select>
      <input placeholder="До TON, без ограничения" inputMode="decimal" value={max} onChange={e => limit(e.target.value)} />
      <label className="line">
        Ниже флора DM на
        <select value={pct} onChange={e => cut(Number(e.target.value))}>
          {[0, 5, 10, 15, 20, 30, 50].map(n => (
            <option key={n} value={n}>
              {n}%
            </option>
          ))}
        </select>
      </label>
      <button
        className="btn"
        disabled={!g || busy || (!!max && !minor(max, 'TON'))}
        onClick={() => save({ cId, model, bg, pct, max: max ? String(minor(max, 'TON')) : '' })}
      >
        Добавить фильтр
      </button>
      {s.rules?.map(v => (
        <div key={v.id} className="line">
          <div>
            {name(v.cId)}
            <br />
            <small>
              {[v.model, v.bg, v.max ? 'до ' + fmt(Number(v.max) / 1e9, 9) + ' TON' : '', v.pct ? '−' + v.pct + '%' : '']
                .filter(Boolean)
                .join(' · ') || 'Все лоты'}
            </small>
          </div>
          <button className="sq" aria-label="Удалить фильтр" disabled={busy} onClick={() => save({ remove: v.id })}>
            <X size={18} />
          </button>
        </div>
      ))}
    </BSheet>
  )
}
