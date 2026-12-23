import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
try {
  p.setDefaultTimeout(18000)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.addInitScript(() => {
    localStorage.dmConsent = '1.3'
  })
  await p.goto(process.env.URL ?? 'http://127.0.0.1:5192', { waitUntil: 'commit' })
  const ready = () => p.locator('#boot').waitFor({ state: 'detached' })
  const btn = name => p.getByRole('button', { name, exact: true }).first()
  const narrow = async () => {
    await p.setViewportSize({ width: 320, height: 720 })
    assert(await p.locator('.sheet').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  }
  await ready()
  const input = p.locator('main .search input')
  await input.fill('#4281')
  await p.locator('.my-search').tap()
  await p.getByLabel('Название поиска').fill('Номер 4281')
  await btn('Сохранить').tap()
  await p.locator('.saved-open').waitFor()
  await narrow()
  await p.screenshot({ path: '/tmp/saved.png' })
  await p.evaluate(() => {
    const key = 'dm-search-101',
      list = JSON.parse(localStorage.getItem(key))
    list[0].floor *= 2
    localStorage.setItem(key, JSON.stringify(list))
  })
  await p.reload({ waitUntil: 'commit' })
  await ready()
  await p.locator('.my-search').click()
  assert.equal(await p.locator('.saved-price .up').innerText(), '-50%')
  await p.locator('.saved-open').click()
  await p.locator('.sheet').waitFor({ state: 'detached' })
  assert.equal(await input.inputValue(), '#4281')
  await p.locator('.art').first().click()
  await btn('Похожие').click()
  const items = p.locator('.match-strip button')
  await items.first().waitFor()
  assert((await items.count()) > 1)
  await btn('Дешевле').tap()
  assert.equal(await btn('Дешевле').getAttribute('aria-pressed'), 'true')
  await btn('Дешевле').tap()
  await items.first().focus()
  await p.keyboard.press('ArrowRight')
  await p.waitForTimeout(550)
  assert.equal(await items.nth(1).getAttribute('aria-pressed'), 'true')
  await narrow()
  await p.screenshot({ path: '/tmp/related.png' })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.setViewportSize({ width: 820, height: 920 })
  await items.first().tap()
  await p.waitForTimeout(400)
  assert.equal(await items.first().getAttribute('aria-pressed'), 'true')
  const title = await p.locator('.match-info h3').innerText()
  await btn('Открыть подарок').tap()
  await p.locator('.sheet.full').waitFor()
  assert.equal(await p.locator('.sheet.full').getAttribute('aria-label'), title)
  await p.keyboard.press('Escape')
  await p.locator('.my-search').click()
  await btn('Удалить Номер 4281').click()
  await btn('Да').click()
  assert.equal(await p.locator('.saved-open').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Search, reload, matches, keyboard, touch, reduced motion OK')
} catch (e) {
  await p.screenshot({ path: '/tmp/pick-error.png' })
  throw e
} finally {
  await b.close()
}
