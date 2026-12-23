import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.on('response', r => {
    if (r.url().includes('githubusercontent') || r.url().includes('tonapi')) console.log(r.status(), r.url())
  })
  p.on('requestfailed', r => {
    if (r.url().includes('githubusercontent') || r.url().includes('tonapi')) console.log(r.failure())
  })
  await p.addInitScript(() => (localStorage.dmConsent = '1.3'))
  p.setDefaultTimeout(6000)
  await p.goto(process.env.URL ?? 'http://localhost:5173')
  await p.locator('#boot').waitFor({ state: 'detached' })
  await p.locator('.art').nth(1).click()
  const chart = p.locator('.quote-panel .chart')
  await chart.waitFor()
  await p.waitForTimeout(500)
  await chart.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const box = await chart.boundingBox()
  const client = await p.context().newCDPSession(p)
  const touch = (type, r) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * r, y: box.y + 48 }]
    })
  await touch('touchStart', 0.03)
  const tip = p.locator('.quote-panel .tip')
  await tip.waitFor()
  const first = await tip.innerText()
  assert(first.includes('TON'))
  await touch('touchMove', 0.96)
  await p.waitForFunction(s => document.querySelector('.quote-panel .tip')?.innerText !== s, first)
  console.log(first, await tip.innerText())
  await p.screenshot({ path: '/tmp/qchart.png' })
  await touch('touchEnd')
  await tip.waitFor({ state: 'hidden' })
  await p.locator('.veil').evaluate(el => {
    window.fade = []
    const frame = () => {
      if (!el.isConnected) return
      window.fade.push(Number(getComputedStyle(el).opacity))
      requestAnimationFrame(frame)
    }
    frame()
  })
  await p.locator('.sheet .round').first().click()
  await p.locator('.sheet').waitFor({ state: 'detached' })
  const fade = await p.evaluate(() => window.fade)
  assert(
    fade.some(v => v > 0 && v < 1),
    JSON.stringify(fade)
  )
  await p.getByText('Аналитика', { exact: true }).click()
  await p.locator('tbody tr').first().waitFor()
  await p.screenshot({ path: '/tmp/qrates.png' })
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
