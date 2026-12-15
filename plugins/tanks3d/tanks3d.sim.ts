// tanks3d, the server half: tracked vehicles, driven as a heavy box on two tracks. It uses no physics library, and it
// is the same on the server, on a page running ahead and in a replay: every function it calls is `plugins/math`'s, and
// everything a vehicle is doing is on its row.
//
// What a vehicle IS comes from the library's kit (`tanks3d.facts.ts`, the library's `pro-ng/kit/modern/tanks/
// TANKS3D.md`): its tracks and wheels on their arms, its hull's boxes, its turret ring and gun trunnion and their
// limits. What it DOES is the scene's, `world.tanks3d`:
//   kinds       the kinds whose rows are tracked vehicles (a seat's own `player`, a gym's `tank`)
//   gravity     m/s²
//   climb       m: the tallest rise the tracks drive up onto; a shape whose top is higher is a wall
//   grip        rise over run: the steepest slope the tracks hold; past it the tank slides down
//   vehicles    `{ <v>: Vehicle }`:
//     facts       the loader `json` entry of the vehicle's facts (the game's bake writes them from the kit)
//     pieces      the page's: each piece kind's model (`tanks3d.plugin.ts`)
//     engine      `{ forward, reverse, pivot, turn, accel, brake }`: the top track speeds forward and in reverse, m/s;
//                 the track speed a pivot turn asks (`pivot`) and the share of the speed a turn at speed puts between
//                 the tracks (`turn`); how fast a track speeds up toward what is asked and slows to it, m/s²
//     suspension  `{ frequency, damping, stop }`: each road wheel's spring, its sprung frequency in Hz under its share
//                 of the weight, its damping a ratio of critical, and its bump stop's stiffness, `stop` times the spring's
//     slew        `{ turret, gun }`, degrees a second
//     gun         `{ at, muzzle }`, for a vehicle whose gun fires: `at`, the row's field its gun is carried at (a guns3d
//                 mounted gun's path, `tanks3d.guns3d.ts`), and `muzzle`, the end of the bore in the kit's frame, metres
//   mods        `{ ground, behaviors }` (below)
//
// The row, which every seat is sent, holds:
//   vehicle             its entry in `vehicles`
//   pos, rot            where the kit's zero stands, and its turn (hull to world, a quaternion [x, y, z, w])
//   yaw, pitch, roll    the turn as three angles, radians: yaw + left, pitch + nose up, roll + right side down
//   rise, tilt          the hull's rise speed (m/s), and its pitch and roll speeds (rad/s)
//   loads               the load each wheel carries (N), right then left, back to front
//   slide               m/s: how fast it slides back down a slope too steep to hold
//   throttle, steer     −1 to 1, forward and to the left; `brake` true to hold both tracks
//   aim                 [yaw, pitch] degrees against the hull, which the turret and the gun turn toward
//   turret, gun         their angles now, degrees, the turret's + to the left, the gun's + up
//   band, travel        each track's speed (m/s) and the distance it has run (m), right then left
//   arms                each wheel's arm angle (degrees), right then left, back to front: where it meets the ground
//   grounded            whether its tracks stand on the ground
// A rule writes `throttle`, `steer`, `brake` and `aim`; tanks3d writes the rest.
//
// The hull frame is core's: +x forward, +y up, +z right. The facts' kit frame is x right, y forward, z up
// (`hullOf`); the kit's zero is the middle of the tracks' footprint on the ground.
//
// Each step, `step(me, w, dt)`:
//   1. The tracks: each eases toward the speed throttle and steer ask, at `accel`, or at `brake` where it slows. The
//      hull goes forward at their mean, less `slide`, and turns at their difference over the tracks' spacing.
//   2. The wheels: each road wheel reads the ground under it once, and its arm swings to put it there, from full bump
//      to full droop. Its spring, preloaded so the kit's rest holds the wheel's share of the weight, pushes the hull
//      by how far the wheel has risen from rest, damped by how fast; a wheel past full bump meets its bump stop, and
//      one hanging at full droop pushes nothing. Their forces, gravity, and the tracks' pull below the centre of mass
//      as they speed up or slow, step the hull's height, pitch and roll. A slope steeper than `grip` under it grows
//      `slide`, which fades on one it holds.
//   3. The walls: the hull's footprint, the rectangle round its boxes, pushed out of every solid the ground hands it
//      (a box's corners, a cylinder's circle, by `world.tanks3d.mods.behaviors`).
// The turret and the gun slew toward `aim` at their rates, within their limits.
//
// Mods (`world.tanks3d.mods`):
//   ground     `(w, feet, { step, height }) => Ground`: the ground a body whose tracks stand at y = `feet` drives on,
//              walker's (`#plugins/walker/walker.sim.ts`' `Ground`): `height(x, z)`, the highest thing under (x, z)
//              no more than `step` over the feet, and `solids(x, z, r)`, what stands in the way within r
//              (shapes3d's, standing on terrain3d's land through `world.shapes3d.mods.height`). None: flat y = 0.
//   behaviors  `() => { [word]: (shape) => Footprint }`: a solid's outline on the ground, by its word (shapes3d's).
//
// Functions:
//   step(me, w, dt)            the rule of a `kinds` row calls it every tick
//   place(me, w, pos, yaw)     the vehicle set down at [x, z] (its y the ground's) facing yaw radians, at rest
//   facts(w, v)                vehicle v's checked facts
//   muzzle(me, w)              the muzzle in the world as the row stands and the unit way the bore points: `{ from, dir }`
//   measure(me)                what a gym prints: speed, yaw, pitch and roll (degrees), band, turret, gun, arms
import type { Row, W } from '#engine/engine.ts'
import type { Footprint, Ground, Worded } from '#plugins/walker/walker.sim.ts'
import { mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'
import { centreAt, checkTracked, hullOf, type Facts } from './tanks3d.facts.ts'

export type Engine = { forward: number; reverse: number; pivot: number; turn: number; accel: number; brake: number }
export type Vehicle = { facts: string; pieces?: Record<string, any>; engine: Engine; suspension: { frequency: number; damping: number; stop: number }; slew: { turret: number; gun: number }; gun?: { at: string; muzzle: number[] } }
export type Tanks = { kinds: string[]; gravity: number; climb: number; grip: number; vehicles: Record<string, Vehicle> }
type Grounds = (w: W, feet: number, k: { step: number; height: number }) => Ground
type Footprinter = (shape: any) => Footprint

// ---------------------------------------------------------------- turns

type V = number[]
export function rotate(q: V, v: V): V {
  const [x, y, z, w] = q
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)]
}
export const aboutUp = (a: number): V => [0, math.sin(a / 2), 0, math.cos(a / 2)]
// yaw about up, then pitch about the hull's across (+z), then roll about its forward (+x)
function turnOf(yaw: number, pitch: number, roll: number): V {
  const cy = math.cos(yaw / 2), sy = math.sin(yaw / 2), cp = math.cos(pitch / 2), sp = math.sin(pitch / 2), cr = math.cos(roll / 2), sr = math.sin(roll / 2)
  // q = qy · qz(pitch) · qx(roll)
  const a = [0, sy, 0, cy], b = [0, 0, sp, cp], c = [sr, 0, 0, cr]
  const mul = (p: V, q: V): V => [p[3] * q[0] + p[0] * q[3] + p[1] * q[2] - p[2] * q[1], p[3] * q[1] - p[0] * q[2] + p[1] * q[3] + p[2] * q[0], p[3] * q[2] + p[0] * q[1] - p[1] * q[0] + p[2] * q[3], p[3] * q[3] - p[0] * q[0] - p[1] * q[1] - p[2] * q[2]]
  return mul(mul(a, b), c)
}

// ---------------------------------------------------------------- the world's numbers

const numbers = (w: W): Tanks => {
  const t = w.world.tanks3d
  if (!t) throw new Error('tanks3d: the scene has no world.tanks3d')
  return t
}
const factsMade = new WeakMap<object, Map<string, Facts>>()
export function facts(w: W, v: string): Facts {
  let all = factsMade.get(w.world)
  if (!all) factsMade.set(w.world, (all = new Map()))
  let f = all.get(v)
  if (!f) all.set(v, (f = checkTracked(json(w, vehicleOf(w, v).facts), v)))
  return f
}
function vehicleOf(w: W, v: string): Vehicle {
  const it = numbers(w).vehicles?.[v]
  if (!it) throw new Error(`tanks3d has no vehicle ${v}: world.tanks3d.vehicles has ${Object.keys(numbers(w).vehicles ?? {}).join(', ')}`)
  return it
}

// What a vehicle's facts give the step, worked out once: the tracks' spacing across, the hull's footprint [back,
// front, half across] and its height, its mass, its centre of mass [forward, up] (hull frame) and its inertia in
// pitch and roll, each part's box taken whole.
type Shape = { gauge: number; foot: number[]; height: number; mass: number; com: number[]; pitchI: number; rollI: number }
const shapesMade = new WeakMap<Facts, Shape>()
function shapeOf(f: Facts): Shape {
  let s = shapesMade.get(f)
  if (s) return s
  const parts = [f.hull, f.turret, f.gun].filter(p => !!p) as { mass: number; com: number[]; size: number[] }[]
  const mass = parts.reduce((m, p) => m + p.mass, 0)
  const com = [parts.reduce((a, p) => a + p.mass * p.com[1], 0) / mass, parts.reduce((a, p) => a + p.mass * p.com[2], 0) / mass]
  const [across, along, up] = f.hull.size
  const boxes = f.hull.boxes
  const foot = [Math.min(...boxes.map(b => b.at[1] - b.size[1] / 2)), Math.max(...boxes.map(b => b.at[1] + b.size[1] / 2)), Math.max(...boxes.map(b => Math.abs(b.at[0]) + b.size[0] / 2))]
  const height = Math.max(...boxes.map(b => b.at[2] + b.size[2] / 2))
  s = { gauge: Math.abs(f.tracks[0].x - f.tracks[1].x), foot, height, mass, com, pitchI: (mass * (along * along + up * up)) / 12, rollI: (mass * (across * across + up * up)) / 12 }
  shapesMade.set(f, s)
  return s
}

const flat: Ground = { height: () => 0, solids: () => [] }
function groundOf(w: W, feet: number, step: number, height: number): Ground {
  const ground = mod<Grounds>(w.world, 'tanks3d', 'ground')
  return ground ? ground(w, feet, { step, height }) : flat
}
const behaviorsMade = new WeakMap<object, Record<string, Footprinter>>()
function footprintOf(w: W, s: Worded): Footprint {
  let all = behaviorsMade.get(w.world)
  if (!all) {
    all = {}
    for (const m of modsOf<() => Record<string, Footprinter>>(w.world, 'tanks3d', 'behaviors')) Object.assign(all, m())
    behaviorsMade.set(w.world, all)
  }
  const word = Object.keys(s).find(k => k !== 'kind' && k !== 'id')!
  const b = all[word]
  if (!b) throw new Error(`tanks3d has no behavior for a solid of the word ${word}: no plugin world.tanks3d.mods.behaviors names delivers it`)
  return b(s[word])
}

// ---------------------------------------------------------------- place, step

export function place(me: Row, w: W, at: number[], yaw: number) {
  const f = facts(w, me.data.vehicle)
  const d = me.data
  d.pos = [at[0], groundOf(w, Infinity, Infinity, shapeOf(f).height).height(at[0], at[1]), at[1]]
  Object.assign(d, { yaw, pitch: 0, roll: 0, rise: 0, tilt: [0, 0], slide: 0, rot: aboutUp(yaw), band: [0, 0], travel: [0, 0], grounded: true })
  d.arms = f.tracks.map(tr => tr.wheels.map(wh => wh.arm.rest))
  d.loads = f.tracks.map(tr => tr.wheels.map(() => 0))
}

// The angle toward `to` from `at`, `rate` degrees a second at most, held within `limits` (null: all the way round,
// the shorter way).
function slew(at: number, to: number, rate: number, dt: number, limits: number[] | null): number {
  let d = to - at
  if (!limits) d = ((((d + 180) % 360) + 360) % 360) - 180
  let out = at + Math.max(-rate * dt, Math.min(rate * dt, d))
  if (limits) out = Math.max(limits[0], Math.min(limits[1], out))
  else out = ((((out + 180) % 360) + 360) % 360) - 180
  return out
}

const toward = (v: number, want: number, up: number, down: number, dt: number) => {
  const rate = Math.abs(want) > Math.abs(v) && Math.sign(want) !== -Math.sign(v) ? up : down
  return v + Math.max(-rate * dt, Math.min(rate * dt, want - v))
}

export function step(me: Row, w: W, dt: number) {
  const t = numbers(w), d = me.data
  const v = vehicleOf(w, d.vehicle), f = facts(w, d.vehicle), e = v.engine, s = shapeOf(f)
  if (!d.arms?.length) throw new Error(`tanks3d: ${me.kind} ${me.id} was never placed (tanks3d's place)`)
  if (f.turret) d.turret = slew(d.turret ?? 0, d.aim?.[0] ?? 0, v.slew.turret, dt, f.turret.traverse)
  if (f.gun) d.gun = slew(d.gun ?? 0, d.aim?.[1] ?? 0, v.slew.gun, dt, f.gun.elevation)

  // 1. the tracks, and the hull's way across the ground
  const throttle = Math.max(-1, Math.min(1, d.throttle ?? 0)), steer = Math.max(-1, Math.min(1, d.steer ?? 0))
  const cmd = d.brake ? 0 : throttle * (throttle >= 0 ? e.forward : e.reverse)
  const turnBy = d.brake ? 0 : e.pivot * (1 - Math.abs(throttle)) + e.turn * Math.abs(cmd)
  const want = [cmd + steer * turnBy, cmd - steer * turnBy] // right, left: steering left runs the right track faster
  const band = [0, 1].map(i => toward(d.band[i], want[i], e.accel, e.brake, dt))
  const speed = (band[0] + band[1]) / 2 - d.slide
  let yaw = d.yaw + ((band[0] - band[1]) / s.gauge) * dt
  let x = d.pos[0] + math.cos(yaw) * speed * dt, z = d.pos[2] - math.sin(yaw) * speed * dt

  // 2. the wheels on the ground under them, each a spring between it and the hull
  const ground = groundOf(w, d.pos[1], t.climb, s.height)
  const rot0 = turnOf(yaw, d.pitch, d.roll)
  let y = d.pos[1]
  const wheels = f.tracks.reduce((n, tr) => n + tr.wheels.length, 0)
  const share = s.mass / wheels, omega = 2 * Math.PI * v.suspension.frequency
  const k = share * omega * omega, c = 2 * v.suspension.damping * Math.sqrt(k * share)
  let lift = 0, pitchT = 0, rollT = 0, grounded = false
  const arms: number[][] = [], loads: number[][] = []
  f.tracks.forEach((tr, si) => {
    arms.push([]); loads.push([])
    tr.wheels.forEach((wh, kw) => {
      const height = (deg: number) => centreAt(wh.arm, deg)[1]
      const [fx, rest] = centreAt(wh.arm, wh.arm.rest)
      const at = rotate(rot0, [fx, rest, tr.x])
      // the wheel centre's height in the hull frame that puts the wheel on the ground under it
      const need = rest + ground.height(x + at[0], z + at[2]) + wh.radius + tr.thickness - (y + at[1])
      const a = Math.max(wh.arm.bump, Math.min(wh.arm.droop, (Math.asin(Math.max(-1, Math.min(1, (wh.arm.pivot[1] - need) / wh.arm.length))) * 180) / Math.PI))
      let load = 0
      if (need >= height(wh.arm.droop)) {
        const risen = height(a) - rest, rate = (height(a) - height(d.arms[si][kw])) / dt
        load = Math.max(0, share * t.gravity + k * risen + c * rate)
        if (need > height(wh.arm.bump)) load += v.suspension.stop * k * (need - height(wh.arm.bump))
        grounded = true
      }
      arms[si].push(a); loads[si].push(load)
      lift += load
      pitchT += load * (fx - s.com[0])
      rollT -= load * tr.x
    })
  })
  // the tracks pull at the ground, under the centre of mass: speeding up sits the hull back, slowing tips it forward
  pitchT += s.mass * ((band[0] + band[1]) / 2 - (d.band[0] + d.band[1]) / 2) / dt * s.com[1]
  let rise = d.rise + (lift / s.mass - t.gravity) * dt
  y += rise * dt
  const tilt = [d.tilt[0] + (pitchT / s.pitchI) * dt, d.tilt[1] + (rollT / s.rollI) * dt]
  const pitch = d.pitch + tilt[0] * dt, roll = d.roll + tilt[1] * dt
  // a slope steeper than grip slides it back down; one it holds stops the slide
  const grade = math.tan(pitch)
  if (grounded && Math.abs(grade) > t.grip) d.slide += t.gravity * (math.sin(pitch) - Math.sign(grade) * t.grip * math.cos(pitch)) * dt
  else d.slide = toward(d.slide, 0, e.brake, e.brake, dt)

  // 3. the walls: the hull's footprint pushed out of every solid in its way
  const [back, front, half] = s.foot
  const fwd = [math.cos(yaw), -math.sin(yaw)], right = [math.sin(yaw), math.cos(yaw)]
  const reach = Math.max(-back, front, half) + 1
  for (const solid of ground.solids(x, z, reach)) {
    const out = pushOut(footprintOf(w, solid), x, z, fwd, right, back, front, half)
    if (!out) continue
    x += out[0]; z += out[1]
    // what drove into it stops: the tracks lose the speed they had into the wall
    const into = (fwd[0] * out[0] + fwd[1] * out[1]) * Math.sign(speed)
    if (into < 0) for (const i of [0, 1]) band[i] = 0
  }

  const rot = turnOf(yaw, pitch, roll)

  d.pos = [x, y, z]
  d.yaw = yaw; d.pitch = pitch; d.roll = roll; d.rise = rise; d.tilt = tilt; d.rot = rot
  d.arms = arms; d.loads = loads
  d.band = band; d.travel = [d.travel[0] + band[0] * dt, d.travel[1] + band[1] * dt]
  d.grounded = grounded
}

// How far the hull's footprint (the rectangle `back` to `front` along `fwd` and `half` either side along `right`, its
// middle at x, z) must move to stand clear of a solid's footprint, or undefined where it is clear: the shallowest way
// out, along a side of the solid where a corner of the hull is inside it, or along a side of the hull where a corner
// of the solid is inside the hull.
function pushOut(s: Footprint, x: number, z: number, fwd: number[], right: number[], back: number, front: number, half: number): number[] | undefined {
  const b = back
  // the solid in the hull's frame: (along, across)
  const local = (p: number[]) => { const rx = p[0] - x, rz = p[1] - z; return [rx * fwd[0] + rz * fwd[1], rx * right[0] + rz * right[1]] }
  const world = (a: number, c: number) => [a * fwd[0] + c * right[0], a * fwd[1] + c * right[1]]
  let best: number[] | undefined, deepest = 0
  const take = (depth: number, dir: number[]) => { if (depth > deepest) { deepest = depth; best = [dir[0] * depth, dir[1] * depth] } }
  // a solid's corner, grown by its round, inside the hull: out the hull's nearest side
  for (const p of s.points) {
    const [a, c] = local(p), r = s.round
    if (a < b - r || a > front + r || c < -half - r || c > half + r) continue
    const sides: [number, number[]][] = [[front + r - a, world(-1, 0)], [a - b + r, world(1, 0)], [half + r - c, world(0, -1)], [c + half + r, world(0, 1)]]
    let near = sides[0]
    for (const sd of sides) if (sd[0] < near[0]) near = sd
    take(near[0], near[1])
  }
  // a corner of the hull inside a solid with sides: out the solid's nearest side
  if (s.points.length > 2) {
    let area = 0
    for (let i = 0; i < s.points.length; i++) { const p = s.points[i], q = s.points[(i + 1) % s.points.length]; area += p[0] * q[1] - q[0] * p[1] }
    const sign = area >= 0 ? 1 : -1
    for (const [a, c] of [[b, -half], [b, half], [front, -half], [front, half]]) {
      const o = world(a, c), px = x + o[0], pz = z + o[1]
      let inside = true, near = Infinity, dir = [0, 0]
      for (let i = 0; i < s.points.length; i++) {
        const p = s.points[i], q = s.points[(i + 1) % s.points.length]
        const ex = q[0] - p[0], ez = q[1] - p[1], len = Math.hypot(ex, ez)
        const n = [(ez / len) * sign, (-ex / len) * sign]
        const out = (px - p[0]) * n[0] + (pz - p[1]) * n[1]
        if (out > 0) { inside = false; break }
        if (-out < near) { near = -out; dir = n }
      }
      if (inside) take(near, dir)
    }
  }
  return best
}

// ---------------------------------------------------------------- the muzzle

// The muzzle and the bore's way in the world: in the kit's frame turned about the trunnion's line across (kit x) by
// `gun` (+ up) and about the ring's upright line (kit z) by `turret` (+ left), laid onto the hull's frame, turned by
// `rot` and set at `pos`.
export function muzzle(me: Row, w: W): { from: number[]; dir: number[] } {
  const d = me.data
  const v = vehicleOf(w, d.vehicle)
  if (!v.gun) throw new Error(`tanks3d: the vehicle ${d.vehicle} has no gun: world.tanks3d.vehicles.${d.vehicle}.gun is { at, muzzle }`)
  const f = facts(w, d.vehicle)
  if (!f.gun || !f.turret) throw new Error(`tanks3d: the vehicle ${d.vehicle}'s facts give no turret and gun for its muzzle to stand on`)
  const g = (d.gun * Math.PI) / 180, t = (d.turret * Math.PI) / 180
  const cg = math.cos(g), sg = math.sin(g), ct = math.cos(t), st = math.sin(t)
  const raise = (p: number[]) => [p[0], p[1] * cg - p[2] * sg, p[1] * sg + p[2] * cg]
  const traverse = (p: number[]) => [p[0] * ct - p[1] * st, p[0] * st + p[1] * ct, p[2]]
  const tr = f.gun.trunnion, ring = f.turret.ring
  const m = v.gun.muzzle
  const onGun = raise([m[0] - tr[0], m[1] - tr[1], m[2] - tr[2]])
  const onTurret = traverse([onGun[0] + tr[0] - ring[0], onGun[1] + tr[1] - ring[1], onGun[2] + tr[2] - ring[2]])
  const kit = [onTurret[0] + ring[0], onTurret[1] + ring[1], onTurret[2] + ring[2]]
  const way = traverse(raise([0, 1, 0]))
  const at = rotate(d.rot, hullOf(kit))
  return { from: [d.pos[0] + at[0], d.pos[1] + at[1], d.pos[2] + at[2]], dir: rotate(d.rot, hullOf(way)) }
}

// ---------------------------------------------------------------- what a gym reads

export function measure(me: Row) {
  const d = me.data
  const deg = (r: number) => (r * 180) / Math.PI
  return {
    speed: (d.band[0] + d.band[1]) / 2 - d.slide,
    yaw: deg(d.yaw), pitch: deg(d.pitch), roll: deg(d.roll),
    band: d.band, arms: d.arms, loads: d.loads, turret: d.turret, gun: d.gun, slide: d.slide, grounded: d.grounded,
    centre: [...d.pos],
  }
}
