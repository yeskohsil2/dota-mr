import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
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
  assert.equal(await p.locator('.glyph').count(), 5)
  await screen('market2')
  await click('Каталог')
  await p.locator('.tile').first().waitFor()
  assert.equal(await p.locator('.tile').count(), 125)
  await screen('gifts2')
  await click('Plush Pepe')
  await p.locator('.choices').waitFor()
  await p.locator('.tile').nth(2).click()
  await screen('models2')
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
  for (const i of [1, 2, 3, 4, 0]) {
    await p.getByRole('tab').nth(i).click()
    await p.waitForTimeout(320)
    assert.equal(await p.getByRole('tab').nth(i).getAttribute('aria-selected'), 'true')
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
