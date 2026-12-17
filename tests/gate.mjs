import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.setDefaultTimeout(12000)
  await p.goto(process.env.URL ?? 'http://localhost:5173')
  await p.locator('.locked').waitFor()
  await p.locator('#boot').waitFor({ state: 'detached' })
  const start = Date.now()
  assert.equal(await p.locator('.swipe button,.dock').count(), 0)
  await p.screenshot({ path: '/tmp/gate.png' })
  await p.getByText('Конфиденциальность', { exact: true }).click()
  await p.locator('.law').getByText('Какие данные мы получаем').waitFor()
  for (const width of [320, 390]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 })
    assert(
      await p.locator('.consent').evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)
    )
  }
  const swipe = p.locator('.swipe button')
  await swipe.waitFor({ timeout: 20000 })
  assert(Date.now() - start >= 14000)
  const box = await swipe.boundingBox()
  await p.mouse.move(box.x + 20, box.y + 20)
  await p.mouse.down()
  await p.mouse.move(361, box.y + 20, { steps: 12 })
  await p.mouse.up()
  await p.locator('.dock').waitFor()
  await p.reload()
  await p.locator('.dock').waitFor()
  await p.locator('#boot').waitFor({ state: 'detached' })
  console.log('Consent OK')
  const nav = await p.locator('.nav').boundingBox()
  await p.mouse.move(195, nav.y + 30)
  await p.mouse.down()
  await p.waitForTimeout(160)
  for (const x of [0, 390, 195]) {
    await p.mouse.move(x, nav.y + 30, { steps: 6 })
    await p.waitForTimeout(350)
    const s = await p.locator('.slider').boundingBox()
    assert(
      s.x >= nav.x && s.x + s.width <= nav.x + nav.width && s.y >= nav.y && s.y + s.height <= nav.y + nav.height,
      JSON.stringify({ s, nav })
    )
  }
  await p.mouse.up()
  await p.waitForTimeout(450)
  await p.screenshot({ path: '/tmp/navfix.png' })
  await p.locator('.account').click()
  const toggle = p.getByRole('switch')
  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-checked'), 'false')
  await p.getByText('Условия пользования', { exact: true }).click()
  await p.locator('.sheet .law').waitFor()
  const req = []
  p.on('request', r => {
    if (/\/(motion|anim)\//.test(r.url())) req.push(r.url())
  })
  await p.reload()
  await p.locator('.dock').waitFor()
  await p.locator('#boot').waitFor({ state: 'detached' })
  await p.getByText('Каталог', { exact: true }).click()
  await p.locator('.tile').first().click()
  await p.locator('.sample').waitFor()
  await p.waitForTimeout(500)
  assert.deepEqual(req, [])
  assert.deepEqual(errors, [])
  console.log('Bounds and preferences OK')
} finally {
  await b.close()
}
