import { useState, useEffect, useRef, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CaretDoubleRight } from './icons'
import { DOC_REV, READ_MS } from '@/idx'
import { accept, gate, q, err, hpt } from './data'
import { done } from './boot'
import { BSheet, Swipe } from './ui'
const load = async (file: string) => {
  const res = await fetch('/' + file + '.html?v=' + DOC_REV)
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html').querySelector('article')
  const parts = Array.from(doc?.querySelectorAll('h2,p') ?? [], v => ({ title: v.tagName === 'H2', text: v.textContent }))
  if (!res.ok || doc?.getAttribute('data-rev') !== DOC_REV || !parts.length) throw Error('Не удалось загрузить документы')
  return { title: doc.querySelector('h1')!.textContent, parts }
}
const docs = {
  queryKey: ['docs', DOC_REV],
  queryFn: () => Promise.all([load('terms'), load('privacy')]),
  staleTime: Infinity
}
type Doc = Awaited<ReturnType<typeof load>>
const Text = ({ doc }: { doc: Doc }) => (
  <article className="law">
    {doc.parts.map(({ title, text }, i) => (title ? <h3 key={i}>{text}</h3> : <p key={i}>{text}</p>))}
  </article>
)
const Retry = ({ e, cb }: { e: Error; cb: () => void }) => (
  <div className="banner">
    {e.message}
    <button onClick={cb}>Повторить</button>
  </div>
)
export const Law = ({ privacy }: { privacy: boolean }) => {
  const { data, error, refetch } = useQuery(docs)
  const doc = data?.[privacy ? 1 : 0]
  return (
    <BSheet full title={doc?.title ?? 'Документы'}>
      {doc ? <Text doc={doc} /> : error ? <Retry e={error} cb={refetch} /> : <div className="skeleton" />}
    </BSheet>
  )
}
const Read = ({ data }: { data: Doc[] }) => {
  const [left, set] = useState(READ_MS / 1000),
    [busy, wait] = useState(false),
    [idx, pick] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    done()
    let start = 0,
      elapsed = 0
    const tick = () => {
      const remain = Math.max(0, READ_MS - elapsed - (start ? performance.now() - start : 0))
      set(Math.ceil(remain / 1000))
      if (!remain) clearInterval(tm)
    }
    const change = () => {
      if (start) elapsed += performance.now() - start
      start = document.hidden ? 0 : performance.now()
      tick()
    }
    const tm = window.setInterval(tick, 100)
    const delay = setTimeout(() => {
      change()
      document.addEventListener('visibilitychange', change)
    }, 260)
    return () => {
      clearTimeout(delay)
      clearInterval(tm)
      document.removeEventListener('visibilitychange', change)
    }
  }, [])
  const submit = async () => {
    if (left || busy) return
    wait(true)
    try {
      if (!(await accept())) throw Error('Не удалось сохранить согласие')
      hpt('success')
      q.setQueryData(['gate'], true)
    } catch (e) {
      err(e)
      wait(false)
    }
  }
  return (
    <section className="consent">
      <div className="mark">
        <img width="44" height="25" src="/logo.svg" alt="" />
        DOTA MARKET
      </div>
      <h1>Перед входом</h1>
      <div className="doc-tabs">
        {data.map((v, i) => (
          <button
            key={i}
            aria-pressed={idx === i}
            onClick={() => {
              pick(i)
              ref.current?.scrollTo(0, 0)
            }}
          >
            {i ? 'Конфиденциальность' : 'Условия'}
          </button>
        ))}
      </div>
      <div className="reading" tabIndex={0} ref={ref}>
        <h2>{data[idx].title}</h2>
        <Text doc={data[idx]} />
        <button
          className="line"
          onClick={() => {
            pick(1 - idx)
            ref.current?.scrollTo(0, 0)
          }}
        >
          {data[1 - idx].title}
          <ArrowRight size={18} />
        </button>
      </div>
      <footer>
        <p>Свайпом я принимаю условия пользования и&nbsp;политику конфиденциальности.</p>
        <Swipe cb={submit} disabled={left > 0 || busy} label="Свайп вправо, чтобы принять документы и войти">
          <span className="track" style={{ width: (1 - (left * 1000) / READ_MS) * 100 + '%' }} />
          <b>{busy ? 'Сохраняем…' : 'Свайп вправо'}</b>
          <span className="target" role="timer">
            {left > 0 ? left + ' с' : <CaretDoubleRight size={22} />}
          </span>
        </Swipe>
      </footer>
    </section>
  )
}
export const Gate = ({ children }: { children: ReactNode }) => {
  const auth = useQuery({ queryKey: ['gate'], queryFn: gate, staleTime: Infinity, retry: false })
  const d = useQuery({ ...docs, enabled: auth.data === false })
  const e = auth.error ?? d.error
  useEffect(() => {
    if (e) done()
  }, [e])
  if (auth.data) return <>{children}</>
  if (e)
    return (
      <div className="consent">
        <Retry e={e} cb={auth.error ? auth.refetch : d.refetch} />
      </div>
    )
  return d.data && auth.data === false ? (
    <Read data={d.data} />
  ) : (
    <div className="consent" role="status">
      Загрузка…
    </div>
  )
}
