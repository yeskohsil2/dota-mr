import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { type Cmd } from '@/idx'
import { api, act, type Props } from './data'
import { BSheet, Money } from './ui'
type Audit = {
  cash: { id: string; address: string; amt: string }[]
  users: number
  orders: { id: string; uId: string; op: string; body: Cmd }[]
  wd: { id: string; status: string }[]
  ledger: { cur: string; _sum: { amt: string } }[]
  entries: { id: string; oId: string; cur: string; amt: string; uId: string }[]
}
export const Adm = ({ p }: { p: Props }) => {
  const [bp, edit] = useState(String(p.s.bp / 100)),
    [hash, tx] = useState('')
  const { data: d, refetch } = useQuery({ queryKey: ['adm'], queryFn: () => api<Audit>('adm') })
  return (
    <BSheet full title="Управление">
      <h3>Пользователи · {d?.users}</h3>
      <div className="row">
        Комиссия %<input type="number" value={bp} onChange={e => edit(e.target.value)} />
        <button onClick={() => act('fee', ['main'], { bp: Math.round(Number(bp) * 100) }, 'Сохранено')}>Сохранить</button>
      </div>
      <h3>Лоты</h3>
      {p.s.items.map(
        v =>
          v.ls && (
            <button className="line" key={v.id} onClick={() => act('freeze', [v.ls!.id])}>
              {v.id}
              <small>{v.ls.status === 'FROZEN' ? 'Разморозить' : 'Заморозить'}</small>
            </button>
          )
      )}
      <h3>Выводы TON</h3>
      <input placeholder="Хэш отправленной транзакции" value={hash} onChange={e => tx(e.target.value)} />
      {d?.cash.map(v => (
        <div key={v.id} className="stack break-all">
          {v.address}
          <Money amt={v.amt} />
          <button
            className="btn"
            onClick={async () => {
              if (await act('settle', [v.id], { hash })) refetch()
            }}
          >
            Отметить перевод
          </button>
        </div>
      ))}
      <h3>Выводы NFT</h3>
      {d?.wd.map(v => (
        <button key={v.id} className="line break-all" disabled={v.status !== 'PAID'} onClick={() => act('retry', [v.id])}>
          {v.id} · {v.status}
        </button>
      ))}
      <h3>Суммы проводок</h3>
      {d?.ledger.map(v => (
        <div key={v.cur}>
          {v.cur} · {v._sum.amt}
        </div>
      ))}
      {d?.entries.map(v => (
        <small key={v.id}>
          {v.oId} · {v.uId} · {v.amt} {v.cur}
        </small>
      ))}
      <h3>Журнал</h3>
      {d?.orders.map(v => (
        <small key={v.id}>
          {v.id} · {v.uId} · {v.op}
        </small>
      ))}
    </BSheet>
  )
}
