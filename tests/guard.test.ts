import { it, expect } from 'vitest'
import { aliases, hookCheck, sessionCheck } from '../apps/api/guard'
import { DOC_REV } from '@/idx'
const now = Date.now(),
  claim = { accepted: true, sub: '42', start: now, rev: DOC_REV, exp: Math.floor(now / 1000) + 600 }
it.each([{ accepted: false }, { sub: '$fees' }, { start: now - 43200000 }, { rev: 'old' }, { exp: 0 }])(
  'Ограничения сессии %j',
  d => {
    expect(() => sessionCheck({ ...claim, ...d })).toThrow()
  }
)
it('Токен согласия действует отдельно', () => {
  expect(sessionCheck({ ...claim, accepted: false }, false)).toMatchObject({ sub: '42' })
  expect(() => sessionCheck(claim, false)).toThrow()
})
it('Секрет вебхука обязателен', () => {
  for (const v of [null, 'wrong', 'valid ', 'VALID', ['valid']]) expect(() => hookCheck(v, 'valid')).toThrow()
  expect(() => hookCheck('valid', 'valid')).not.toThrow()
})
it('Псевдонимы сохраняют свой ID и не раскрывают чужие', () => {
  const alias = aliases('42', false, 'key')
  expect(alias('42')).toBe('42')
  expect(alias('23')).toMatch(/^DM-[a-f0-9]{12}$/)
  expect(alias('23')).toBe(aliases('55', false, 'key')('23'))
  expect(aliases('42', true, 'key')('23')).toBe('23')
})
