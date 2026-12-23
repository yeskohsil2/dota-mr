import { useEffect, useRef } from 'react'
import { Eye, EyeSlash, Check, Waveform, DeviceMobile, Sun, ArrowUpRight, SpinnerGap } from './icons'
import { toast } from '@yusufceng1z/ding-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useHub, pref, arm, tone, flash, themes, bind, saveList } from './hub'
import { useMS, set, refresh, open, nav, hpt, tg, type Props } from './data'
import { BSheet } from './ui'
export const EyeBtn = () => {
  const hidden = useHub(s => s.privacy)
  return (
    <button
      className="eye-btn"
      aria-label={hidden ? 'Показать баланс' : 'Скрыть баланс'}
      aria-pressed={hidden}
      onClick={() => pref('privacy', !hidden, hidden ? 'Баланс виден' : 'Баланс скрыт')}
    >
      {hidden ? <EyeSlash size={18} /> : <Eye size={18} />}
    </button>
  )
}
export const Studio = () => {
  const s = useHub(),
    snow = useMS(v => v.snow)
  return (
    <BSheet title="Оформление и эффекты">
      <div className="themes">
        {themes.map(v => (
          <button
            key={v}
            aria-pressed={s.theme === v}
            onClick={() => {
              pref('theme', v, 'Тема · ' + v)
              localStorage.snow = v === 'Winter' ? 'on' : 'off'
              set({ snow: v === 'Winter' })
            }}
          >
            <span aria-hidden data-theme={v}>
              <i>DM</i>
              {s.theme === v && <Check size={16} />}
            </span>
            {v}
          </button>
        ))}
      </div>
      <small>Classic возвращает прежнюю главную. Корзина и сравнение остаются в разделе «Другое».</small>
      <div className="line">
        Акцент
        <div className="row">
          {['', 'berry', 'ice', 'gold'].map((v, i) => (
            <button
              className="swatch-v2"
              data-accent={v}
              style={{ backgroundColor: 'var(--accent)' }}
              key={v}
              aria-label={['Кармин', 'Ягодный', 'Лёд', 'Золото'][i]}
              aria-pressed={v === s.accent}
              onClick={() => pref('accent', v, 'Цвет обновлён')}
            >
              {s.accent === v && <Check size={17} />}
            </button>
          ))}
        </div>
      </div>
      <label className="line">
        Стекло
        <select value={s.glass} onChange={e => pref('glass', e.target.value, 'Стекло обновлено')}>
          <option value="0">Плотное</option>
          <option value="1">Матовое</option>
          <option value="2">Прозрачное</option>
        </select>
      </label>
      <label className="line">
        Отклик
        <select value={s.strength} onChange={e => pref('strength', e.target.value, 'Отклик обновлён')}>
          <option value="select">Короткий</option>
          <option value="light">Лёгкий</option>
          <option value="soft">Мягкий</option>
        </select>
      </label>
      <div className="pref-box">
        {(
          [
            ['sound', Waveform, 'Звуки сделок'],
            ['aura', Sun, 'Подсветка NFT'],
            ['shake', DeviceMobile, 'Встряхнуть для обновления']
          ] as const
        ).map(([k, Icon, title]) => (
          <button
            role="switch"
            aria-checked={s[k]}
            className="pref-row"
            key={k}
            onClick={async () => {
              if (k === 'shake' && !s.shake) {
                if (!window.DeviceMotionEvent) return toast.error('Датчик движения недоступен')
                const dev = DeviceMotionEvent as typeof DeviceMotionEvent & { requestPermission?: () => Promise<string> }
                if (dev.requestPermission && (await dev.requestPermission().catch(() => '')) !== 'granted')
                  return toast.error('Нет разрешения на датчик движения')
              }
              pref(k, !s[k], title + (s[k] ? ' · Выкл' : ' · Вкл'))
              if (k === 'sound' && !s.sound) {
                arm()
                tone()
              }
            }}
          >
            <Icon size={20} weight="duotone" />
            {title}
            <span className="knob" />
          </button>
        ))}
      </div>
      <small>Снег {snow ? 'включён' : 'выключен'}. Его можно переключить отдельно в профиле.</small>
    </BSheet>
  )
}
export const Island = ({ p: { s } }: { p: Props }) => {
  const { sheet, id, tab } = useMS(),
    { island, shake } = useHub()
  const once = useRef(false),
    seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    bind(s.u.id)
    if (once.current) return
    once.current = true
    const arg = tg.initDataUnsafe?.start_param ?? new URLSearchParams(location.search).get('tgWebAppStartParam') ?? ''
    const gift = new URLSearchParams(location.search).get('gift')
    if (/^dm_\d+$/.test(arg)) open('club', arg.slice(3))
    else if (gift) {
      if (s.items.some(v => v.id === gift)) open('detail', gift)
      else flash('Лот уже недоступен')
    }
  }, [s.u.id])
  useEffect(() => {
    if (sheet !== 'detail' || !id) return
    saveList('seen', [id, ...useHub.getState().seen.filter(v => v !== id)].slice(0, 50))
  }, [sheet, id])
  useEffect(() => {
    const sales = s.hist.filter(v => v.seller === s.u.id)
    const prev = seen.current
    if (prev && sales[0] && !prev.has(sales[0].id)) {
      tone(true)
      flash('Продано · ' + sales[0].nId)
    }
    seen.current = new Set(sales.map(v => v.id))
  }, [s.hist, s.u.id])
  useEffect(() => {
    if (!shake || sheet) return
    let last = 0,
      hit = 0
    const move = (e: DeviceMotionEvent) => {
      const a = e.acceleration ?? e.accelerationIncludingGravity,
        t = Date.now()
      if (document.hidden || !a || t - last < 4000 || Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) < 22) return
      if (t - hit > 550) {
        hit = t
        return
      }
      if (t - hit < 90) return
      last = t
      hpt()
      void refresh().then(() => flash('Данные обновлены'))
    }
    window.addEventListener('devicemotion', move)
    return () => window.removeEventListener('devicemotion', move)
  }, [shake, sheet])
  const w = s.wd.find(v => ['QUEUED', 'SENDING', 'PAID'].includes(v.status))
  const dep = s.dep.find(v => !v.hash && Date.now() - Date.parse(v.at) < 600000)
  const text =
    island ||
    (w ? (w.status === 'SENDING' ? 'Отправляем ' : 'В очереди · ') + w.nId : dep ? 'Ждём подтверждения пополнения' : '')
  return (
    <AnimatePresence>
      {!!text && !sheet && (island || tab !== 3) && (
        <motion.button
          className="island"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          onClick={() => {
            if (island) nav(3)
            else if (w && s.items.some(v => v.id === w.nId)) open('wd', w.nId)
            else nav(3)
          }}
        >
          {island ? <Check size={17} /> : <SpinnerGap className="turn" size={17} />}
          <span role="status">{text}</span>
          <ArrowUpRight size={16} />
        </motion.button>
      )}
    </AnimatePresence>
  )
}
