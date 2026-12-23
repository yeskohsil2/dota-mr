import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from '@yusufceng1z/ding-react'
import { BSheet } from './ui'
import { tr, open, useMS, name, fmt, type Props } from './data'
import { results, searches, type Criteria, type Saved } from './find'
import './pick.css'
const read = (key: string) => {
  try {
    return searches.parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
  } catch {
    return []
  }
}
const label = (v: Criteria) => {
  const { f } = v
  return (
    [
      v.search.trim(),
      v.col && name(v.col),
      ...f.fields.flat(),
      v.fav && tr('Избранное', 'Favorites'),
      f.min && tr('от ', 'from ') + f.min + ' TON',
      f.max && tr('до ', 'up to ') + f.max + ' TON',
      f.cur === 'XTR' ? 'Stars' : f.cur,
      f.low && tr('Ниже флора', 'Below floor'),
      f.new && tr('Новые', 'New')
    ]
      .filter(Boolean)
      .join(' · ') || tr('Все лоты', 'All listings')
  )
}
export const Picks = ({ p, current, restore }: { p: Props; current: Criteria; restore: (v: Criteria) => void }) => {
  const key = 'dm-search-' + p.s.u.id
  const [saved, update] = useState(() => read(key)),
    [input, edit] = useState(''),
    [del, confirm] = useState('')
  const sheet = useMS(s => s.sheet),
    still = useMS(s => s.still)
  const rows = useMemo(() => saved.map(v => ({ ...results(v, p), v })), [saved, p.s.items, p.s.fav, p.st, p.s.rate, sheet])
  const count = rows.filter(r => r.added || r.pct < 0).length
  const save = (list: Saved[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(list))
      update(list)
      confirm('')
      return true
    } catch {
      toast.error(tr('Не удалось сохранить на устройстве', 'Unable to save on this device'))
      return false
    }
  }
  const title = tr('Мои поиски', 'My searches')
  const add = () => {
    const text = input.trim() || label(current).slice(0, 36)
    if (saved.some(v => v.title.toLowerCase() === text.toLowerCase()))
      return toast.info(tr('Выберите другое название', 'Choose a different name'))
    const parsed = searches.safeParse([{ ...current, title: text, at: Date.now() }, ...saved])
    if (!parsed.success) return toast.error(tr('Сократите запрос или число фильтров', 'Shorten your search or filters'))
    parsed.data[0].floor = results(parsed.data[0], p).floor
    if (save(parsed.data)) {
      edit('')
      toast.success(tr('Поиск сохранён', 'Search saved'))
    }
  }
  return (
    <>
      <button
        className="chip my-search"
        onClick={() => {
          edit('')
          confirm('')
          open('saved', '')
        }}
      >
        {title}
        {!!count && <b>{count}</b>}
      </button>
      {createPortal(
        <AnimatePresence>
          {sheet === 'saved' && (
            <BSheet key="saved" title={title}>
              <div className="save-query">
                <small>{tr('Сейчас в маркете', 'Current search')}</small>
                <strong>{label(current)}</strong>
                <form
                  onSubmit={e => {
                    e.preventDefault()
                    add()
                  }}
                >
                  <input
                    aria-label={tr('Название поиска', 'Search name')}
                    maxLength={36}
                    value={input}
                    onChange={e => edit(e.target.value)}
                    placeholder={tr('Название поиска', 'Search name')}
                  />
                  <button className="btn" disabled={saved.length >= 8}>
                    {tr('Сохранить', 'Save')}
                  </button>
                </form>
              </div>
              <small>
                {tr('На этом устройстве', 'On this device')} · {saved.length} / 8.{' '}
                {tr(
                  'Минимум доступных цен и его изменение с прошлого открытия.',
                  'Lowest available price and change since you last opened the search.'
                )}
              </small>
              <div className="saved-stack">
                {rows.map(({ v, n, added, first, floor, pct }) => (
                  <motion.div
                    key={v.title}
                    className="saved-item"
                    initial={still ? false : { opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.19 }}
                  >
                    {del === v.title ? (
                      <>
                        <strong>
                          {tr('Удалить', 'Delete')} «{v.title}»?
                        </strong>
                        <button className="chip" onClick={() => confirm('')}>
                          {tr('Нет', 'No')}
                        </button>
                        <button className="chip active" onClick={() => save(saved.filter(q => q !== v))}>
                          {tr('Да', 'Yes')}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="saved-open"
                          onClick={() => {
                            save(saved.map(q => (q === v ? { ...q, floor, at: Date.now() } : q)))
                            restore(v)
                          }}
                        >
                          {first ? <img src={first.img} alt="" /> : <span>0</span>}
                          <span>
                            <strong>{v.title}</strong>
                            <small>
                              {tr('Лотов', 'Results')} · {n}{' '}
                              {!!added && (
                                <b>
                                  +{added} {tr('новых', 'new')}
                                </b>
                              )}
                            </small>
                            {floor !== undefined && (
                              <small className="saved-price">
                                {fmt(floor, 9)} TON{' '}
                                {!!pct && (
                                  <span className={pct < 0 ? 'up' : 'down'}>
                                    {pct > 0 ? '+' : ''}
                                    {pct}%
                                  </span>
                                )}
                              </small>
                            )}
                          </span>
                        </button>
                        <button
                          className="drop-query"
                          aria-label={tr('Удалить ', 'Delete ') + v.title}
                          onClick={() => confirm(v.title)}
                        >
                          {tr('Удалить', 'Delete')}
                        </button>
                      </>
                    )}
                  </motion.div>
                ))}
              </div>
            </BSheet>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  )
}
