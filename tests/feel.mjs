import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true })
  p.setDefaultTimeout(12000)
  const at = new Date().toISOString()
  const snap = {
    u: { id: '12345', name: 'Test', ntf: true, at },
    items: [],
    fav: [],
    hist: [],
    ops: [],
    dep: [],
    off: [],
    wd: [],
    bal: { TON: '0', XTR: '0' },
    bp: 500,
    rate: 180,
    usd: 3,
    vault: 'TestVault',
    freeWd: true
  }
  await p.addInitScript(() => {
    window.taps = []
    window.TelegramWebviewProxy = {
      postEvent: (name, data) => {
        if (name === 'web_app_trigger_haptic_feedback') window.taps.push(JSON.parse(data))
      }
    }
  })
  let ready
  const boot = new Promise(resolve => { ready = resolve })
  await p.route('**/*', async r => {
    const u = new URL(r.request().url())
    if (u.hostname !== '127.0.0.1') return r.abort()
    if (!u.pathname.startsWith('/api/')) return r.continue()
    if (u.pathname.endsWith('auth')) await boot
    return r.fulfill({ json: u.pathname.endsWith('auth') ? { token: 'test', accepted: true } : snap })
  })
  await p.goto('http://127.0.0.1:5187/#tgWebAppData=auth_date%3D1&tgWebAppVersion=7.10&tgWebAppPlatform=android', {
    waitUntil: 'domcontentloaded'
  })
  await p.waitForFunction(() => document.querySelector('#boot video')?.currentTime > 0.15)
  await p.screenshot({ path: '/tmp/dm-boot-check.png' })
  ready()
  await p.waitForFunction(() => document.querySelector('video.dm')?.currentTime > 0)
  const tab = name => p.getByRole('tab', { name }).tap()
  await tab('Инвентарь')
  await p.locator('.utya .playing canvas').waitFor()
  const frame = () => p.locator('.utya canvas').evaluate(el => el.toDataURL())
  const first = await frame()
  await p.waitForTimeout(520)
  assert.notEqual(first, await frame())
  assert.deepEqual(await p.evaluate(() => window.taps), [{ type: 'selection_change' }])
  await p.screenshot({ path: '/tmp/dm-inv.png' })
  await p.getByRole('button', { name: 'Профиль' }).tap()
  await p.getByText('Вибрация', { exact: false }).first().tap()
  await p.waitForTimeout(150)
  const before = await p.evaluate(() => window.taps.length)
  await tab('Главная')
  await p.waitForTimeout(350)
  assert.equal(await p.evaluate(() => window.taps.length), before)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.locator('img.dm[src="/dm-still.webp"]').waitFor()
  await tab('Инвентарь')
  await p.locator('.utya img').waitFor()
  assert.equal(await p.locator('.utya canvas').count(), 0)
  console.log('Logo, animated sticker, single tap, haptics off, reduced motion OK')
} finally {
  await b.close()
}
