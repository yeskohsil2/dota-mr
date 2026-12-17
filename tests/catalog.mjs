import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
  await p.addInitScript(() => {
    localStorage.dmConsent = '1.0'
  })
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.on('response', r => {
    if (r.status() >= 400) errors.push(r.url())
  })
  p.setDefaultTimeout(6500)
  await p.goto(process.env.URL ?? 'http://localhost:5173')
  const click = async s => p.getByText(s, { exact: true }).first().click()
  const screen = async f => {
    await p.waitForTimeout(500)
    await p.screenshot({ path: '/tmp/' + f + '.png' })
  }
  await p.locator('.glyph').first().waitFor()
  assert.equal(await p.locator('.glyph').count(), 3)
  await screen('market2')
  await click('Каталог')
  await p.locator('.tile').first().waitFor()
  assert.equal(await p.locator('.tile').count(), 125)
  await screen('gifts2')
  const tiles = p.locator('.tiles')
  await tiles.evaluate(async el => {
    for (let i = 0; i < 20; i++) {
      el.scrollTop += 280
      await new Promise(requestAnimationFrame)
    }
  })
  await p.locator('.tile').last().locator('.playing canvas').waitFor()
  assert((await tiles.locator('canvas').count()) < 30)
  await tiles.evaluate(el => (el.scrollTop = 0))
  await click('Plush Pepe')
  await p.locator('.choices').waitFor()
  await p.locator('.tile').nth(2).click()
  await p.locator('.sample .model-vector.playing canvas').waitFor()
  await screen('models2')
  await p.locator('.tile').nth(3).click()
  await p.locator('.sample .playing[aria-label="Stripes"] canvas').waitFor({ timeout: 20000 })
  await p.locator('.choices button').nth(1).click()
  await p.locator('.tile').nth(3).click()
  await p.locator('.choices button').last().click()
  await p.locator('.tile').nth(1).click()
  await screen('sym2')
  await click('Все коллекции')
  await p.locator('.catsearch input').fill('Hoarse Horse')
  await click('Hoarse Horse')
  await screen('horse2')
  await p.keyboard.press('Escape')
  for (const i of [2, 0, 1]) {
    await p.getByRole('tab').nth(i).click()
    await p.waitForTimeout(320)
    assert.equal(await p.getByRole('tab').nth(i).getAttribute('aria-selected'), 'true')
  }
  await p.getByRole('button', { name: 'Другое' }).click()
  await click('Активность')
  await p.locator('h1').filter({ hasText: 'Активность' }).waitFor()
  await p.locator('.account').click()
  await p.locator('h1').filter({ hasText: 'Профиль' }).waitFor()
  await p.waitForTimeout(400)
  assert.equal(await p.locator('.account .tg-avatar').textContent(), 'А')
  await p.getByRole('tab', { name: 'Главная' }).click()
  await screen('home')
  for (const width of [320, 390, 440]) {
    await p.setViewportSize({ width, height: 844 })
    assert(await p.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    assert(await p.locator('.dock button').evaluateAll(btns => btns.every(b => b.scrollWidth <= b.clientWidth + 1)))
  }
  await p.locator('.heart').first().click()
  await p.waitForFunction(() => !!localStorage.dm)
  const photo = async src => {
    await p.evaluate(src => {
      const d = JSON.parse(localStorage.dm)
      d.u.photo = src
      localStorage.dm = JSON.stringify(d)
    }, src)
    await p.reload()
  }
  await photo('/icon.png')
  await p.locator('.account img').waitFor()
  assert(
    await p.locator('.account img').evaluate(async img => {
      await img.decode()
      return img.naturalWidth === 180
    })
  )
  await photo('data:image/png;base64,AA==')
  await p.waitForFunction(() => document.querySelector('.account .tg-avatar')?.textContent === 'А')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
