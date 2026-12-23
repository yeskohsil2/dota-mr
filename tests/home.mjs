import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  p.setDefaultTimeout(9000)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.addInitScript(() => {
    localStorage.dmConsent = '1.3'
    window.framesSeen = []
    const watch = () => {
      const bar = document.querySelector('#boot progress')
      if (bar) window.framesSeen.push(bar.value)
      if (bar || !window.framesSeen.length) requestAnimationFrame(watch)
    }
    requestAnimationFrame(watch)
  })
  await p.goto(process.env.URL ?? 'http://127.0.0.1:5192', { waitUntil: 'commit' })
  await p.waitForFunction(() => document.querySelector('#boot progress')?.value > 15)
  await p.screenshot({ path: '/tmp/dm-loader.png' })
  await p.locator('#boot').waitFor({ state: 'detached' })
  const v = await p.evaluate(() => window.framesSeen)
  console.log('loader', v.length, 'frames', Math.max(...v.map((n, i) => n - (v[i - 1] ?? 0))), 'max step')
  assert.equal(v.at(-1), 100)
  assert(v.every((n, i) => n >= (v[i - 1] ?? 0) && n - (v[i - 1] ?? 0) <= 7))
  await p.locator('.radar-chip').waitFor()
  await p.screenshot({ path: '/tmp/dm-front.png' })
  await p.getByRole('tab', { name: 'Главная' }).tap()
  await p.locator('.offers-strip .deal').first().waitFor()
  await p.waitForTimeout(500)
  await p.screenshot({ path: '/tmp/dm-home.png' })
  for (const width of [320, 360, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 844 })
    await p.waitForTimeout(180)
    assert(await p.locator('.home').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    if (width === 320) await p.screenshot({ path: '/tmp/dm-narrow.png' })
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.getByRole('button', { name: 'Радар цен' }).tap()
  await p.locator('.offers-list .deal').first().waitFor()
  await p.waitForTimeout(400)
  await p.screenshot({ path: '/tmp/dm-radar.png' })
  await p.locator('.offers-list .deal').first().tap()
  await p.locator('.quote-panel').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.sheet').waitFor({ state: 'detached' })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.reload()
  await p.locator('#boot').waitFor({ state: 'detached' })
  await p.locator('.radar-chip').tap()
  await p.locator('.offers-list').waitFor()
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
