// hitscan3d's mod for guns3d (`addons/scenemanager`'s mods), the server's. Named in `world.guns3d.mods.behaviors`,
// `behaviors()` delivers:
//   hitscan  flight: `{ speed, range }`: the round is a line, met at once out to `range` metres by hitscan3d's `shoot`,
//            the holder passed through, and the body it meets hurt with the gun's `damage` (hitscan3d's `hurt`, its
//            `by` the holder). It hands back what the line met, `{ point, normal, what, id? }`, or undefined. `speed`,
//            m/s, is the round's, which the page's tracer flies at; the line meets at once. Aimed back: a trigger
//            pulled with a `seen` (guns3d's `pull`, the step the page that holds it drew the bodies at) is kept on
//            the gun as `lag`, the steps that page was behind the `hitscan3d` row's `n` the first step it settles
//            after the pull, and every round while it is held is checked against the bodies as they stood `lag`
//            steps back (`shoot`'s `seen`, Aiming back in `hitscan3d.sim.ts`); let go, or with no `hitscan3d` row,
//            `lag` is 0 and the bodies are where they stand.
//   cone     spread: `{ base, per, most, settle }`, degrees: the round's way turned by a roll within a cone about it
//            `base` + the bloom across, the bloom growing `per` a round up to `most` and falling `settle` a second.
//            The bloom is the holder's gun's `bloom`, 0 as the gun is armed. Each roll is two of the scene's die: how
//            far off the middle (as the square root of a roll, so the cone is filled evenly) and which way round it.
//            `degrees` is `base` + the bloom, the cone across now.
import * as math from '#plugins/math/math.sim.ts'
import type { Behavior, Ctx, Line, Read } from '#plugins/guns3d/guns3d.sim.ts'
import { shoot } from './hitscan3d.sim.ts'

const RAD = Math.PI / 180

// The `hitscan3d` row whose `n` counts the steps, or undefined in a scene with none.
const clockOf = (c: Ctx) => c.w.all('hitscan3d')[0]

// The step the bodies are put back to for the gun's rounds: `lag` steps before now, or undefined for now.
function seenOf(c: Ctx): number | undefined {
  const clock = clockOf(c)
  return clock && c.gun.lag > 0 ? clock.data.n - c.gun.lag : undefined
}

const hitscan: Behavior = {
  arm(c: Ctx) {
    c.set({ lag: 0 })
  },
  settle(c: Ctx) {
    const g = c.gun, clock = clockOf(c)
    if (g.held && typeof g.seen === 'number') c.set({ lag: clock ? Math.max(0, clock.data.n - g.seen) : 0, seen: null })
    else if (!g.held && g.lag !== 0) c.set({ lag: 0 })
  },
  fly(c: Ctx, line: Line, hurt: { damage: number | Record<string, number>; by: number }) {
    const hit = shoot(c.w, line.from, line.dir, c.numbers.range, { skip: [c.me.id], hurt, seen: seenOf(c) })
    if (!hit) return undefined
    return { point: hit.point, normal: hit.normal, what: hit.what, ...(hit.id !== undefined ? { id: hit.id } : {}) }
  },
}

// Any unit vector square to `d`.
function across(d: number[]): number[] {
  const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const x = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]]
  const l = Math.hypot(x[0], x[1], x[2])
  return [x[0] / l, x[1] / l, x[2] / l]
}

const cone: Behavior = {
  arm(c: Ctx) {
    c.set({ bloom: 0 })
  },
  degrees: (r: Read) => r.numbers.base + r.gun.bloom,
  turn(c: Ctx, dir: number[], die: () => number) {
    const half = (c.numbers.base + c.gun.bloom) / 2 * RAD
    const off = half * Math.sqrt(die()), round = 2 * Math.PI * die()
    const u = across(dir)
    const v = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]]
    const s = math.sin(off), k = math.cos(off), cr = math.cos(round), sr = math.sin(round)
    return [0, 1, 2].map(i => dir[i] * k + (u[i] * cr + v[i] * sr) * s)
  },
  fired(c: Ctx) {
    c.set({ bloom: Math.min(c.numbers.most, c.gun.bloom + c.numbers.per) })
  },
  settle(c: Ctx, dt: number) {
    const bloom = c.gun.bloom
    if (bloom > 0) c.set({ bloom: Math.max(0, bloom - c.numbers.settle * dt) })
  },
}

export const behaviors = () => ({ hitscan, cone })
