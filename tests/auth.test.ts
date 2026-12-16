import { createHmac } from 'node:crypto'
import { expect, it } from 'vitest'
import { vInit } from '../apps/api/auth'
it.each([
  [0, false, true],
  [900, false, false],
  [0, true, false],
  [-500, false, false]
])('initData %i %s', (age, change, valid) => {
  const token = 'test',
    date = Math.floor(Date.now() / 1000) - age,
    u = JSON.stringify({ id: 123, first_name: 'Alex', photo_url: 'https://t.me/i/userpic/abc.jpg' })
  const hash = createHmac('sha256', createHmac('sha256', 'WebAppData').update(token).digest())
    .update('auth_date=' + date + '\nuser=' + u)
    .digest('hex')
  const raw = new URLSearchParams({ hash, auth_date: String(date), user: change ? u.replace('123', '321') : u })
  const f = () => vInit(raw.toString(), token)
  if (valid) expect(f()).toMatchObject({ id: '123', photo: 'https://t.me/i/userpic/abc.jpg' })
  else expect(f).toThrow()
})
