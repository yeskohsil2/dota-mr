import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await p.addInitScript(() => {
    localStorage.dmConsent = '1.2'
  })
  const errors = []
  p.on('pageerror', e => errors.push(e))
  await p.goto(process.env.URL ?? 'http://localhost:5173', { waitUntil: 'domcontentloaded' })
  await p.locator('.card-vector.playing canvas').first().waitFor({ timeout: 8000 })
  await p.locator('#boot').waitFor({ state: 'detached' })
  const measure = async (name, sel) => {
    await p.waitForTimeout(600)
    console.log(
      name,
      await p.evaluate(async sel => {
        const el = sel ? document.querySelector(sel) : null
        const times = []
        let last = await new Promise(requestAnimationFrame)
        const start = last
        while (last - start < 3000) {
          const now = await new Promise(requestAnimationFrame)
          times.push(now - last)
          last = now
          if (el)
            el.scrollTop = (el.scrollHeight - el.clientHeight) * (0.5 - 0.5 * Math.cos(((last - start) * Math.PI) / 1500))
        }
        times.sort((a, b) => a - b)
        return {
          fps: +((times.length * 1000) / (last - start)).toFixed(1),
          p95: +times[Math.floor(times.length * 0.95)].toFixed(1),
          over33: times.filter(t => t > 33.4).length,
          dom: document.getElementsByTagName('*').length,
          canvas: document.querySelectorAll('.playing canvas').length
        }
      }, sel)
    )
  }
  await measure('market')
  await measure('scroll', 'main')
  await p.getByText('Каталог', { exact: true }).click()
  await p.locator('.tile-vector.playing').first().waitFor()
  await measure('tiles')
  await measure('catalog', '.tiles')
  await p.waitForFunction(
    () => !document.body.classList.contains('rolling') && document.querySelector('.tiles .playing canvas')
  )
  if (errors.length) throw errors[0]
} finally {
  await b.close()
}
