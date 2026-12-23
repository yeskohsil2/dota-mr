import { useState } from 'react'
import { Bell, Check, Speedometer, Translate, PlayCircle, Snowflake, Vibrate } from './icons'
import { toast } from '@yusufceng1z/ding-react'
import { act, set, tr, useMS } from './data'
import { FPS } from './fps'
const save = (key: string, value: string, msg: string) => {
  try {
    localStorage.setItem(key, value)
    toast.success(msg, { duration: 2200 })
    return true
  } catch {
    toast.error(tr('Не удалось сохранить настройку', 'Could not save preference'), { duration: 3000 })
    return false
  }
}
export const Prefs = ({ ntf }: { ntf: boolean }) => {
  const { fps, hpt, snow, anim, still, lng } = useMS()
  const [busy, wait] = useState(false)
  const names = [tr('Классика', 'Classic'), tr('Плавно', 'Smooth'), tr('Очень плавно', 'Extra smooth')]
  const labels = [
    ['ntf', Bell, tr('Уведомления', 'Notifications'), ntf],
    ['hpt', Vibrate, tr('Вибрация', 'Haptics'), hpt],
    ['anim', PlayCircle, tr('Анимация NFT', 'Animated NFTs'), anim],
    ['snow', Snowflake, tr('Снег', 'Snow'), snow]
  ] as const
  return (
    <section className="prefs" aria-labelledby="prefs-title">
      <h2 id="prefs-title">{tr('Настройки', 'Settings')}</h2>
      <div className="pref-box">
        <fieldset>
          <legend>
            <Speedometer size={19} />
            {tr('Плавность', 'Smoothness')}
          </legend>
          <div className="speeds">
            {FPS.map((n, i) => (
              <label key={n}>
                <input
                  type="radio"
                  name="fps"
                  value={n}
                  checked={fps === n}
                  onChange={() => {
                    if (save('fps', String(n), names[i] + ' · ' + n + ' FPS')) set({ fps: n })
                  }}
                />
                <span className="speed">
                  <span className="speed-num">
                    {n}
                    <small>FPS</small>
                  </span>
                  <span>{names[i]}</span>
                  {fps === n && <Check aria-hidden size={14} weight="bold" />}
                </span>
              </label>
            ))}
          </div>
          <small>
            {still
              ? tr('В системе включено уменьшение движения', 'Reduced motion is enabled on this device')
              : tr('Частота зависит от экрана и Telegram.', 'Frame rate depends on your display and Telegram.')}
          </small>
        </fieldset>
        {labels.map(([key, Icon, title, on]) => (
          <button
            className="pref-row"
            role="switch"
            key={key}
            aria-checked={on}
            disabled={key === 'ntf' && busy}
            onClick={async () => {
              const value = on ? 'off' : 'on'
              const msg = title + ' · ' + (on ? tr('Выкл', 'Off') : tr('Вкл', 'On'))
              if (key === 'ntf') {
                wait(true)
                try {
                  await act('ntf', [value], {}, msg)
                } finally {
                  wait(false)
                }
              } else if (save(key, value, msg)) set({ [key]: !on })
            }}
          >
            <Icon size={20} weight="duotone" />
            {title}
            <span className="knob" aria-hidden />
          </button>
        ))}
        <button
          className="pref-row"
          onClick={() => {
            const lang = lng === 'ru' ? 'en' : 'ru'
            if (save('lng', lang, lang === 'ru' ? 'Язык · Русский' : 'Language · English')) set({ lng: lang })
          }}
        >
          <Translate size={19} />
          {tr('Язык', 'Language')}
          <b>{lng === 'ru' ? 'Русский' : 'English'}</b>
        </button>
      </div>
    </section>
  )
}
