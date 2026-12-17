import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import { consent } from '../apps/api/legal'
import { DOC_REV, READ_MS } from '@/idx'
const claim = { sub: '42', rev: DOC_REV, start: 1000 }
const body = { terms: DOC_REV, privacy: DOC_REV }
it.each([0, READ_MS - 1])('Таймер закрыт спустя %i мс', ms => {
  expect(() => consent(claim, body, claim.start + ms)).toThrow()
})
it('Принятие обоих документов привязано к аккаунту', () => {
  expect(consent(claim, body, claim.start + READ_MS)).toEqual({ uId: '42', rev: DOC_REV })
})
it.each([{ terms: DOC_REV }, { privacy: DOC_REV }, { ...body, terms: 'old' }, { ...body, privacy: 'old' }])(
  'Оба документа обязательны %o',
  v => {
    expect(() => consent(claim, v)).toThrow()
  }
)

it.each(['terms', 'privacy'])('Версия %s соответствует экрану согласия', doc => {
  const html = readFileSync('apps/web/public/' + doc + '.html', 'utf8')
  expect(html).toContain('data-rev="' + DOC_REV + '"')
})
