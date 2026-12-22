export const FPS = [60, 90, 144] as const
export type Fps = (typeof FPS)[number]
export const target = (v: string | null): Fps => FPS.find(n => String(n) === v) ?? 90
const plan = (fps: Fps, lite: boolean) => {
  const n = lite ? 60 : fps
  return {
    hero: n,
    model: n,
    coin: 30,
    card: Math.min(60, n / 2),
    tile: Math.min(36, Math.max(24, n / 3)),
    snow: lite ? 16 : n / 2
  }
}
const plans = { 60: plan(60, false), 90: plan(90, false), 144: plan(144, false), lite: plan(60, true) }
export const rates = (fps: Fps, lite: boolean, fast = true) => plans[lite ? 'lite' : fast ? fps : 60]
export const nextFrame = (now: number, next: number, fps: number) =>
  next + 1000 / fps <= now ? now + 1000 / fps : next + 1000 / fps
