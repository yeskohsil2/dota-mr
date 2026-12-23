import { EyeBtn } from './studio'
import { clubId } from './club'
import { Prefs } from './prefs'
import { memo, useMemo, useState, useEffect, useRef } from 'react'
import { useView } from './live'
import { useTonConnectUI, useTonWallet } from '@tonconnect/ui-react'
import { useQuery } from '@tanstack/react-query'
import { Wallet, Copy, Check, Star, Clock3, ArrowDownToLine, ChevronRight, ExternalLink, Box } from 'lucide-react'
import { WD_ST, unit, minor, split, type Cmd } from '@/idx'
import { api, set, useMS, demo, act, err, refresh, fmt, tr, open, nav, name, row, val, type Props } from './data'
import { useWdUntil, Avatar, Money, Sticker, Glass, BSheet, Empty, Chart, Swipe } from './ui'
import { NCard, Cards } from './mkt'
import { toast } from '@yusufceng1z/ding-react'
export const short = (v: string) => v.slice(0, 6) + '…' + v.slice(-4)
export const WalletBtn = ({ p }: { p: Props }) => {
  const [ui] = useTonConnectUI(),
    w = useTonWallet(),
    { s } = p
  return (
    <button
      className="wallet"
      aria-label="Кошелёк"
      onClick={async () => {
        if (demo) {
          open('dep')
          return
        }
        if (w) {
          open('wallet')
          return
        }
        try {
          const proof = await api<{ payload: string }>('nonce')
          ui.setConnectRequestParameters({ state: 'ready', value: { tonProof: proof.payload } })
          await ui.openModal()
        } catch (e) {
          err(e)
        }
      }}
    >
      <Wallet size={19} />
      <span>{s.address ? short(s.address) : tr('Кошелёк', 'Wallet')}</span>
    </button>
  )
}
const payload = (id: string) =>
  btoa(String.fromCharCode(181, 238, 156, 114, 1, 1, 1, 1, 0, id.length + 6, 0, 0, (id.length + 4) * 2, 0, 0, 0, 0) + id)
export const Funds = ({ p, sheet }: { p: Props; sheet: string }) => {
  const { s } = p,
    [ui] = useTonConnectUI(),
    w = useTonWallet(),
    [a, edit] = useState(''),
    [cur, choose] = useState<Cmd['cur']>('TON')
  const amt = String(minor(a, cur)),
    cash = sheet === 'cash'
  const { data } = useQuery({
    queryKey: ['wallet', s.address],
    queryFn: () => api<{ amount: string }>('wallet'),
    enabled: !!s.address
  })
  const unlink = async () => {
    if (w) await ui.disconnect()
    await api('unlink', {})
    await refresh()
    open()
  }
  if (sheet === 'wallet')
    return (
      <BSheet title="TON Connect">
        <p className="break-all">{s.address ?? w?.account.address}</p>
        <h2 className="row secret">
          <Sticker id="ton" />
          {data?.amount} TON
        </h2>
        <button className="btn" onClick={() => unlink().catch(err)}>
          Отключить кошелёк
        </button>
      </BSheet>
    )
  const pay = async () => {
    if (cur === 'TON' && (!s.address || s.address !== w?.account.address))
      return toast.error('Подключите подтверждённый кошелёк')
    const r = await act(cash ? 'cash' : 'dep', [s.address ?? 'XTR'], { amt, cur })
    if (!r) return
    if (!cash && cur === 'TON')
      await ui.sendTransaction({
        validUntil: Math.floor(Date.now() / 1000) + 300,
        messages: [{ address: s.market, amount: amt, payload: payload(r.id) }]
      })
    if (cur === 'TON') toast.success(cash ? 'Заявка принята' : 'Ожидаем подтверждения TON')
    open()
  }
  return (
    <BSheet title={cash ? 'Вывод TON' : 'Пополнение'}>
      {!cash && (
        <div className="row">
          {(['TON', 'XTR'] as const).map(v => (
            <button key={v} className={'chip ' + (cur === v ? 'active' : '')} onClick={() => choose(v)}>
              <Sticker id={v === 'XTR' ? 'stars' : 'ton'} />
              {v === 'XTR' ? 'Stars' : v}
            </button>
          ))}
        </div>
      )}
      {demo ? (
        <p>Демонстрационный режим. Для платежей откройте мини-приложение в Telegram.</p>
      ) : (
        <>
          <input
            inputMode="decimal"
            className="big"
            placeholder={'0 ' + cur}
            value={a}
            onChange={e => edit(e.target.value)}
          />
          {cur === 'TON' && <p className="break-all">Получатель · {cash ? s.address : s.market}</p>}
          {cash && <small>Заявку обрабатывает оператор. До подтверждения сумма блокируется.</small>}
          {cur === 'TON' && (!w || !s.address) ? (
            <WalletBtn p={p} />
          ) : (
            <button className="btn" disabled={amt === '0'} onClick={() => pay().catch(err)}>
              {cash ? 'Запросить вывод' : 'Пополнить'} <Money coin amt={amt} cur={cur} />
            </button>
          )}
        </>
      )}
    </BSheet>
  )
}
export const useProof = () => {
  const [ui] = useTonConnectUI()
  useEffect(
    () =>
      ui.onStatusChange(w => {
        const v = w?.connectItems?.tonProof
        if (!demo && v && 'proof' in v)
          api('proof', { ...w!.account, proof: v.proof })
            .then(refresh)
            .catch(err)
      }),
    [ui]
  )
}
export const Acc = ({ p }: { p: Props }) => {
  useMS(s => s.lng)
  const { s } = p,
    { u } = s,
    hist = s.hist.filter(v => [v.buyer, v.seller].includes(u.id))
  const [ui] = useTonConnectUI()
  return (
    <section className="stack">
      <div className="row between">
        <h1>{tr('Профиль', 'Profile')}</h1>
        <EyeBtn />
      </div>
      <div className="row">
        <span className="thumb ring">
          <Avatar u={u} />
        </span>
        <div>
          <h2>{u.name}</h2>
          <small>
            {clubId(u.dId ?? 1)} · с {new Date(u.at).toLocaleDateString('ru')}
          </small>
        </div>
      </div>
      <button className="line" onClick={() => open('club', '')}>
        Dota ID и достижения
        <ChevronRight />
      </button>
      <Glass cls="stack">
        <div className="row between">
          <h2>Баланс</h2>
          <WalletBtn p={p} />
        </div>
        <div className="row big secret">
          <Money coin amt={s.bal.TON} />
          <Money coin amt={s.bal.XTR} cur="XTR" />
        </div>
        {(['TON', 'XTR'] as const).map(
          c =>
            BigInt(s.held?.[c] ?? 0) > 0n && (
              <div key={c} className="line secret">
                В резерве
                <Money cur={c} amt={s.held![c]} />
              </div>
            )
        )}
        <div className="row">
          <button className="btn" onClick={() => open('dep')}>
            Пополнить
          </button>
          <button className="btn alt" onClick={() => open('cash')}>
            Вывести
          </button>
        </div>
        {s.address && (
          <button
            onClick={() =>
              ui
                .disconnect()
                .then(() => api('unlink', {}))
                .then(refresh)
                .catch(err)
            }
          >
            Сменить кошелёк
          </button>
        )}
      </Glass>
      <div className="profile-stats secret">
        <div>
          <small>{tr('Сделки', 'Trades')}</small>
          <b>{hist.length}</b>
        </div>
        <div>
          <small>{tr('Объём', 'Volume')}</small>
          <b>{fmt(hist.reduce((a, v) => a + Number(v.pr) / unit(v.cur) / (v.cur === 'XTR' ? s.rate : 1), 0))} TON</b>
        </div>
      </div>
      {!demo && (
        <button
          className="line"
          onClick={() =>
            navigator.clipboard
              .writeText('https://t.me/' + s.bot + '?startapp=' + u.id)
              .then(() => toast.success('Ссылка скопирована'))
              .catch(err)
          }
        >
          Пригласить друга
          <Copy size={18} />
        </button>
      )}
      <button className="line" onClick={() => open('studio')}>
        Оформление и эффекты
        <ChevronRight />
      </button>
      <Prefs ntf={u.ntf} />
      {s.adm && (
        <button className="line" onClick={() => open('adm')}>
          Управление
          <ChevronRight />
        </button>
      )}
      {s.support && (
        <a className="line" href={'https://t.me/' + s.support}>
          Поддержка
          <ExternalLink size={17} />
        </a>
      )}
      <button className="line" onClick={() => open('terms')}>
        Условия пользования
        <ChevronRight />
      </button>
      <button className="line" onClick={() => open('privacy')}>
        Политика конфиденциальности
        <ChevronRight />
      </button>
      <small>Dota Market 2.0 · {demo ? 'Демо' : 'Telegram'}</small>
    </section>
  )
}
const clocks = new Set<(now: number) => void>()
let timer = 0
const tickClocks = () => {
  const now = Date.now()
  for (const tick of clocks) tick(now)
}
const syncClocks = () => {
  clearInterval(timer)
  if (document.hidden || !clocks.size) return
  tickClocks()
  timer = window.setInterval(tickClocks, 1000)
}
const WdClock = ({ at }: { at: string }) => {
  const ref = useRef<HTMLSpanElement>(null)
  const visible = useView(ref)
  const until = useMemo(() => Date.parse(at), [at])
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    if (!visible) return
    clocks.add(tick)
    if (clocks.size === 1) {
      document.addEventListener('visibilitychange', syncClocks)
      syncClocks()
    } else tick(Date.now())
    return () => {
      clocks.delete(tick)
      if (!clocks.size) {
        clearInterval(timer)
        document.removeEventListener('visibilitychange', syncClocks)
      }
    }
  }, [visible])
  const sec = Math.max(0, Math.ceil((until - now) / 1000))
  const days = Math.floor(sec / 86400)
  const time = [Math.floor(sec / 3600) % 24, Math.floor(sec / 60) % 60, sec % 60]
    .map(v => String(v).padStart(2, '0'))
    .join(':')
  return (
    <span className="wd-clock" ref={ref}>
      <Clock3 size={14} />
      <time dateTime={at}>
        {days ? days + tr(' д. ', 'd ') : ''}
        {time}
      </time>
    </span>
  )
}
const WdBtn = ({ it, free }: { it: Props['s']['items'][number]; free: boolean }) => {
  const until = useWdUntil(it.wdUntil)
  if (!until && it.ls) return null
  return (
    <button className="row" onClick={() => open('wd', it.id)}>
      {until ? <WdClock at={until.toISOString()} /> : <WdLabel held={it.status === 'HELD'} free={free} />}
    </button>
  )
}
const WdLabel = ({ free, held }: { free: boolean; held: boolean }) => {
  if (!held) return <>Статус вывода</>
  return (
    <>
      Вывести{' '}
      {free ? (
        'бесплатно'
      ) : (
        <>
          · {WD_ST} <Star size={15} />
        </>
      )}
    </>
  )
}
export const Inventory = memo(({ p, sell = false }: { p: Props; sell?: boolean }) => {
  useMS(s => s.lng)
  const { s, st } = p,
    sel = useMS(s => s.sel),
    [idx, pick] = useState(0),
    [a, edit] = useState(''),
    [cur, choose] = useState<Cmd['cur']>('TON'),
    [step, next] = useState(0)
  const all = s.items.filter(it => it.ownerId === s.u.id),
    items = all.filter(it => (sell ? it.status === 'HELD' : !idx || it.status === ['', 'HELD', 'LISTED', 'PENDING'][idx]))
  const fl = (id: string) => row(st, id)?.fl ?? 0,
    total = all.reduce((a, v) => a + fl(v.cId), 0)
  const first = items.find(it => sel.includes(it.id)),
    pr = minor(a, cur),
    sum = pr * BigInt(sel.length),
    fee = split(pr, s.bp).fee * BigInt(sel.length)
  const submit = async () => {
    if (await act('sell', sel, { cur, amt: String(pr) }, 'Лоты опубликованы')) {
      set({ sel: [] })
      next(0)
      nav(1)
    }
  }
  const { history, cost } = useMemo(() => {
    if (sell) return { history: [], cost: 0 }
    const times = Array.from({ length: 24 }, (_, i) => Date.now() - (23 - i) * 3600000)
    const history = times.map(() => 0)
    const prices = new Map<string, { at: number; v: number; mine: boolean }[]>()
    for (const it of all) prices.set(it.id, [])
    for (const h of s.hist)
      prices.get(h.nId)?.push({
        at: Date.parse(h.at),
        v: Number(h.pr) / unit(h.cur) / (h.cur === 'XTR' ? s.rate : 1),
        mine: h.buyer === s.u.id
      })
    let cost = 0
    for (const it of all) {
      const ls = prices.get(it.id)!.sort((a, b) => b.at - a.at)
      cost += ls.find(h => h.mine)?.v ?? 0
      let j = 0
      for (let i = 23; i >= 0; i--) {
        while (j < ls.length && ls[j].at > times[i]) j++
        history[i] += ls[j]?.v ?? fl(it.cId)
      }
    }
    return { history, cost }
  }, [s, st, sell])
  return (
    <section className="stack inventory">
      <div className="row between">
        <h1>{sell ? tr('Продать', 'Sell') : tr('Инвентарь', 'Inventory')}</h1>
        {!sell && (
          <button className="chip" onClick={() => open('receive')}>
            <ArrowDownToLine size={16} />
            Внести NFT
          </button>
        )}
      </div>
      {!sell && (
        <>
          <Glass cls="stack">
            <small>Оценка портфеля</small>
            <div className="row between big secret">
              <Money amt={Math.round(total * 1e9)} />
              <Chart mini line={history} times={history.map((_, i) => Date.now() - (23 - i) * 3600000)} />
            </div>
            <small className="secret">
              P&amp;L за 24 ч · {fmt(total - history[0])} TON　 Всего · {fmt(total - cost)} TON
            </small>
          </Glass>
          <div className="row scroll">
            {['Все', 'В кошельке', 'Выставлены', 'В обработке'].map((a, i) => (
              <button key={a} className={'chip ' + (idx === i ? 'active' : '')} onClick={() => pick(i)}>
                {a}
              </button>
            ))}
          </div>
        </>
      )}
      {sell && <h3>{['Выберите подарки', 'Цена за один подарок', 'Итог'][step]}</h3>}
      {sell && step > 0 && first ? (
        <>
          <div className="row">
            <img className="thumb" src={first.img} />
            {name(first.cId)} · {sel.length} шт.
          </div>
          {step === 1 && (
            <>
              <div className="row">
                {(['TON', 'XTR'] as const).map(v => (
                  <button
                    className={'chip ' + (v === cur ? 'active' : '')}
                    key={v}
                    onClick={() => {
                      choose(v)
                      edit('')
                    }}
                  >
                    {v === 'TON' ? v : 'Stars'}
                  </button>
                ))}
              </div>
              <input className="big" inputMode="decimal" value={a} placeholder="0" onChange={e => edit(e.target.value)} />
              <div className="row">
                {[1, 0.95, 1.05].map((m, i) => (
                  <button
                    key={m}
                    className="chip"
                    onClick={() => edit(fmt(fl(first.cId) * m * (cur === 'TON' ? 1 : s.rate), cur === 'TON' ? 4 : 0))}
                  >
                    {['Флор', '−5%', '+5%'][i]}
                  </button>
                ))}
              </div>
              <small>Рекомендация по первому NFT · {fmt(fl(first.cId))} TON</small>
              {s.items
                .filter(it => it.cId === first.cId && it.ls?.status === 'LISTED')
                .sort((a, b) => val(a, s) - val(b, s))
                .slice(0, 3)
                .map(it => (
                  <div className="line" key={it.id}>
                    {it.id}
                    <Money amt={it.ls!.pr} cur={it.ls!.cur} />
                  </div>
                ))}
            </>
          )}
          <div className="line">
            Сумма
            <Money amt={sum} cur={cur} />
          </div>
          <div className="line">
            Комиссия {s.bp / 100}%<Money amt={fee} cur={cur} />
          </div>
          <div className="line">
            Вы получите
            <Money amt={sum - fee} cur={cur} />
          </div>
          {step === 2 ? (
            <Swipe label="Свайп для продажи" cb={submit} />
          ) : (
            <button className="btn" disabled={!pr} onClick={() => next(2)}>
              Продолжить
            </button>
          )}
          <button onClick={() => next(step - 1)}>Назад</button>
        </>
      ) : (
        <>
          {!items.length && (
            <Empty
              duck={sell ? 'sell' : 'utya'}
              title={sell ? tr('Нет подарков для продажи', 'Nothing to sell') : tr('Нет подарков', 'No gifts')}
              hint={
                sell
                  ? tr('Можно продать свободные подарки из инвентаря.', 'Only available inventory gifts can be sold.')
                  : idx
                    ? tr('Выберите другой раздел инвентаря.', 'Try another inventory filter.')
                    : tr(
                        'Внесите подарок из Telegram или выберите его на маркете.',
                        'Deposit a Telegram gift or pick one on the market.'
                      )
              }
              action={idx ? tr('Показать все', 'Show all') : tr('В маркет', 'Browse market')}
              cb={() => (idx ? pick(0) : nav(0))}
            />
          )}
          <Cards>
            {items.map(it => (
              <NCard
                key={it.id}
                p={p}
                it={it}
                action={
                  <div className="own">
                    {sell ? (
                      <button
                        className={'btn ' + (sel.includes(it.id) ? '' : 'alt')}
                        onClick={() => set({ sel: sel.includes(it.id) ? sel.filter(v => v !== it.id) : [...sel, it.id] })}
                      >
                        {sel.includes(it.id) ? <Check /> : 'Выбрать'}
                      </button>
                    ) : it.ls ? (
                      <button className="btn alt" onClick={() => open('detail', it.id)}>
                        Мой лот <Money amt={it.ls.pr} cur={it.ls.cur} />
                      </button>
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
                      </>
                    )}
                    {!sell && <WdBtn it={it} free={s.freeWd} />}
                  </div>
                }
              />
            ))}
          </Cards>
          {sell && items.length > 0 && (
            <button className="btn" disabled={!sel.length} onClick={() => next(1)}>
              Продолжить · {sel.length}
            </button>
          )}
        </>
      )}
    </section>
  )
})
export const Activity = memo(({ p }: { p: Props }) => {
  useMS(s => s.lng)
  const { s } = p,
    [k, pick] = useState(''),
    [id, detail] = useState('')
  const index = useMemo(() => {
    const items = new Map(s.items.map(it => [it.id, it]))
    for (const it of s.items) if (it.ls) items.set(it.ls.id, it)
    return {
      items,
      history: new Map(s.hist.map(h => [h.id, h.nId])),
      deposits: new Map([...(s.cash ?? []), ...s.dep].map(d => [d.id, d])),
      withdrawals: new Map(s.wd.map(w => [w.id, w]))
    }
  }, [s.items, s.hist, s.cash, s.dep, s.wd])
  const labels: Record<string, string> = {
    buy: 'Покупка',
    sold: 'Продажа',
    sell: 'Листинг',
    wd: 'Вывод NFT',
    dep: 'Пополнение',
    cash: 'Вывод TON',
    cancel: 'Снятие',
    cart: 'Корзина',
    counter: 'Встречная цена',
    reject: 'Торг закрыт',
    offer: 'Предложение',
    reprice: 'Новая цена'
  }
  const rows = [
    ...s.ops.filter(v => v.op in labels),
    ...s.hist
      .filter(v => v.buyer === s.u.id && !s.ops.some(o => o.op === 'buy' && o.body.ids[0] === v.id))
      .map(v => ({ id: 'b-' + v.id, op: 'buy', at: v.at, body: { ids: [v.nId], amt: v.pr, cur: v.cur } })),
    ...s.hist
      .filter(v => v.seller === s.u.id)
      .map(v => ({ id: v.id, op: 'sold', at: v.at, body: { ids: [v.nId], amt: v.pr, cur: v.cur } }))
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .filter(v => !k || v.op === k)
  const date = (d: string) => new Date(d).toLocaleDateString('ru')
  return (
    <section className="stack">
      <h1>{tr('Активность', 'Activity')}</h1>
      <button className="line" onClick={() => open('stream')}>
        Лента рынка
        <ChevronRight />
      </button>
      {s.off.map(b => {
        const it = s.items.find(v => v.ls?.id === b.lId)
        return (
          it && (
            <button key={b.revId} className="line" onClick={() => open('detail', it.id)}>
              {b.counter ? 'Встречная цена' : 'Торг'} · {it.id}
              <Money amt={b.pr} cur={b.cur} />
            </button>
          )
        )
      })}
      <div className="row scroll">
        {['', ...Object.keys(labels)].map(a => (
          <button key={a} className={'chip ' + (k === a ? 'active' : '')} onClick={() => pick(a)}>
            {labels[a] ?? 'Все'}
          </button>
        ))}
      </div>
      {!rows.length && (
        <Empty
          duck="events"
          title={tr('Событий пока нет', 'No activity yet')}
          hint={tr('Здесь появятся ваши сделки и переводы.', 'Your trades and transfers will appear here.')}
          action={k ? tr('Все события', 'All events') : tr('В маркет', 'Browse market')}
          cb={() => (k ? pick('') : nav(0))}
        />
      )}
      {rows.map((v, i) => {
        const dep = index.deposits.get(v.id),
          wd = index.withdrawals.get(v.id),
          key = v.body.ids[0],
          it = index.items.get(key) ?? index.items.get(index.history.get(key) ?? '')
        const pending = (dep && !dep.hash) || (wd && wd.status !== 'WITHDRAWN'),
          bad = wd && ['REFUNDED', 'REVIEW', 'EXPIRED', 'FAILED'].includes(wd.status)
        return (
          <div key={v.id}>
            {(!i || date(rows[i - 1].at) !== date(v.at)) && <small>{date(v.at)}</small>}
            <button className="line" onClick={() => detail(id === v.id ? '' : v.id)}>
              {it ? <img className="avatar" loading="lazy" decoding="async" src={it.img} /> : <Box />}
              <div className="mr-auto text-left">
                {labels[v.op]}
                <br />
                <small>{new Date(v.at).toLocaleTimeString('ru')}</small>
              </div>
              {v.body.amt && <Money amt={v.body.amt} cur={v.body.cur} />}
              <span className={'tag ' + (bad ? 'down' : pending ? '' : 'up')}>
                {bad ? 'Ошибка' : pending ? 'В ожидании' : 'Успешно'}
              </span>
            </button>
            {id === v.id && (
              <div className="stack break-all">
                <small>
                  {v.id} · {wd?.status ?? v.body.ids.join(', ')}
                </small>
                {dep?.hash && v.body.cur === 'TON' && (
                  <a href={'https://tonviewer.com/transaction/' + dep.hash}>{dep.hash}</a>
                )}
                {wd && it && <button onClick={() => open('wd', it.id)}>Статус</button>}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
})
