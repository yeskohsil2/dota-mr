import { it, expect } from 'vitest'
import { target, rates, nextFrame, FPS } from '../apps/web/src/fps'
it.each(FPS)('Режим %i FPS сохраняет темп на разных дисплеях', n => {
  expect(target(String(n))).toBe(n)
  expect(rates(n, false).hero).toBe(n)
  expect(rates(n, true).model).toBe(60)
  expect(rates(n, false, false).snow).toBe(30)
  expect(rates(n, false, false).card).toBe(30)
  for (const hz of [60, 90, 120, 144]) {
    let next = 0,
      count = 0
    for (let i = 0; i < hz * 10; i++) {
      const now = (i * 1000) / hz
      if (now + 0.7 < next) continue
      next = nextFrame(now, next, n)
      count++
    }
    expect(Math.abs(count - Math.min(n, hz) * 10)).toBeLessThanOrEqual(1)
  }
})
it('Не догоняет пропущенные кадры после паузы', () => {
  expect(nextFrame(5000, 10, 60)).toBeCloseTo(5016.667)
  expect(target('broken')).toBe(90)
  expect(target(null)).toBe(90)
})
