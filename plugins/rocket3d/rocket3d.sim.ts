// The rule half of rocket3d: a rocket that flies by the parts it is made of. A rocket is a list of parts and where each is,
// and that list is all there is to give: `derive` works its weight, its middle of weight, its push and how it turns out of
// it, so a part put on or taken off changes how it looks and how it flies at once. It holds nothing between steps:
// everything a rocket is doing is on its row.
//
// THE PARTS. `rocket3d.parts.json` has each kind of part once, by the name of the item3d item it is drawn as, metres and kg
// from the item's own zero, +y up the rocket:
//   mass     its weight with no fuel in it.
//   liquid   a tank's: the liquid fuel it holds full.
//   solid    a solid motor's: the solid fuel it holds full, for its own `engine` to burn.
//   span     [foot, head], how far along the rocket it reaches.
//   radius   how far round its own middle its weight reaches.
//   out      a fin's, and an arm's that holds a booster: how far out from the skin its middle is.
//   engine   an engine's: `thrust`, N; `burn`, the kg of fuel it burns a second wide open; `pivot` and `rear`, how far under
//            its zero its nozzle turns and its exhaust leaves it; `bell`, how wide its mouth is; `tilt`, the degrees its
//            nozzle turns each way, 0 for a solid motor's.
//   flap     a fin's: the degrees its flap turns each way.
//
// THE SCENE gives `world.rocket3d`:
//   rockets       by name, each `{ parts: [{ part, at, turn }] }`: `part`, a kind of part; `at`, [x, y, z] metres, where its
//                 zero is, +y up the rocket; `turn`, degrees round the rocket's long axis, left out for none.
//   gravity       m/s².
//   throttleRate  lever travel a second while it is pushed.
//   steer         `{ answer, turn, roll }`: 1/s, how quickly a rocket comes to the turn asked, and the seconds of its engines'
//                 full tilt that full stick turns its nose at, and rolls it at.
//   grip          1/s, how quickly it comes to fly the way it points.
//   kinds         the kinds whose rows are rockets, which the page half draws and throws exhaust from.
//   navball       true puts the nav ball on the screen (`rocket3d.navball.ts`).
//   fuel          true puts the fuel panel on the screen (`rocket3d.fuel.ts`).
//
// A ROW holds `type`, the rocket; `pos`, its middle of weight; `rot`, body to world; `vel`, m/s; `spin`, rad/s, body; the
// stick `pitch`, `roll` and `yaw`, -1 to 1; `throttle`, 0 to 1, and `throttling`, which way the lever is pushed; `ignited`,
// whether it has been launched; `steer`, [pitch, yaw, roll], the stick as its nozzles and flaps have come to it;
// `ground`, the ground's height under it, which its exhaust spreads along (`rocket3d.particle3d.ts`); and `fuel`,
// `{ liquid, solid }`, the kg left in it. A rule writes the stick and `throttling`.
//
// THE FUEL is the rocket's, never an engine's or a tank's. `liquid` is one amount, as much as all its tanks hold, and every
// engine but a solid motor's burns from it, by the lever. `solid` has an amount for each solid motor, in the order of the
// list, which that motor alone burns: wide open from launch until it is gone, whatever the lever does. Each step the rocket
// takes off what its engines burned. It weighs what its parts weigh and the fuel left in it, its tanks draining evenly, and
// an engine pushes with nothing once its fuel is gone.
//
// THE FLIGHT. Its engines push it along its nose once it is launched, and its weight pulls it down. An engine
// that pushes to one side of the middle of weight turns it. The stick turns it, engines burning or not, at the rate its
// engines' tilt could swing its weight at: more push or a longer arm turns it faster, more weight or a longer rocket slower.
// Let go, it stops turning and holds where it points. The part of its speed across its nose dies away by `grip`, so it flies
// the way it points. The ground holds it up.
//
// FRAMES. World: y up, metres. Body: −Z the nose, +X its right, +Y its roof, its zero the middle of weight of the full rocket,
// which stays put as the fuel burns. Built, as the list has it, +y is the nose: a built [x, y, z] is the body's [x, z, −y].
import * as math from '#plugins/math/math.sim.ts'
import catalogue from './rocket3d.parts.json' with { type: 'json' }

export type Vec3 = number[]
export type Quat = [x: number, y: number, z: number, w: number]
export type Engine = { thrust: number; burn: number; pivot: number; rear: number; bell: number; tilt: number }
export type Part = { mass: number; liquid?: number; solid?: number; span: number[]; radius: number; out?: number; engine?: Engine; flap?: number }
export type Placed = { part: string; at: Vec3; turn?: number }
export type Rocket = { parts: Placed[] }
export type Rockets = {
  gravity: number; throttleRate: number; grip: number
  steer: { answer: number; turn: number; roll: number }
  kinds: string[]; navball?: boolean; fuel?: boolean
  rockets: Record<string, Rocket>
}
/** The fuel in a rocket, kg: `solid` that of each of its solid motors, in the order of its list. */
export type Fuel = { liquid: number; solid: number[] }
/** What a rocket's row carries. */
export type Flying = {
  type: string; pos: Vec3; rot: Quat; vel: Vec3; spin: Vec3
  pitch: number; roll: number; yaw: number; throttle: number; throttling: number
  ignited: boolean; steer: Vec3; ground: number; fuel: Fuel
}
/** One of a rocket's engines where it is: `index` its place in the list, `at` its zero in the body frame, and for a solid
 *  motor `motor`, its place in the rocket's `fuel.solid`. */
export type Mounted = Engine & { index: number; at: Vec3; motor?: number }
/** What a rocket's parts come to with the fuel in it: `mass`, kg; `middle`, its middle of weight as built, full; `inertia`, kg·m²
 *  about each body axis; `thrust`, N, every engine wide open; `turn`, rad/s full stick turns it at about each body axis; `foot`,
 *  m from its middle down to what it stands on; `length`, m, end to end. */
export type Derived = {
  mass: number; middle: Vec3; inertia: Vec3; thrust: number; turn: Vec3
  foot: number; length: number; engines: Mounted[]
}

const RAD = Math.PI / 180
const PARTS: Record<string, Part> = catalogue
const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)
export const partOf = (name: string): Part => PARTS[name]

// ---------------------------------------------------------------- quaternions (body to world)

/** v turned by q. */
export function rotate(q: Quat, v: Vec3): Vec3 {
  const [qx, qy, qz, qw] = q
  const tx = 2 * (qy * v[2] - qz * v[1]), ty = 2 * (qz * v[0] - qx * v[2]), tz = 2 * (qx * v[1] - qy * v[0])
  return [v[0] + qw * tx + qy * tz - qz * ty, v[1] + qw * ty + qz * tx - qx * tz, v[2] + qw * tz + qx * ty - qy * tx]
}
/** A world vector in the body frame. */
export const unrotate = (q: Quat, v: Vec3) => rotate([-q[0], -q[1], -q[2], q[3]], v)
/** q advanced by body rates over dt, renormalised. */
export function spinBy(q: Quat, [wx, wy, wz]: Vec3, dt: number): Quat {
  const [x, y, z, w] = q, h = dt * 0.5
  const nx = x + h * (w * wx + y * wz - z * wy)
  const ny = y + h * (w * wy + z * wx - x * wz)
  const nz = z + h * (w * wz + x * wy - y * wx)
  const nw = w - h * (x * wx + y * wy + z * wz)
  const n = math.hypot(nx, ny, nz, nw)
  return [nx / n, ny / n, nz / n, nw / n]
}
/** The nose `heading` radians clockwise from −Z seen from above and `pitch` radians up, its right level. */
export function fromAttitude(heading: number, pitch: number): Quat {
  const y = math.sin(-heading / 2), w = math.cos(-heading / 2), s = math.sin(pitch / 2), c = math.cos(pitch / 2)
  return [w * s, y * c, -y * s, w * c]
}

// ---------------------------------------------------------------- what the parts come to

/** A built point in the body frame of the rocket whose middle of weight is `middle`. */
const inBody = (middle: Vec3, [x, y, z]: Vec3): Vec3 => [x - middle[0], z - middle[2], middle[1] - y]

/** The fuel a rocket's parts hold. */
export const full = (r: Rocket): Fuel => ({
  liquid: r.parts.reduce((s, p) => s + (partOf(p.part).liquid ?? 0), 0),
  solid: r.parts.flatMap(p => partOf(p.part).solid ?? []),
})

/** Everything a rocket flies by, worked out from its list of parts and the `fuel` left in it, full when it is left out. */
export function derive(r: Rocket, steer: Rockets['steer'], fuel = full(r)): Derived {
  const share = fuel.liquid / full(r).liquid
  let motors = 0
  const list = r.parts.map((p, index) => {
    const part = partOf(p.part), a = (p.turn ?? 0) * RAD, out = part.out ?? 0
    const mid = [p.at[0] - out * math.sin(a), p.at[1] + (part.span[0] + part.span[1]) / 2, p.at[2] - out * math.cos(a)]
    const motor = part.solid ? motors++ : undefined, whole = part.mass + (part.liquid ?? part.solid ?? 0)
    const now = part.mass + (part.liquid ? part.liquid * share : motor === undefined ? 0 : fuel.solid[motor])
    return { ...part, index, at: p.at, mid, motor, whole, now }
  })
  const mass = list.reduce((s, p) => s + p.now, 0), whole = list.reduce((s, p) => s + p.whole, 0)
  const middle = [0, 1, 2].map(i => list.reduce((s, p) => s + p.whole * p.mid[i], 0) / whole)
  const inertia = [0, 0, 0]
  for (const p of list) {
    const [x, y, z] = inBody(middle, p.mid), long = p.span[1] - p.span[0]
    // its own, as a drum standing up the rocket, and its weight's by how far it is from the middle
    const across = p.now * (3 * p.radius * p.radius + long * long) / 12
    inertia[0] += across + p.now * (y * y + z * z)
    inertia[1] += across + p.now * (x * x + z * z)
    inertia[2] += p.now * p.radius * p.radius / 2 + p.now * (x * x + y * y)
  }
  const engines = list.flatMap(p => (p.engine ? [{ ...p.engine, index: p.index, at: inBody(middle, p.at), motor: p.motor }] : []))
  let thrust = 0, swing = 0, twist = 0
  for (const e of engines) {
    const side = e.thrust * math.sin(e.tilt * RAD) // N, its push across the rocket with its nozzle all the way over
    thrust += e.thrust
    swing += side * Math.abs(e.at[2] + e.pivot)
    twist += side * (math.hypot(e.at[0], e.at[1]) + e.bell / 2)
  }
  const low = Math.min(...list.map(p => p.at[1] + p.span[0]))
  return {
    mass, middle, inertia, thrust, engines,
    turn: [steer.turn * swing / inertia[0], steer.turn * swing / inertia[1], steer.roll * twist / inertia[2]],
    foot: middle[1] - low, length: Math.max(...list.map(p => p.at[1] + p.span[1])) - low,
  }
}
/** What rocket `type` of the scene flies by, with `fuel` left in it. */
export const derivedOf = (R: Rockets, type: string, fuel?: Fuel) => derive(R.rockets[type], R.steer, fuel)

/** The way an engine's exhaust leaves it, body, with the rocket's `steer`, and how far over its nozzle is, -1 to 1 of its tilt,
 *  toward the body's right and its roof. The nozzles of engines round the middle go round it to roll the rocket. */
export function nozzleOf(e: Mounted, [pitch, yaw, roll]: Vec3): { dir: Vec3; right: number; roof: number } {
  const off = math.hypot(e.at[0], e.at[1]) || 1
  const x = yaw - (roll * e.at[1]) / off, y = pitch + (roll * e.at[0]) / off, most = Math.max(1, math.hypot(x, y))
  const right = x / most, roof = y / most
  const dir = [math.sin(right * e.tilt * RAD), math.sin(roof * e.tilt * RAD), 1], long = math.hypot(dir[0], dir[1], dir[2])
  return { dir: dir.map(v => v / long), right, roof }
}

// ---------------------------------------------------------------- the flight

/** The button: its engines lit, its solid motors wide open and the others for the lever to work. */
export const launch = (p: Flying) => { p.ignited = true }
/** How open engine `e` of it is, 0 to 1: the lever's, or 1 for a solid motor; 0 until it is launched and once its fuel is
 *  gone. */
export function burning(p: Flying, e: Mounted) {
  if (!p.ignited) return 0
  if (e.motor === undefined) return p.fuel.liquid > 0 ? p.throttle : 0
  return p.fuel.solid[e.motor] > 0 ? 1 : 0
}

/** Its engines' push right now over its weight: above 1, straight up, it leaves the ground. */
export const pushOver = (p: Flying, d: Derived, gravity: number) => d.engines.reduce((s, e) => s + e.thrust * burning(p, e), 0) / (d.mass * gravity)

/** Rocket `type` stood on the ground at `x`, `z`, its roof toward `heading`, full, unlit, its lever down. */
export function ready(p: Flying, R: Rockets, type: string, [x, z]: number[], heading: number, ground: (x: number, z: number) => number) {
  Object.assign(p, {
    type, pos: [x, ground(x, z) + derivedOf(R, type).foot, z], rot: fromAttitude(heading, Math.PI / 2), vel: [0, 0, 0], spin: [0, 0, 0],
    pitch: 0, roll: 0, yaw: 0, throttle: 0, throttling: 0, ignited: false, steer: [0, 0, 0], ground: ground(x, z), fuel: full(R.rockets[type]),
  } satisfies Flying)
}

/** One step of a rocket, in place, over `ground`. */
export function step(p: Flying, R: Rockets, dt: number, ground: (x: number, z: number) => number) {
  const d = derivedOf(R, p.type, p.fuel), answer = Math.min(1, R.steer.answer * dt)
  p.throttle = clamp(p.throttle + p.throttling * R.throttleRate * dt, 0, 1)
  const stick = [p.pitch, p.yaw, p.roll]
  p.steer = p.steer.map((v, i) => v + (stick[i] - v) * answer)
  const ask = [p.pitch * d.turn[0], -p.yaw * d.turn[1], -p.roll * d.turn[2]]
  // its engines: their push, how they turn it by where they push, and what each burns of the one amount it burns from
  let thrust = 0
  const pull = [0, 0, 0], left = { liquid: p.fuel.liquid, solid: [...p.fuel.solid] }
  for (const e of d.engines) {
    const open = burning(p, e), burned = e.burn * open * dt
    thrust += e.thrust * open
    pull[0] -= e.thrust * open * e.at[1] / d.inertia[0]
    pull[1] += e.thrust * open * e.at[0] / d.inertia[1]
    if (e.motor === undefined) left.liquid = Math.max(0, left.liquid - burned)
    else left.solid[e.motor] = Math.max(0, left.solid[e.motor] - burned)
  }
  p.fuel = left
  const stood = p.rot, was = p.pos
  p.spin = p.spin.map((v, i) => v + (ask[i] - v) * answer + pull[i] * dt)
  p.rot = spinBy(stood, p.spin, dt)
  const nose = rotate(p.rot, [0, 0, -1]), push = thrust / d.mass
  const vel = nose.map((v, i) => p.vel[i] + (v * push - (i === 1 ? R.gravity : 0)) * dt)
  const along = vel[0] * nose[0] + vel[1] * nose[1] + vel[2] * nose[2], keep = math.exp(-R.grip * dt)
  p.vel = vel.map((v, i) => nose[i] * along + (v - nose[i] * along) * keep)
  p.pos = was.map((v, i) => v + p.vel[i] * dt)
  p.ground = ground(p.pos[0], p.pos[2])
  if (p.pos[1] - d.foot > p.ground) return
  // the ground holds it up, still, until its push lifts it
  p.vel = [0, 0, 0]
  p.spin = [0, 0, 0]
  p.rot = stood
  p.pos = [was[0], ground(was[0], was[2]) + d.foot, was[2]]
}
