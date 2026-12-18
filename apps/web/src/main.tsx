import { useQuotes, stamp } from './quotes'
import { Snow } from './snow'
import { Gate, Law } from './legal'
import { useBoot } from './boot'
import { memo, useEffect, useRef, useState, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { TonConnectUIProvider } from '@tonconnect/ui-react'
import { Toaster } from '@yusufceng1z/ding-react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Plus, RotateCw, ChevronRight } from 'lucide-react'
import { liveToken, useMS, q, tg, demo, refresh, snap, stats, open, name, fmt, hpt, nav, tr, type St } from './data'
import { Money, BSheet, Sticker } from './ui'
import { WalletBtn, Acc, Funds, Inventory, Activity, useProof } from './acc'
import { NBar } from './nav'
import { Mkt, NCard } from './mkt'
import { ChatGate } from './chat'
import { Detail } from './detail'
import { Adm } from './adm'
import '@fontsource-variable/inter'
import './app.css'
const Logo = memo(() => {
  const snow = useMS(s => s.snow)
  const reduce = useMS(s => s.still)
  const [fallback, fail] = useState(
    () => tg.platform === 'ios' || /iPad|iPhone|iPod|Version\/.*Safari/.test(navigator.userAgent)
  )
  const ref = useRef<HTMLVideoElement>(null)
  const still = '/dm-still.webp'
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const play = () => {
      if (document.hidden) el.pause()
      else
        void el.play().catch(() => {
          if (ref.current === el && !document.hidden) fail(true)
        })
    }
    play()
    document.addEventListener('visibilitychange', play)
    return () => document.removeEventListener('visibilitychange', play)
  }, [snow, reduce, fallback])
  if (!snow || reduce || fallback) return <img className="dm" alt="" src={snow && !reduce ? '/dm-snow.webp' : still} />
  return (
    <video
      className="dm"
      ref={ref}
      aria-hidden="true"
      src="/dm-snow.webm"
      poster={still}
      autoPlay
      loop
      muted
      playsInline
      disablePictureInPicture
      onError={() => fail(true)}
    />
  )
})
const Ticker = memo(({ st }: { st: St }) => (
  <div className="ticker">
    <div>
      {[0, 1].map(i => (
        <div key={i} className="tape">
          {st
            .filter(v => v.market.length)
            .slice(0, 12)
            .map(v => (
              <span className="row" key={v.cId}>
                <img src={v.img} />
                {name(v.cId)}
                <b>{fmt(v.market.at(-1)!.v)} TON</b>
                <small>{stamp(v.market.at(-1)!.at)}</small>
              </span>
            ))}
        </div>
      ))}
    </div>
  </div>
))
const App = () => {
  const { tab, dir, sheet, id } = useMS(),
    [el, ref] = useState<HTMLElement | null>(null),
    [hide, fade] = useState(false),
    [scroll, glass] = useState(false),
    reduce = useMS(s => s.still)
  const pos = useRef([0, 0, 0, 0, 0, 0]),
    delta = useRef(0),
    tm = useRef(0),
    start = useRef(0)
  const {
    data: s,
    error,
    isFetching
  } = useQuery({ queryKey: ['snap'], queryFn: snap, refetchInterval: demo ? false : 15000 })
  const { rows, usd, offline } = useQuotes()
  const p = useMemo(() => (s ? { s: usd ? { ...s, usd } : s, st: stats(s, rows), offline } : null), [s, rows, usd, offline])
  useBoot(!!s, !!error)
  useProof()
  useEffect(() => {
    if (demo) return
    let ws: WebSocket,
      stop = false
    let timer = 0,
      retry = 0,
      wait = 1200
    const connect = () => {
      if (stop) return
      ws = new WebSocket(location.origin.replace('http', 'ws') + '/live')
      ws.onopen = () => {
        const token = liveToken()
        if (!token) return ws.close()
        ws.send(token)
      }
      ws.onmessage = () => {
        wait = 1200
        if (!timer)
          timer = window.setTimeout(() => {
            timer = 0
            refresh()
          }, 1500)
      }
      ws.onclose = () => {
        if (stop) return
        retry = window.setTimeout(connect, wait + Math.random() * 500)
        wait = Math.min(30000, wait * 2)
      }
    }
    connect()
    return () => {
      clearTimeout(timer)
      clearTimeout(retry)
      stop = true
      ws.close()
    }
  }, [])
  useEffect(() => {
    delta.current = 0
    fade(false)
    glass(pos.current[tab] > 8)
    if (el) el.scrollTop = pos.current[tab]
    return () => clearTimeout(tm.current)
  }, [tab, el])
  useEffect(() => {
    let last = performance.now(),
      slow = 0,
      n = 0
    const frame = (t: number) => {
      if (t - last > 26) slow++
      last = t
      if (++n < 180) handle = requestAnimationFrame(frame)
      else if (slow > 45) document.body.classList.add('lite')
    }
    let handle = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(handle)
  }, [])
  if (!s || !p)
    return (
      <section className="stack">
        {error ? (
          <div className="banner">
            {error.message}
            <button onClick={() => refresh()}>Повторить</button>
          </div>
        ) : (
          <div className="owned">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="skeleton" />
            ))}
          </div>
        )}
      </section>
    )
  const { st } = p,
    it = s.items.find(v => v.id === id)
  return (
    <div
      className="app"
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        const el = e.target as Element
        if (!el.closest('.swipe') && el.closest('button:enabled,.nav,a.btn')) hpt()
      }}
      onPointerMove={e => {
        if (!reduce && !document.body.classList.contains('rolling')) {
          const v = (e.target as Element).closest<HTMLElement>('.card,.l3')
          v?.style.setProperty('--shine', ((e.clientX - v.getBoundingClientRect().left) / v.clientWidth - 0.5) * 24 + 'px')
        }
      }}
    >
      <svg width="0" height="0" className="absolute">
        <filter id="liquid">
          <feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <header className={scroll ? 'glass l2' : ''}>
        <div className="bar row">
          <Logo />
          <span className="brand">DOTA MARKET</span>
          <button className="balance" onClick={() => open('dep')} aria-label="Пополнить">
            <Money coin amt={s.bal.TON} />
            <Plus size={15} />
          </button>
          <WalletBtn p={p} />
        </div>
      </header>
      <main
        ref={ref}
        onTouchStart={e => {
          start.current = e.currentTarget.scrollTop ? 0 : e.touches[0].clientY
        }}
        onTouchEnd={e => {
          if (start.current && e.changedTouches[0].clientY - start.current > 85) refresh()
        }}
        onScroll={e => {
          const y = Math.max(
            0,
            Math.min(e.currentTarget.scrollTop, e.currentTarget.scrollHeight - e.currentTarget.clientHeight)
          )
          const dy = y - pos.current[tab]
          if (!dy) return
          delta.current = dy * delta.current < 0 ? dy : delta.current + dy
          glass(y > 8)
          if (y < 32 || delta.current <= -6) fade(false)
          else if (delta.current >= 16) fade(true)
          pos.current[tab] = y
          clearTimeout(tm.current)
          tm.current = window.setTimeout(() => {
            delta.current = 0
            fade(false)
          }, 700)
        }}
      >
        {error && (
          <div className="banner">
            {error.message}
            <button onClick={() => refresh()}>Повторить</button>
          </div>
        )}
        {isFetching && <RotateCw size={16} className="spin" />}
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={tab}
            initial={{ opacity: 0, x: reduce ? 0 : dir * 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: reduce ? 0 : -dir * 12 }}
            transition={{ duration: 0.2 }}
          >
            {tab === 0 ? (
              <>
                <Ticker st={st} />
                <div className="wrap">
                  <Mkt p={p} el={el} />
                </div>
              </>
            ) : tab === 1 || tab === 2 ? (
              <Inventory p={p} sell={tab === 2} />
            ) : tab === 3 ? (
              <Activity p={p} />
            ) : tab === 5 ? (
              <section className="stack">
                <h1>{tr('Главная', 'Home')}</h1>
                <div className="glass stack">
                  <small>{tr('Баланс', 'Balance')}</small>
                  <div className="row big">
                    <Money coin amt={s.bal.TON} />
                    <Money coin amt={s.bal.XTR} cur="XTR" />
                  </div>
                  <div className="row">
                    <button className="btn" onClick={() => open('dep')}>
                      {tr('Пополнить', 'Deposit')}
                    </button>
                    <button className="btn alt" onClick={() => nav(1)}>
                      {tr('Инвентарь', 'Inventory')} · {s.items.filter(v => v.ownerId === s.u.id).length}
                    </button>
                  </div>
                </div>
                <button className="line" onClick={() => nav(0)}>
                  <h2>{tr('Новые лоты', 'Latest listings')}</h2>
                  <ChevronRight />
                </button>
                <div className="owned">
                  {s.items
                    .filter(v => v.ls?.status === 'LISTED')
                    .sort((a, b) => Date.parse(b.ls!.at) - Date.parse(a.ls!.at))
                    .slice(0, 6)
                    .map(it => (
                      <NCard key={it.id} it={it} p={p} />
                    ))}
                </div>
                {!s.items.some(it => it.ls?.status === 'LISTED') && (
                  <div className="quiet">
                    <Sticker id="home" small />
                    <p>{tr('Пока нет лотов', 'No listings yet')}</p>
                  </div>
                )}
              </section>
            ) : (
              <Acc p={p} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      <NBar
        hide={hide}
        u={s.u}
        badges={[
          0,
          s.wd.filter(v => ['SENDING', 'QUEUED'].includes(v.status)).length,
          0,
          s.ops.filter(v => Date.parse(v.at) > Date.now() - 600000).length,
          0
        ]}
      />
      <AnimatePresence mode="wait">
        {it && ['detail', 'buy', 'offer', 'wd', 'peek', 'reprice'].includes(sheet) && (
          <Detail sheet={sheet} key={sheet} it={it} p={p} />
        )}
        {['dep', 'cash', 'wallet'].includes(sheet) && <Funds sheet={sheet} key={sheet} p={p} />}
        {sheet === 'wd' && !it && s.wd.some(v => v.nId === id && v.status === 'WITHDRAWN') && (
          <BSheet key={sheet} title="Готово">
            <progress max={4} value={4} />
            <p>Подарок отправлен в Telegram.</p>
          </BSheet>
        )}
        {(sheet === 'terms' || sheet === 'privacy') && <Law key={sheet} privacy={sheet === 'privacy'} />}
        {sheet === 'more' && (
          <BSheet key={sheet} title={tr('Другое', 'More')}>
            <div className="actions">
              <button className="line" onClick={() => nav(2)}>
                <span className="row">
                  <i className="repo shop" aria-hidden />
                  {tr('Продать', 'Sell')}
                </span>
                <ChevronRight />
              </button>
              <button className="line" onClick={() => nav(3)}>
                <span className="row">
                  <i className="repo activity" aria-hidden />
                  {tr('Активность', 'Activity')}
                </span>
                <ChevronRight />
              </button>
            </div>
          </BSheet>
        )}
        {sheet === 'receive' && (
          <BSheet key={sheet} title="Внести NFT">
            {demo ? (
              <p>Для передачи подарка откройте маркет в Telegram.</p>
            ) : (
              <ChatGate vault={s.vault}>
                <p>Передайте коллекционный подарок со своего аккаунта на @{s.vault}. Проверьте имя получателя в Telegram.</p>
                <p>
                  Отправляйте только NFT. Обычные подарки автоматически обмениваются на Stars для хранилища. Отменить обмен
                  нельзя.
                </p>
                <a className="btn" href={'https://t.me/' + s.vault}>
                  Открыть аккаунт
                </a>
              </ChatGate>
            )}
          </BSheet>
        )}
        {sheet === 'adm' && s.adm && <Adm key={sheet} p={p} />}
      </AnimatePresence>
    </div>
  )
}
if (!demo) {
  tg.ready()
  tg.expand()
  if (tg.isVersionAtLeast('6.1')) {
    tg.setBackgroundColor('#08080a')
    tg.setHeaderColor('#08080a')
  }
  if (tg.isVersionAtLeast('7.10')) tg.setBottomBarColor('#08080a')
}
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <QueryClientProvider client={q}>
      <Snow />
      <Gate>
        <TonConnectUIProvider manifestUrl={location.origin + '/tonconnect-manifest.json'}>
          <App />
        </TonConnectUIProvider>
      </Gate>
      <Toaster position="top-center" theme="dark" />
    </QueryClientProvider>
  </MotionConfig>
)
