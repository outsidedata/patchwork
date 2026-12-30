// What a drone in realistic modeling touches (`drone3d.realistic.ts`), through the scene's `meets` (`Meet`, `drone3d.sim.ts`).
//
// While nothing is near, it is one ball round all of it, moved along its way in one go. When that ball meets something, or it stood
// on something the frame before, the drone is the small balls of `points` for that frame: three on the outer edge of each
// propeller, one under each motor, and its top, its bottom, its nose and its tail. Each that meets a surface is pushed out of it, and
// turns the drone as it is.
//
// A propeller's edge that hits faster than SOFT is chipped, one faster than SOFT + BREAKS breaks it, both times its frame's `tough`, and a duct takes
// most of it. Past HARD of the drone's `crash` the motor there is hurt too. Past all of it, it is crashed.
import type { W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import type { Meet } from './drone3d.sim.ts'
import type { Built } from './drone3d.build.ts'
import { radius } from './drone3d.power.ts'

export type Point = { at: number[]; motor: number; edge: boolean }
/** The drone as it moves through a frame. `spin` is in its own axes, and so is everything of `points`. */
export type Moving = { pos: number[]; vel: number[]; spin: number[]; rot: number[] }

const SMALL = 0.004 // m, the small balls' radius
const SOFT = 2, BREAKS = 5, HARD = 0.6 // m/s, m/s, and a share of `crash`
const RUB = 0.55 // friction, a carbon frame's on most things
const PASSES = 6
const PRESS = 0.002 // m/s it is let off a surface at, so that it lies on it and not in it

export function points({ frame, prop, motors, foot }: Built): Point[] {
  const r = radius(prop) * (1 + 0.05 * frame.duct), out: Point[] = []
  motors.forEach(({ x, y, z }, motor) => {
    const way = math.atan2(z, x)
    for (const turn of [-1, 0, 1]) out.push({ at: [x + r * math.cos(way + turn), y, z + r * math.sin(way + turn)], motor, edge: true })
    out.push({ at: [x, SMALL - foot, z], motor, edge: false })
  })
  const top = frame.size[1] / 2 + Math.max(frame.pack, frame.prop) * 0.6, long = frame.size[2] / 2
  for (const at of [[0, top, 0], [0, SMALL - foot, 0], [0, 0, -long], [0, 0, long]]) out.push({ at, motor: -1, edge: false })
  return out
}

/** The radius of the ball round all of it. */
export const reach = ({ frame, prop }: Built) => frame.reach + radius(prop) + SMALL

const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** The first surface a ball meets on its way. */
export function first(w: W, meets: Meet[], from: number[], way: number[], far: number, r: number): ReturnType<Meet> {
  let hit: ReturnType<Meet>
  for (const meet of meets) hit = meet(w, from, way, hit ? hit.t : far, r) ?? hit
  return hit
}

/** The drone's `points` against what they are about to meet in `h` seconds. Its `vel` and `spin` are changed; the hardest each
 *  motor's end was hit, by its edge and not, and all of it, m/s, are handed back. */
export function touch(w: W, meets: Meet[], all: Point[], { mass, turning }: Built, bounce: number, d: Moving, inWorld: (v: number[]) => number[], inBody: (v: number[]) => number[], h: number) {
  const edge = [0, 0, 0, 0], arm = [0, 0, 0, 0]
  let worst = 0
  const speed = (at: number[]) => {
    const turn = inWorld(cross(d.spin, at))
    return [d.vel[0] + turn[0], d.vel[1] + turn[1], d.vel[2] + turn[2]]
  }
  // What each point meets, and how fast, before any of them is pushed: a drone that lands flat lands on all its feet at once.
  const hits: { at: number[]; normal: number[]; n: number[]; off: number; push: number; rub: number }[] = []
  for (const { at, motor, edge: isEdge } of all) {
    const v = speed(at), fast = math.hypot(v[0], v[1], v[2])
    if (fast === 0) continue
    const off = inWorld(at), hit = first(w, meets, [d.pos[0] + off[0], d.pos[1] + off[1], d.pos[2] + off[2]], v.map(c => c / fast), fast * h, SMALL)
    if (!hit) continue
    const into = -dot(v, hit.normal)
    if (motor >= 0) (isEdge ? edge : arm)[motor] = into
    worst = Math.max(worst, into)
    hits.push({ at, normal: hit.normal, n: inBody(hit.normal), off: (into > 0.3 ? into * bounce : 0) + PRESS, push: 0, rub: 0 })
  }
  // How easily the drone gives way at `at` along `n` of its own axes, and a push there.
  const gives = (at: number[], n: number[]) => {
    const c = cross(at, n)
    return 1 / mass + (c[0] * c[0]) / turning[0] + (c[1] * c[1]) / turning[1] + (c[2] * c[2]) / turning[2]
  }
  const give = (at: number[], n: number[], world: number[], push: number) => {
    const c = cross(at, n)
    for (let i = 0; i < 3; i++) {
      d.vel[i] += (world[i] * push) / mass
      d.spin[i] += (c[i] * push) / turning[i]
    }
  }
  // Pushed out together: each in turn, over and over, so that what one takes the others are spared.
  for (let turn = 0; turn < PASSES; turn++) {
    for (const hit of hits) {
      const { at, normal, n, off } = hit, v = speed(at)
      const push = Math.max(-hit.push, (off - dot(v, normal)) / gives(at, n))
      hit.push += push
      give(at, n, normal, push)
      const now = speed(at), into = dot(now, normal), side = now.map((c, i) => c - normal[i] * into), slide = math.hypot(side[0], side[1], side[2])
      if (slide < 1e-6) continue
      const along = side.map(c => -c / slide), a = inBody(along), hold = Math.max(0, Math.min(RUB * hit.push - hit.rub, slide / gives(at, a)))
      hit.rub += hold
      give(at, a, along, hold)
    }
  }
  return { edge, arm, worst, touched: hits.length > 0 }
}

/** What a hit of `into` m/s leaves of a propeller that has `left`. */
export const chipped = (left: number, into: number, duct: number, tough: number) => Math.max(0, left - (Math.max(0, into / tough - SOFT) / BREAKS) * (1 - 0.9 * duct))
/** What it leaves of a motor. */
export const hurt = (left: number, into: number, crash: number) => Math.max(0, left - Math.max(0, into / crash - HARD))
