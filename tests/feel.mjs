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
    bal: { TON: '12500000000', XTR: '240' },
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
  const boot = new Promise(resolve => {
    ready = resolve
  })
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
  const moving = sel =>
    p.waitForFunction(
      selector =>
        document
          .querySelector(selector)
          ?.getAnimations({ subtree: true })
          .filter(a => a.animationName === 'dm-fall' && a.currentTime > 100 && a.playState === 'running').length === 2,
      sel
    )
  await moving('#boot .dm')
  await p.screenshot({ path: '/tmp/dm-boot-check.png' })
  ready()
  await moving('.bar > .dm')
  const tab = name => p.getByRole('tab', { name }).tap()
  const pack = (id, scope = '') => p.locator(scope + ' [data-pack="' + id + '"] .playing canvas').waitFor()
  await pack('ton', 'header')
  await pack('market')
  await p.waitForTimeout(350)
  await p.screenshot({ path: '/tmp/dm-market.png' })
  await tab('Инвентарь')
  await pack('utya')
  const frame = () => p.locator('[data-pack=utya] canvas').evaluate(el => el.toDataURL())
  const first = await frame()
  await p.waitForTimeout(520)
  assert.notEqual(first, await frame())
  assert.deepEqual(await p.evaluate(() => window.taps), [{ type: 'selection_change' }])
  await p.screenshot({ path: '/tmp/dm-inv.png' })
  await p.getByRole('button', { name: 'Профиль' }).tap()
  await pack('ton', 'main .big')
  await p.waitForTimeout(300)
  await pack('stars', 'main .big')
  await p.waitForTimeout(350)
  await p.screenshot({ path: '/tmp/dm-profile.png' })
  await p.locator('main').getByRole('button', { name: 'Пополнить' }).tap()
  await pack('ton', '.sheet .chip')
  await pack('stars', '.sheet .chip')
  await p.keyboard.press('Escape')
  await p.locator('.sheet').waitFor({ state: 'detached' })
  const pref = p.locator('.prefs')
  await pref.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await p.waitForTimeout(350)
  await p.screenshot({ path: '/tmp/dm-pref.png' })
  for (const width of [320, 390, 768, 360]) {
    await p.setViewportSize({ width, height: 800 })
    assert(await pref.evaluate(el => el.scrollWidth <= el.clientWidth))
  }
  const mode = () => p.locator('.speeds input:checked').inputValue()
  assert.equal(await mode(), '90')
  for (const [value, name] of [
    ['60', 'Классика'],
    ['90', 'Плавно'],
    ['144', 'Очень плавно']
  ]) {
    await p.locator('.speeds input[value="' + value + '"]').tap()
    await p
      .getByText(name + ' · ' + value + ' FPS', { exact: true })
      .first()
      .waitFor()
    assert.equal(await mode(), value)
    assert.equal(await p.evaluate(() => localStorage.fps), value)
  }
  await p.getByText('Вибрация', { exact: false }).first().tap()
  await p.getByText('Вибрация · Выкл', { exact: true }).first().waitFor()
  await p.waitForTimeout(150)
  const before = await p.evaluate(() => window.taps.length)
  await tab('Главная')
  await p.waitForTimeout(350)
  assert.equal(await p.evaluate(() => window.taps.length), before)
  await pack('home')
  await p.waitForTimeout(300)
  await pack('stars', 'main .big')
  await tab('Маркет')
  await p.locator('.search input').fill('Test')
  await pack('search')
  for (const [title, id] of [
    ['Продать', 'sell'],
    ['Активность', 'events']
  ]) {
    await p.getByRole('button', { name: 'Другое' }).tap()
    await p.getByRole('dialog').getByRole('button', { name: title }).tap()
    await pack(id)
  }
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.waitForFunction(() => document.querySelector('.bar > .dm')?.getAnimations({ subtree: true }).length === 0)
  await tab('Инвентарь')
  await p.locator('[data-pack=utya] img').waitFor()
  await p.locator('[data-pack=events]').waitFor({ state: 'detached' })
  assert.equal(await p.locator('[data-pack=utya] canvas').count(), 0)
  console.log('Logo, animated sticker, single tap, haptics off, reduced motion OK')
} finally {
  await b.close()
}
