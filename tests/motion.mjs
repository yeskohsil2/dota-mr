import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
  await p.addInitScript(() => {
    localStorage.dmConsent = '1.2'
  })
  const url = process.env.URL ?? 'http://localhost:5173'
  p.setDefaultTimeout(6000)
  const req = new Set()
  p.on('request', r => {
    if (r.url().endsWith('.tgs')) req.add(r.url())
  })
  await p.route('**/anim/*.tgs', async r => {
    await new Promise(ok => setTimeout(ok, 350))
    await r.continue()
  })
  await p.goto(url, { waitUntil: 'domcontentloaded' })
  await p.locator('#boot').waitFor()
  await p.locator('#boot').waitFor({ state: 'detached' })
  await p.locator('.art .playing canvas').first().waitFor()
  assert(req.size > 0 && req.size <= 6)
  console.log('Предзагружено', req.size)
  const scroll = y => p.locator('main').evaluate((el, y) => (el.scrollTop = y), y)
  const opacity = n => p.waitForFunction(n => Number(getComputedStyle(document.querySelector('.dock')).opacity) === n, n)
  await scroll(380)
  await p.waitForFunction(() => {
    const n = Number(getComputedStyle(document.querySelector('.dock')).opacity)
    return n > 0 && n < 1
  })
  await opacity(0)
  await scroll(220)
  await opacity(1)
  await scroll(560)
  await opacity(0)
  await opacity(1)
  await p.route('**/anim/*.tgs', r => r.abort())
  await p.reload({ waitUntil: 'domcontentloaded' })
  await p
    .locator('.art img.fallback')
    .first()
    .evaluate(img => img.decode())
  await p.emulateMedia({ reducedMotion: 'reduce' })
  req.clear()
  await p.reload()
  await p.locator('#boot').waitFor({ state: 'detached' })
  await p.locator('.art img').first().waitFor()
  assert.equal(req.size, 0)
  console.log('Прокрутка и ограничение движения проверены')
} finally {
  await b.close()
}
