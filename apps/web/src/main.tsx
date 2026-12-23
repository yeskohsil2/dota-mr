import { IconContext } from '@phosphor-icons/react/dist/lib/context'
import { Island, Studio } from './studio'
import { Club } from './club'
import { Desk, Stream, Tools } from './desk'
import { Cart, Sniper, Reply } from './orders'
import { arm } from './hub'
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
import { Tag, Pulse, Plus, ArrowClockwise, CaretRight } from './icons'
import { api, liveToken, useMS, q, tg, demo, refresh, snap, stats, open, name, fmt, hpt, nav, tr, type St } from './data'
import { Money, BSheet } from './ui'
import { WalletBtn, Acc, Funds, Inventory, Activity, useProof } from './acc'
import { NBar } from './nav'
import { Home, RadarSheet } from './home'
import { Mkt, Cards } from './mkt'
import { ChatGate } from './chat'
import { Detail } from './detail'
import { Adm } from './adm'
import '@fontsource-variable/inter'
import './app.css'
import './v2.css'
const Logo = memo(() => {
  const snow = useMS(s => s.snow)
  return (
    <span className="dm" aria-hidden="true">
      {snow && <i />}
    </span>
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
  useMS(s => s.lng)
  const tab = useMS(s => s.tab),
    dir = useMS(s => s.dir),
    sheet = useMS(s => s.sheet),
    id = useMS(s => s.id),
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
  const { rows, usd, offline } = useQuotes(demo ? undefined : api)
  const computed = useMemo(
    () => (s ? stats(s, rows) : []),
    [s?.items, s?.hist, s?.rate, rows, Math.floor(Date.now() / 60000)]
  )
  const p = useMemo(() => (s ? { s: usd ? { ...s, usd } : s, st: computed, offline } : null), [s, computed, usd, offline])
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
      ws.onmessage = e => {
        if (e.data === 'quotes') return void q.invalidateQueries({ queryKey: ['quotes'] })
        wait = 1200
        if (!timer && !document.hidden)
          timer = window.setTimeout(() => {
            timer = 0
            refresh()
            void q.invalidateQueries({ queryKey: ['floors'] })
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
    let samples = 6,
      last = performance.now(),
      slow = 0,
      fast = 0,
      n = 0
    const frame = (t: number) => {
      const dt = t - last
      if (dt > 0 && dt < 13 && ++fast === 12) document.body.classList.add('fast')
      if (dt > (fast >= 12 ? 16 : 26)) slow++
      last = t
      if (++n === 36) {
        if (slow >= 10) document.body.classList.add('lite')
        n = slow = 0
        if (--samples === 0) return
      }
      handle = requestAnimationFrame(frame)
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
          <Cards>
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="skeleton" />
            ))}
          </Cards>
        )}
      </section>
    )
  const { st } = p,
    it = sheet && id ? s.items.find(v => v.id === id) : undefined
  return (
    <div
      className="app"
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        arm()
        const el = e.target as Element
        if (!el.closest('.swipe') && el.closest('button:enabled,.nav,a.btn,.speeds label')) hpt()
      }}
      onPointerMove={e => {
        if (!reduce && !document.body.classList.contains('rolling')) {
          const v = (e.target as Element).closest<HTMLElement>('.card,.l3')
          if (v) {
            const r = v.getBoundingClientRect(),
              x = (e.clientX - r.left) / r.width - 0.5
            v.style.setProperty('--shine', x * 24 + 'px')
            if (v.classList.contains('card')) {
              v.style.setProperty('--tilt-x', (0.5 - (e.clientY - r.top) / r.height) * 9 + 'deg')
              v.style.setProperty('--tilt-y', x * 10 + 'deg')
            }
          }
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
            <span className="secret row">
              <Money coin amt={s.bal.TON} />
            </span>
            <Plus size={15} />
          </button>
          <WalletBtn p={p} />
        </div>
      </header>
      <Island p={p} />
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
          if (scroll !== y > 8) glass(y > 8)
          if (y < 32 || delta.current <= -6) {
            if (hide) fade(false)
          } else if (!hide && delta.current >= 16) fade(true)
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
        {isFetching && <ArrowClockwise size={16} className="spin" />}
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
              <Home p={p} />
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
        {sheet === 'club' && <Club key={sheet} p={p} id={id} />}
        {sheet === 'studio' && <Studio key={sheet} />}
        {sheet === 'bids' && (
          <BSheet key={sheet} title="Торг">
            {s.off.map(v => {
              const it = s.items.find(it => it.ls?.id === v.lId)
              return (
                it && (
                  <button className="line" key={v.revId} onClick={() => open('detail', it.id)}>
                    <img className="avatar" src={it.img} />
                    <span>
                      {it.id}
                      <br />
                      <small>{v.counter ? 'Встречная цена' : v.uId === s.u.id ? 'Ваша ставка' : 'Входящая ставка'}</small>
                    </span>
                    <Money cur={v.cur} amt={v.pr} />
                  </button>
                )
              )
            })}
            {!s.off.length && <p>Ставок пока нет. В карточке лота нажмите «Предложить цену». Ставка действует 15 минут.</p>}
            <button className="btn" onClick={() => nav(0)}>
              В маркет
            </button>
          </BSheet>
        )}
        {sheet === 'cart' && <Cart key={sheet} p={p} />}
        {sheet === 'stream' && <Stream key={sheet} p={p} full />}
        {sheet === 'sniper' && <Sniper key={sheet} p={p} id={id} />}
        {['pair', 'seen'].includes(sheet) && <Desk key={sheet} p={p} sheet={sheet} />}
        {['counter', 'accept'].includes(sheet) && <Reply key={sheet} p={p} sheet={sheet} id={id} />}
        {sheet === 'radar' && <RadarSheet key={sheet} p={p} />}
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
            <Tools />
            <button className="line" onClick={() => open('stream')}>
              Лента рынка
              <CaretRight />
            </button>
            <button className="line" onClick={() => open('club', '')}>
              Dota ID
              <CaretRight />
            </button>
            <div className="actions">
              <button className="line" onClick={() => nav(2)}>
                <span className="row">
                  <Tag weight="duotone" />
                  {tr('Продать', 'Sell')}
                </span>
                <CaretRight />
              </button>
              <button className="line" onClick={() => nav(3)}>
                <span className="row">
                  <Pulse weight="duotone" />
                  {tr('Активность', 'Activity')}
                </span>
                <CaretRight />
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
  <IconContext.Provider value={{ size: 24, weight: 'regular', 'aria-hidden': true, focusable: false }}>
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
  </IconContext.Provider>
)
