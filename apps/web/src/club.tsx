import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Trophy, Diamond, Star, Crown, Target, Stack, Handshake, Check, Copy } from './icons'
import { toast } from '@yusufceng1z/ding-react'
import type { Member } from '@/idx'
import { api, err, refresh, fmt, demo, type Props } from './data'
import { BSheet } from './ui'
const badges = [
  ['Founder', 'Первые 100 участников', Crown],
  ['Early Bird', 'Первые 1 000 участников', Star],
  ['Collector', '50 NFT в коллекции', Stack],
  ['Trader', '100 сделок', Handshake],
  ['Whale', 'Оборот от 1 000 TON', Trophy],
  ['Diamond Hands', '90 дней владения', Diamond],
  ['Sniper', 'Покупка ниже флора на 15%', Target]
] as const
export const clubId = (id: number) => 'DM #' + String(id).padStart(5, '0')
export const Club = ({ p: { s }, id }: { p: Props; id: string }) => {
  const own = !id || id === String(s.u.dId),
    n = own ? s.u.dId : Number(id)
  const items = s.items.filter(v => v.ownerId === s.u.id && v.status !== 'PENDING')
  const [selected, pick] = useState((s.u.showcase ?? []).filter(v => items.some(it => it.id === v)))
  const [pub, toggle] = useState(!!s.u.pub),
    [busy, wait] = useState(false)
  const {
    data: u,
    isError,
    refetch
  } = useQuery({
    queryKey: ['member', n],
    retry: false,
    gcTime: 0,
    queryFn: async (): Promise<Member> => {
      if (demo && own)
        return {
          dId: 1,
          name: s.u.name,
          at: s.u.at,
          count: items.length,
          volume: 0,
          trades: 0,
          sniper: false,
          diamond: false,
          gifts: []
        }
      return api('member/' + n)
    }
  })
  const save = async () => {
    wait(true)
    try {
      if (import.meta.env.DEV && demo) {
        const d = (await import('./demo')).read()
        d.u.pub = pub
        d.u.showcase = selected
        localStorage.dm = JSON.stringify(d)
      } else await api('showcase', { pub, showcase: selected })
      await refresh()
      await refetch()
      toast.success('Витрина сохранена')
    } catch (e) {
      err(e)
    } finally {
      wait(false)
    }
  }
  if (!u)
    return (
      <BSheet title="Dota ID">
        {isError ? (
          <button className="line" onClick={() => refetch()}>
            Профиль недоступен · Повторить
          </button>
        ) : (
          <div className="skeleton" />
        )}
      </BSheet>
    )
  const on = [u.dId <= 100, u.dId <= 1000, u.count >= 50, u.trades >= 100, u.volume >= 1000, u.diamond, u.sniper]
  const xp = u.count + 2 * u.trades
  return (
    <BSheet title="Dota ID">
      <div className="club-id">
        <span className="ring">{own && s.u.photo ? <img src={s.u.photo} alt="" /> : u.name.slice(0, 1)}</span>
        <div>
          <h2>{u.name}</h2>
          <small>
            {clubId(u.dId)} · с {new Date(u.at).toLocaleDateString('ru')}
          </small>
        </div>
      </div>
      <div className="row between">
        <strong>Уровень {1 + Math.floor(xp / 25)}</strong>
        <small>{xp % 25} / 25</small>
      </div>
      <progress max={25} value={xp % 25} />
      <small>1 балл за NFT в инвентаре, 2 за сделку</small>
      <div className="club-stats">
        <b>
          {u.count}
          <small>NFT</small>
        </b>
        <b>
          {u.trades}
          <small>Сделки</small>
        </b>
        <b className={own ? 'secret' : ''}>
          {fmt(u.volume)}
          <small>Оборот TON</small>
        </b>
      </div>
      <h3>Достижения</h3>
      <div className="badges">
        {badges.map(([label, desc, Icon], i) => (
          <div key={label} data-on={on[i]}>
            <Icon size={24} weight={on[i] ? 'fill' : 'duotone'} />
            <div>
              <b>{label}</b>
              <small>{desc}</small>
            </div>
            {on[i] && <Check size={16} />}
          </div>
        ))}
      </div>
      <h3>Витрина</h3>
      {own ? (
        <>
          <small>Выберите до шести подарков</small>
          <div className="showcase">
            {items.map(it => (
              <button
                key={it.id}
                aria-pressed={selected.includes(it.id)}
                disabled={selected.length >= 6 && !selected.includes(it.id)}
                onClick={() => pick(selected.includes(it.id) ? selected.filter(v => v !== it.id) : [...selected, it.id])}
              >
                <img src={it.img} alt={it.id} loading="lazy" />
                <small>#{it.id.split('-')[1]}</small>
              </button>
            ))}
          </div>
          <button className="pref-row" role="switch" aria-checked={pub} onClick={() => toggle(!pub)}>
            Публичный профиль
            <span className="knob" />
          </button>
          <small>По ссылке пользователям маркета будут видны имя, дата регистрации, статистика, достижения и витрина.</small>
          <button className="btn" disabled={busy} onClick={save}>
            Сохранить
          </button>
          {s.u.pub && pub && s.bot && (
            <button
              className="btn alt"
              onClick={() =>
                navigator.clipboard
                  .writeText('https://t.me/' + s.bot + '?startapp=dm_' + u.dId)
                  .then(() => toast.success('Ссылка скопирована'))
                  .catch(err)
              }
            >
              <Copy size={17} />
              Скопировать ссылку
            </button>
          )}
        </>
      ) : (
        <div className="showcase">
          {u.gifts.map(it => (
            <a key={it.id} href={'https://t.me/nft/' + encodeURIComponent(it.id)} target="_blank" rel="noreferrer">
              <img src={it.img} alt={it.id} />
              <small>{it.id}</small>
            </a>
          ))}
        </div>
      )}
    </BSheet>
  )
}
