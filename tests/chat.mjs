import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await browser.newPage({ viewport: { width: 360, height: 800 } })
  p.setDefaultTimeout(6500)
  const at = new Date().toISOString()
  const snap = {
    u: { id: '12345', name: 'Test', ntf: true, at },
    items: [
      { id: 'BerryBox-321', img: '/BerryBox-321.webp', cId: 'BerryBox', ownerId: '12345', status: 'HELD', at, attr: [] }
    ],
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
  const responses = [false, true, null, false, true]
  let acts = 0
  const pending = []

  await p.route('**/*', async r => {
    const u = new URL(r.request().url())
    if (u.hostname !== '127.0.0.1') return r.abort()
    if (!u.pathname.startsWith('/api/')) return r.continue()
    const op = u.pathname.slice(5)
    if (op === 'quotes')
      return r.fulfill({ json: { seen: Date.now(), rows: [{ at: Date.now(), values: { berrybox: 2 } }] } })
    if (op === 'floors/BerryBox') return r.fulfill({ json: [{ at: Date.now(), v: 3.25 }] })
    if (op === 'act' && r.request().postDataJSON().op === 'fav') {
      const liked = r.request().postDataJSON().liked
      const status = await new Promise(resolve => pending.push({ liked, resolve }))
      if (status === 200) snap.fav = liked ? [snap.items[0].id] : []
      return r.fulfill({ status, json: status === 200 ? {} : { error: 'Ошибка сохранения' } })
    }
    if (op === 'act') acts++
    if (op === 'chat') {
      await new Promise(resolve => setTimeout(resolve, 400))
      const found = responses.shift()
      return r.fulfill({ status: found === null ? 503 : 200, json: { found } })
    }
    return r.fulfill({ json: op === 'auth' ? { token: 'test', accepted: true } : op === 'snap' ? snap : {} })
  })
  await p.goto('http://127.0.0.1:5187/#tgWebAppData=auth_date%3D1&tgWebAppVersion=7.10')
  const click = name => p.getByRole('button', { name, exact: true }).first().click()
  await p.getByRole('tab', { name: 'Инвентарь' }).click()
  const grid = p.locator('.owned:has(.own)')
  await grid.waitFor()
  for (const width of [320, 390, 768, 1024, 1280, 360]) {
    await p.setViewportSize({ width, height: 800 })
    await p.waitForFunction(() => {
      const el = document.querySelector('.owned:has(.own)')
      const w = el.clientWidth
      if (w !== Math.min(1220, document.documentElement.clientWidth) - 32) return false
      const n = w >= 1080 ? 5 : w >= 830 ? 4 : w >= 570 ? 3 : 2
      return Math.abs(el.querySelector('.card').offsetWidth - (w - 10 * (n - 1)) / n) <= 1
    })
    assert.equal(await grid.locator('.card').count(), 1)
  }
  const heart = grid.locator('.heart')
  const check = async liked => assert.equal(await heart.getAttribute('aria-pressed'), String(liked))
  const reply = async (liked, status) => {
    for (let i = 0; !pending.length && i < 60; i++) await p.waitForTimeout(25)
    const req = pending.shift()
    assert.equal(req?.liked, liked)
    req.resolve(status)
  }
  await heart.click()
  await check(true)
  await heart.click()
  await check(false)
  await reply(true, 200)
  await reply(false, 200)
  await heart.click()
  await check(true)
  await reply(true, 503)
  await grid.locator('.heart[aria-pressed="false"]').waitFor()
  await grid.locator('.art').click()
  await click('Флор DM')
  await p
    .locator('.quote-head h3')
    .filter({ hasText: /3[.,]25 TON/ })
    .waitFor()
  await click('Флор рынка')
  await p
    .locator('.quote-head h3')
    .filter({ hasText: /2([.,]0+)? TON/ })
    .waitFor()
  await p.keyboard.press('Escape')
  await p.getByRole('dialog').waitFor({ state: 'detached' })
  await p.mouse.move(8, 700)
  await p.locator('.tst-title').filter({ hasText: 'Ошибка сохранения' }).waitFor({ state: 'hidden' })
  await click('Внести NFT')
  await p.getByText('Проверяем чат', { exact: false }).waitFor()
  const link = p.getByRole('link', { name: 'Открыть чат' })
  await link.waitFor()
  assert.equal(await link.getAttribute('href'), 'https://t.me/TestVault')
  await click('Проверить ещё раз')
  await p.getByText('Передайте коллекционный', { exact: false }).waitFor()
  await p.keyboard.press('Escape')
  await p.getByRole('dialog').waitFor({ state: 'detached' })
  await click('Вывести бесплатно')
  await p.getByText('Не удалось проверить чат', { exact: false }).waitFor()
  await click('Проверить ещё раз')
  await link.waitFor()
  await click('Проверить ещё раз')
  await p.getByRole('dialog').getByRole('button', { name: 'Вывести бесплатно' }).waitFor()
  assert.equal(acts, 0)
  assert.equal(responses.length, 0)
  const until = new Date(Date.now() + 220610000).toISOString()
  snap.items[0].wdUntil = until
  await p.clock.install()
  await p.reload()
  await p.getByRole('tab', { name: 'Инвентарь' }).click()
  const clock = p.locator('.wd-clock')
  await clock.waitFor()
  const initial = await clock.innerText()
  assert.match(initial, /2 д. 13:16:/)
  const overlay = () => p.locator('.owned .art').evaluate(el => getComputedStyle(el, '::after').backgroundImage)
  assert.match(await overlay(), /withdraw-lock\.svg/)
  await p.waitForTimeout(1150)
  assert.notEqual(await clock.innerText(), initial)
  await p.screenshot({ path: '/tmp/hold-inv.png' })
  await clock.click()
  const hold = p.locator('.wd-lock')
  await hold.locator('[data-pack=sell] canvas').waitFor()
  const frame = () => hold.locator('canvas').evaluate(el => el.toDataURL())
  const first = await frame()
  await p.waitForTimeout(520)
  assert.notEqual((await frame()) === first, true, 'Utya Duck froze in the withdrawal sheet')
  assert.equal(await hold.locator('time').getAttribute('datetime'), until)
  assert.equal(await p.getByRole('dialog').getByText('Вывести бесплатно').count(), 0)
  await p.waitForTimeout(350)
  await p.screenshot({ path: '/tmp/hold.png' })
  await click('Понятно')
  await p.getByRole('dialog').waitFor({ state: 'detached' })
  await p.clock.fastForward(220612000)
  await clock.waitFor({ state: 'detached' })
  assert.equal(await overlay(), 'none')
  await p.getByRole('button', { name: 'Вывести бесплатно' }).waitFor()
  assert.equal(acts, 0)
  const next = await p.evaluate(() => new Date(Date.now() + 3600000).toISOString())
  snap.items = Array.from({ length: 24 }, (_, i) => ({
    ...snap.items[0],
    id: 'BerryBox-' + (i + 1),
    wdUntil: next
  }))
  await p.reload()
  await p.getByRole('tab', { name: 'Инвентарь' }).click()
  await clock.first().waitFor()
  await p.waitForTimeout(400)
  const before = await clock.allTextContents()
  assert.equal(before.length, 24)
  await p.waitForTimeout(1200)
  const after = await clock.allTextContents()
  assert.notEqual(before[0], after[0])
  assert.notEqual(before[1], after[1])
  assert.equal(before.at(-1), after.at(-1))
  await clock.last().scrollIntoViewIfNeeded()
  await p.waitForTimeout(1250)
  assert.notEqual(await clock.last().textContent(), after.at(-1))
  console.log('chat UI, withdrawal cooldown and offscreen clocks ok')
} finally {
  await browser.close()
}
