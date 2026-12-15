// flight3d's helicopter: a single main rotor with a tail rotor, flown as forces and moments, beside the
// fixed-wing plane of `flight3d.sim.ts`, whose air, ground, quaternions, skids (its `Gear`) and crash rules it
// shares. A row whose `type` names an entry of `world.flight3d.helicopters` is flown by `stepHeli` here; `step`
// sends it here. Like a plane it holds no memory off its row, so the server, a predicting page and a replay fly
// the identical helicopter.
//
// A helicopter's row carries a plane's `type`, `pos`, `rot`, `vel`, `spin`, `press`, `crashed`, its stick
// (`pitch` and `roll` the cyclic, `yaw` the pedals, each -1 to 1) and `throttling` (which way the collective
// is being pushed, -1 to 1), and its own:
//   collective   the lever, 0 to 1, held where it is left: the blades' pitch from `rotor.collectiveLow` to
//                `rotor.collectiveHigh`, moved at `rotor.collectiveRate` a second times `throttling`.
//   rotor        the main rotor's speed, rad/s.
//   flapFore, flapSide   the disc's tilt off the mast, rad: aft and right positive.
//   engine       the engine running (a rule writes it).
//   spool        how much of its power the engine can give, 0 to 1: it rises over `engine.start` seconds
//                while it runs, and is 0 the moment it stops.
//   aid          the stability aid on (a rule writes it).
//   heading      the heading the aid holds while the pedals are centred, rad clockwise from −Z seen from above.
// A plane's other fields (`gear` 1, the rest 0) stay on the row unread but `gear`, which `contact` reads.
//
// What never changes is its entry of `world.flight3d.helicopters`, `{ rotor, tail, engine, body, fin,
// elevator, aid, gear, look }` (`Helicopter`, below), and two numbers of `world.flight3d.materials` a plane does
// not use: `powerDensity` (W of engine a kg) and `bladeDensity` (kg a m² of blade). Its mass is priced from its
// parts as a plane's is: `body.structureMass`, the engine's `power` over `powerDensity`, and the blades' area
// times `bladeDensity` (`heliOf`).
//
// THE ROTOR is one disc (blade-element momentum theory, uniform inflow; Padfield, Helicopter Flight Dynamics,
// ch. 3). Its tip runs at V = Ω·R. The air through it, in the disc's own frame, is λ = (w + v_i) / V (down
// through the disc positive), w the hub's speed along the disc's axis (a climb positive) and v_i the induced
// flow; μ its speed across the disc over V. The blades' pitch at the root is θ0 (the collective), twisted
// `twist` rad root to tip, so
//   C_T = (σ a / 2) · (θ0 (1/3 + μ²/2) + twist (1 + μ²) / 4 − λ / 2)
//   λ_i = k · C_T / (2 √(μ² + λ²))
// solved together by halving, `rotor.rounds` rounds, σ the solidity (blades·chord / π R) and a the
// blades' `lift` slope. The thrust T = ρ A V² C_T is along the disc's axis at the hub. Everything a helicopter
// does in the air follows from these:
//   - translational lift: λ_i falls as μ grows, so the rotor needs less pitch, and less power, at speed;
//   - altitude: ρ falls;
//   - ground effect: k, the share of the induced flow left near the ground (`groundShare`), Hayden's fit
//     1 / (groundEffect[0] + groundEffect[1] (2R/z)²), z the hub's height over the ground, gone above `groundReach`
//     diameters and as the air across the disc carries the wake away;
//   - the torque the rotor takes, Q = ρ A V² R (σ cd0 (1 + 4.6 μ²) / 8 + λ C_T): with air coming up through the
//     disc (a descent, the engine out) λ C_T is below nothing and the air drives the rotor: autorotation.
// Its speed Ω is its own: I Ω̇ = Q_engine − Q − Q_tail·ratio, `rotor.inertia` I. Its blades stall past a loading
// C_T/σ of `rotor.loading` (each rotor's thrust coefficient is held under σ·loading, smoothly, by a tanh), so the
// most a rotor can lift falls with the square of its speed and a rotor run down cannot hold the helicopter up
// whatever the collective; it is held at
// most `rotor.most` of the governed speed.
// Settling with power (the vortex ring): descending along its axis at from `ring.from` to `ring.to` times the
// hover's induced speed √(T / 2ρA), with less than `ring.speed` of μ, its thrust is cut by up to `ring.loss`
// (a bell over that band, gone as μ grows), so more collective does not stop the sink.
// It also drags across its disc, H = ρ A V² σ cd0 μ / 4, against the air going across it.
//
// THE DISC'S TILT. The cyclic tilts the disc `rotor.cyclicFore` rad aft at full back stick (+pitch) and
// `rotor.cyclicSide` right at full right stick (+roll). It flaps back from the air across it, away from the way
// the hub goes, μ (8/3 θ0 + 2 twist − 2λ) / (1 − μ²/2), and, from its coning β0 = γ (θ0/8 + twist/10 − λ/6),
// to the right of that way (a rotor turning counterclockwise seen from above), (4/3) μ β0 / (1 + μ²/2); and it lags
// the airframe's turn, tilting −16 q / (γΩ) against a pitch rate q and likewise a roll rate. It chases what all
// that adds up to at the flapping time constant 16 / (γΩ), γ the Lock number `rotor.lock`, within `flapMost`.
// The rotor teeters, so it carries no moment of its own at the hub: the thrust, tilted with the disc, at the hub
// `rotor.hub` (body frame) above the centre of mass, is what pitches and rolls the helicopter.
//
// THE TAIL ROTOR is the same disc on its own `radius`, `chord`, `blades`, `lift`, `cd0` and no twist, turned at
// `tail.ratio` times the main rotor's speed by its gearbox, its axis along +X body at `tail.at`. Its blades'
// pitch is `tail.pitch0` less `tail.pitch` times the pedals (+yaw, nose right, takes pitch off), so it pushes
// the tail right and holds the main shaft's torque, which turns the airframe nose right: the more collective,
// the more pedal. Its torque, times `ratio`, loads the main rotor's shaft. The airframe feels the main shaft's
// torque, what the gearbox gives it, the engine's torque less the tail's: steady, the rotor's own torque; the
// engine out, almost nothing, so the airframe does not yaw with the collective in an autorotation.
//
// THE ENGINE is a governed turboshaft driving the rotor through a freewheel: running, it gives
// gov·(Ω_gov − Ω), never below nothing (the freewheel) and never more than its power, `engine.power` falling
// with the air's density as a plane's thrust does, times `spool`, over Ω (held at a third of the governed speed
// and above, a starter's torque); stopped, nothing.
//
// THE BODY drags in each of its axes, `body.drag` [side, top, front] m² each times the air's push along that
// axis; the top's push is the main rotor's downwash, `body.wash` of v_i, as well as the airframe's own. The
// `fin` (a vertical surface, its normal +X) and the `elevator` (horizontal, its normal +Y), each at its point
// `at` with its `area`, its `lift` slope, a flat plate's `flat` past its `stall` angle, push across the air there
// (the airframe's velocity and its turn): so at speed it points into the wind and holds its nose's pitch. The
// 205's elevator is linked to the fore-aft cyclic: it is set `elevator.link` times the cyclic's tilt.
//
// THE AID, while `aid`, flies the cyclic and the pedals for the player, who asks it for an attitude and a turn
// (`aidWants`): the stick for the nose `aid.pitch` rad up at full back stick and `aid.bank` rad right at full right
// stick, so a stick let go asks for level; the pedals for a turn of `aid.turn` rad/s right at full right pedal. On
// each cyclic axis it gives its trim on that axis + `aid.attitude` · (the angle asked for − the angle) −
// `aid.rate` · the rate. On the pedals, in the hover (under `aid.hover` m/s, fading in from half that) it gives
// `aid.yawRate` · (the turn asked for − the turn), and, with the pedals inside `aid.free`, `aid.yaw` · (the heading
// it holds − the heading), the heading held taken afresh each step the pedals are outside it or it flies faster
// than `aid.hover`; at speed, where the fin points the nose, the pedals as they are and `aid.slip` · the sideslip,
// so a banked turn is a clean one. Each trim creeps `aid.trim` a second for each radian it is off what is asked,
// held within `aid.most`, so it holds against a steady push (the tail rotor's, the wind of its speed) instead of
// settling off it.
//   trimFore, trimSide   on the row: the aid's trim on each cyclic axis, in stick.
// With the aid off the stick and the pedals go to the rotors as they are.
//
// THE SKIDS are a plane's gear (`contact`): each skid's ends as wheels whose `roll` and `grip` are both its
// sliding friction; standing on all of them it does not move at all while what pushes it along the ground, and what
// turns it, are less than that friction can hold. Its `touch` points are the rotor's rim, the tail rotor, the
// stinger and the fin; it crashes as a plane does. A crashed helicopter's engine stops and its rotor stands still.
// `levelPower`, `hoverPower`, `heliTopSpeed` and `hoverCeiling` work out, off the same disc, the power it needs
// level at a speed and in the hover, how fast it flies and how high it hovers, for a menu or a trim.
import * as math from '#plugins/math/math.sim.ts'
import {
  contact, densityAt, impact, normalOf, rotate, spinBy, smootherstep, unrotate,
  type Flight, type Gear, type Materials, type Plane, type Quat, type Vec3,
} from './flight3d.sim.ts'

export type Disc = { radius: number; chord: number; blades: number; lift: number; cd0: number }
export type MainRotor = Disc & {
  twist: number; lock: number; speed: number; inertia: number; hub: Vec3
  cyclicFore: number; cyclicSide: number
  collectiveLow: number; collectiveHigh: number; collectiveRate: number
  flapMost: number; rounds: number; loading: number; most: number
  groundEffect: [number, number]; groundReach: number
  ring: { from: number; to: number; loss: number; speed: number }
}
export type TailRotor = Disc & { ratio: number; at: Vec3; pitch0: number; pitch: number }
export type Engine = { power: number; gov: number; start: number }
export type Body = { structureMass: number; drag: Vec3; wash: number; rGyrRoll: number; rGyrPitch: number; rGyrYaw: number }
export type Surface = { at: Vec3; area: number; lift: number; stall: number; flat: number }
export type Aid = { pitch: number; bank: number; turn: number; attitude: number; rate: number; trim: number; most: number; yaw: number; yawRate: number; free: number; hover: number; slip: number }
/** How the browser half draws a helicopter: its loader model, and the drawn tail rotor's turns per main rotor turn. */
export type HeliLook = { model: string }
/** One helicopter of the catalogue. */
export type Helicopter = {
  rotor: MainRotor; tail: TailRotor; engine: Engine; body: Body
  fin: Surface; elevator: Surface & { link: number }; aid: Aid; gear: Gear; look: HeliLook
}
/** A helicopter priced: its mass, the sum of its parts. */
export type Priced = Helicopter & { mass: number }
/** What a helicopter's row carries. */
export type Heli = Plane & {
  collective: number; rotor: number; flapFore: number; flapSide: number
  engine: boolean; spool: number; aid: boolean; heading: number; trimFore: number; trimSide: number
}
/** One disc's answer. */
export type Solved = { ct: number; lambda: number; inflow: number; mu: number; thrust: number; torque: number; h: number; vi: number }
/** The whole picture of one step of a helicopter, pure: a HUD, a panel and a test read it. */
export type Rotors = {
  main: Solved; tail: Solved
  ground: number // the share of the main rotor's induced flow left by the ground, 1 out of ground effect
  ring: number // the share of the main rotor's thrust the vortex ring leaves, 1 out of it
  stall: number // the share of the main rotor's thrust its blades' stall leaves, 1 unstalled
  engineTorque: number // N·m the engine gives the rotor
  power: number // W the engine gives, engineTorque × Ω
  stick: { pitch: number; roll: number; yaw: number } // what reaches the rotors, the aid's included
  heading: number // the airframe's heading
  axis: Vec3 // the disc's axis, body frame
  flap: { fore: number; side: number } // the disc's tilt it chases
  force: Vec3 // world, N
  torque: Vec3 // body, N·m
  speed: number // m/s through the air
}

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
const wrap = (a: number) => math.atan2(math.sin(a), math.cos(a))

// ---------------------------------------------------------------- the ledger

export const isHelicopter = (f: Flight, type: string) => !!f.helicopters && Object.hasOwn(f.helicopters, type)
export function massOfHeli(h: Helicopter, m: Materials) {
  if (m.powerDensity === undefined || m.bladeDensity === undefined) throw new Error('world.flight3d.materials needs powerDensity and bladeDensity to price a helicopter')
  const r = h.rotor
  return h.body.structureMass + h.engine.power / m.powerDensity + r.blades * r.chord * r.radius * m.bladeDensity
}
/** Helicopter `type` of this world's catalogue, priced, refused naming the helicopters there are. */
export function heliOf(f: Flight, type: string): Priced {
  const h = f.helicopters?.[type]
  if (!h) throw new Error(`world.flight3d.helicopters has no ${type}: its helicopters are ${Object.keys(f.helicopters ?? {}).join(', ') || 'none'}`)
  return { ...h, mass: massOfHeli(h, f.materials) }
}
const areaOf = (d: Disc) => Math.PI * d.radius * d.radius
const solidityOf = (d: Disc) => (d.blades * d.chord) / (Math.PI * d.radius)
/** The engine's power at density `rho` (of `rho0` at y = 0). */
export const powerAt = (h: Helicopter, rho: number, rho0: number) => h.engine.power * (rho / rho0)
/** The speed where all the engine's power meets the body's drag head on: the cap a helicopter is held under
 *  (times `world.flight3d.overspeed`), and what a menu shows. */
export const rotorTopSpeed = (h: Helicopter, rho: number) => math.cbrt((2 * h.engine.power) / (rho * h.body.drag[2]))

// ---------------------------------------------------------------- one disc

/** A disc of `d` turning at `omega`, its root pitch `theta`, twisted `twist`, at density `rho`, its hub going
 *  `w` m/s along its axis and `across` m/s across it, `k` the share of induced flow the ground leaves. */
export function solve(d: Disc, omega: number, theta: number, twist: number, rho: number, w: number, across: number, k: number, rounds: number): Solved {
  const V = omega * d.radius
  if (V < 1e-3) return { ct: 0, lambda: 0, inflow: 0, mu: 0, thrust: 0, torque: 0, h: 0, vi: 0 }
  const A = areaOf(d), sigma = solidityOf(d), sa = sigma * d.lift
  const mu = across / V, mz = w / V
  // C_T = c0 − b·λ
  const c0 = (sa / 2) * (theta * (1 / 3 + (mu * mu) / 2) + (twist * (1 + mu * mu)) / 4)
  const b = sa / 4
  // 2 (λ − mz) √(μ² + λ²) − k (c0 − bλ) = 0, which runs on through λ = 0 where the induced flow turns round, found by
  // halving `rounds` times between λ of −1.5 and 1.5: past either no rotor's air goes.
  let lo = -1.5, hi = 1.5
  for (let i = 0; i < rounds; i++) {
    const mid = (lo + hi) / 2
    if (2 * (mid - mz) * Math.sqrt(mu * mu + mid * mid) - k * (c0 - b * mid) < 0) lo = mid
    else hi = mid
  }
  const lambda = (lo + hi) / 2
  const ct = c0 - b * lambda
  const q = rho * A * V * V
  const cq = (sigma * d.cd0 * (1 + 4.6 * mu * mu)) / 8 + lambda * ct
  return { ct, lambda, inflow: lambda - mz, mu, thrust: q * ct, torque: q * d.radius * cq, h: (q * sigma * d.cd0 * mu) / 4, vi: (lambda - mz) * V }
}

/** The share of the induced flow the ground leaves a rotor whose hub is `z` over it, its air going across it `ratio`
 *  times as fast as through it: Hayden's fit, 1 / (groundEffect[0] + groundEffect[1] (2R/z)²), the ratio of the power
 *  it induces near the ground to far from it at the same thrust (Leishman, Principles of Helicopter Aerodynamics,
 *  §5.6), the (2R/z)² gone as the air across the disc carries its wake behind it; 1 above `groundReach` diameters. */
export function groundShare(r: MainRotor, z: number, ratio: number) {
  if (z >= r.groundReach * 2 * r.radius) return 1
  const [a, b] = r.groundEffect
  const d = (2 * r.radius) / z
  return Math.min(1, 1 / (a + (b * d * d) / (1 + ratio * ratio)))
}

/** The share of a disc's thrust its blades hold at their loading: its thrust coefficient held under σ·`loading`
 *  by a tanh, so a light disc is untouched and a heavy one, or a slow one, can lift no more. */
function stalled(s: Solved, d: Disc & { loading: number }) {
  const most = solidityOf(d) * d.loading
  return Math.abs(s.ct) < 1e-9 ? 1 : (most * math.tanh(s.ct / most)) / s.ct
}

/** What the aid flies to for a stick: the nose `aid.pitch` rad up at full back stick, `aid.bank` rad right at full right
 *  stick, turning `aid.turn` rad/s right at full right pedal. */
export const aidWants = (a: Aid, s: { pitch: number; roll: number; yaw: number }) =>
  ({ pitch: clamp(s.pitch, -1, 1) * a.pitch, bank: clamp(s.roll, -1, 1) * a.bank, turn: clamp(s.yaw, -1, 1) * a.turn })

// ---------------------------------------------------------------- the picture

/** The disc's axis in the body frame, tilted `fore` aft (toward +Z) and `side` right (toward +X). */
export const axisOf = (fore: number, side: number): Vec3 => {
  const v: Vec3 = [math.sin(side), math.cos(fore) * math.cos(side), math.sin(fore)]
  const n = math.hypot(v[0], v[1], v[2])
  return [v[0] / n, v[1] / n, v[2] / n]
}
/** The airframe's heading, clockwise from −Z seen from above, and its pitch (nose up) and bank (right down). */
export function attitude(rot: Quat) {
  const nose = rotate(rot, [0, 0, -1]), right = rotate(rot, [1, 0, 0]), up = rotate(rot, [0, 1, 0])
  return { heading: math.atan2(nose[0], -nose[2]), pitch: math.asin(clamp(nose[1], -1, 1)), bank: math.atan2(-right[1], up[1]) }
}

/** A flat surface `s` with its normal `normal` (body), in the air at it: the force (body) and its moment. */
function surface(s: Surface, normal: Vec3, air: Vec3, rho: number, incidence: number) {
  const speed = math.hypot(air[0], air[1], air[2])
  if (speed < 1e-3) return { force: [0, 0, 0] as Vec3, torque: [0, 0, 0] as Vec3 }
  // the angle the air meets it at: its part along the normal over its part along the surface, plus its setting
  const n = dot(air, normal)
  const alpha = math.atan2(n, Math.sqrt(Math.max(speed * speed - n * n, 0))) + incidence
  const st = smootherstep(s.stall * 0.8, s.stall * 1.2, Math.abs(alpha))
  const cn = math.sin(alpha) * ((1 - st) * s.lift + st * s.flat)
  // the air pushes it back along its normal against the way the air crosses it (`air` is the airframe's own speed
  // through the air)
  const force = scale(normal, -0.5 * rho * speed * speed * s.area * cn)
  return { force, torque: cross(s.at, force) }
}

/** The whole picture of one step for helicopter `p` of type `h` in `f`, over `ground` (undefined: none). Pure. */
export function rotors(p: Heli, f: Flight, h: Priced, ground?: (x: number, z: number) => number): Rotors {
  const r = h.rotor, rho = densityAt(f.air, p.pos[1])
  const vb = unrotate(p.rot, p.vel) // the airframe's velocity, body frame
  const speed = math.hypot(p.vel[0], p.vel[1], p.vel[2])
  const att = attitude(p.rot)

  // The stick, and what the aid adds to it.
  const stick = { pitch: clamp(p.pitch, -1, 1), roll: clamp(p.roll, -1, 1), yaw: clamp(p.yaw, -1, 1) }
  let heading = p.heading
  if (p.aid) {
    // The stick asks for an attitude, the pedals for a turn; the aid flies the cyclic and the pedals to them.
    const a = h.aid
    const want = aidWants(a, stick)
    const pitch = p.trimFore + a.attitude * (want.pitch - att.pitch) - a.rate * p.spin[0] // nose up is +wx
    const roll = p.trimSide + a.attitude * (want.bank - att.bank) - a.rate * -p.spin[2] // roll right is −wz
    if (Math.abs(stick.yaw) >= a.free || speed >= a.hover) heading = att.heading
    // in the hover it holds the heading and the turn the pedals ask for; at speed the fin points the nose and the aid
    // only takes out the sideslip, on top of the pedals
    const hovering = 1 - smootherstep(a.hover / 2, a.hover, speed)
    const slip = math.atan2(vb[0], Math.abs(vb[2]) + 1e-3)
    const yaw = hovering * (a.yaw * wrap(heading - att.heading) + a.yawRate * (want.turn - -p.spin[1])) // nose right is −wy
      + (1 - hovering) * (stick.yaw + a.slip * slip)
    stick.pitch = clamp(pitch, -1, 1)
    stick.roll = clamp(roll, -1, 1)
    stick.yaw = clamp(yaw, -1, 1)
  }

  // The main rotor, at its hub, through its tilted disc.
  const omega = p.rotor
  const axis = axisOf(p.flapFore, p.flapSide)
  const hubVel = add(vb, cross(p.spin, r.hub))
  const w = dot(hubVel, axis)
  const inPlane = sub(hubVel, scale(axis, w))
  const across = math.hypot(inPlane[0], inPlane[1], inPlane[2])
  const theta = r.collectiveLow + clamp(p.collective, 0, 1) * (r.collectiveHigh - r.collectiveLow)
  // ground effect: first out of it, then the share of induced flow the ground leaves at the hub's height
  const free = solve(r, omega, theta, r.twist, rho, w, across, 1, r.rounds)
  let k = 1
  if (ground) {
    const hubW = add(p.pos, rotate(p.rot, r.hub))
    const z = Math.max(hubW[1] - ground(hubW[0], hubW[2]), 1e-3)
    if (z < r.groundReach * 2 * r.radius) {
      const lam = Math.max(Math.abs(free.lambda), 1e-4)
      k = groundShare(r, z, free.mu / lam)
    }
  }
  const main = k === 1 ? free : solve(r, omega, theta, r.twist, rho, w, across, k, r.rounds)
  // the blades' stall past their loading, and the vortex ring in a descent along the axis
  const stall = stalled(main, r)
  const vh = Math.sqrt(Math.max(main.thrust, 0) / (2 * rho * areaOf(r)))
  const x = vh > 1e-3 ? -w / vh : 0
  const mid = (r.ring.from + r.ring.to) / 2
  const bell = smootherstep(r.ring.from, mid, x) * (1 - smootherstep(mid, r.ring.to, x))
  const ring = 1 - r.ring.loss * bell * (1 - smootherstep(0, r.ring.speed, main.mu))
  const thrust = main.thrust * stall * ring

  // The disc's tilt it chases: the cyclic, flapback and the coning's side tilt off the way across it, and the lag
  // behind the airframe's turn.
  const gamma = r.lock
  let fore = r.cyclicFore * stick.pitch, side = r.cyclicSide * stick.roll
  if (across > 1e-3 && omega > 1e-3) {
    const mu = main.mu
    const back = (mu * ((8 / 3) * theta + 2 * r.twist - 2 * main.lambda)) / (1 - (mu * mu) / 2)
    const cone = gamma * (theta / 8 + r.twist / 10 - main.lambda / 6)
    const lateral = ((4 / 3) * mu * cone) / (1 + (mu * mu) / 2)
    // the way across, in the body's x (right) and z (aft): flapback tilts away from it, the side tilt to its right
    const dx = inPlane[0] / across, dz = inPlane[2] / across
    // the right of a way (dx, dz) seen from above, the axis up: (−dz, dx) in x and z
    fore += -back * dz + lateral * dx
    side += -back * dx - lateral * dz
  }
  if (omega > 1e-3) {
    fore -= (16 * p.spin[0]) / (gamma * omega)
    side -= (16 * -p.spin[2]) / (gamma * omega)
  }
  fore = clamp(fore, -r.flapMost, r.flapMost)
  side = clamp(side, -r.flapMost, r.flapMost)

  // The tail rotor, its axis +X at its hub.
  const t = h.tail
  const tailVel = add(vb, cross(p.spin, t.at))
  const tw = tailVel[0]
  const tAcross = math.hypot(tailVel[1], tailVel[2])
  const tail0 = solve(t, omega * t.ratio, t.pitch0 - t.pitch * stick.yaw, 0, rho, tw, tAcross, 1, r.rounds)
  const tail = { ...tail0, thrust: tail0.thrust * stalled(tail0, { ...t, loading: r.loading }) }

  // The engine through its freewheel.
  const most = (powerAt(h, rho, f.air.density) * clamp(p.spool, 0, 1)) / Math.max(omega, r.speed / 3)
  const engineTorque = p.engine ? clamp(h.engine.gov * (r.speed - omega), 0, most) : 0

  // Forces (body) and moments (body).
  let F: Vec3 = scale(axis, thrust)
  if (across > 1e-3) F = add(F, scale(inPlane, (-main.h * stall) / across))
  let M: Vec3 = cross(r.hub, F)
  // the main shaft's torque turns the airframe against it: the rotor turns +Y (counterclockwise seen from above),
  // and what the gearbox gives that shaft is the engine's torque less what the tail rotor's shaft takes
  M = add(M, scale(axis, -(engineTorque - tail.torque * t.ratio)))
  const tailF: Vec3 = [tail.thrust, 0, 0]
  F = add(F, tailF)
  M = add(M, cross(t.at, tailF))
  // the body's drag in each axis, the downwash on its top
  const d = h.body.drag
  const wash = h.body.wash * main.vi * (Math.abs(main.vi) / (Math.abs(main.vi) + across + 1e-3))
  const air: Vec3 = [vb[0], vb[1] + wash, vb[2]]
  F = add(F, [-0.5 * rho * d[0] * air[0] * Math.abs(air[0]), -0.5 * rho * d[1] * air[1] * Math.abs(air[1]), -0.5 * rho * d[2] * air[2] * Math.abs(air[2])])
  // the fin and the elevator, each in the air at it
  const fin = surface(h.fin, [1, 0, 0], add(vb, cross(p.spin, h.fin.at)), rho, 0)
  const el = surface(h.elevator, [0, 1, 0], add(vb, cross(p.spin, h.elevator.at)), rho, h.elevator.link * p.flapFore)
  F = add(add(F, fin.force), el.force)
  M = add(add(M, fin.torque), el.torque)

  const force = rotate(p.rot, F)
  force[1] -= h.mass * f.gravity
  return {
    main: { ...main, thrust }, tail, ground: k, ring, stall, engineTorque, power: engineTorque * omega,
    stick, heading, axis, flap: { fore, side }, force, torque: M, speed,
  }
}

function crashed(p: Heli) {
  p.vel = [0, 0, 0]
  p.spin = [0, 0, 0]
  p.throttling = 0
  p.engine = false
  p.spool = 0
  p.rotor = 0
  p.crashed = true
}

/** One step of a helicopter, in place, over `ground` (undefined: nothing to touch or hit). */
export function stepHeli(p: Heli, f: Flight, dt: number, ground?: (x: number, z: number) => number): Rotors {
  const h = heliOf(f, p.type)
  const a = rotors(p, f, h, ground)
  if (p.crashed) return a
  p.gear = 1
  const g = ground && contact(p, h.gear, ground)
  if (g?.crash) {
    crashed(p)
    return a
  }
  p.press = g ? g.press : h.gear.wheels.map(() => 0)
  let force = g ? add(a.force, g.force) : a.force
  const torque = g ? add(a.torque, g.torque) : a.torque
  const m = h.mass, b = h.body
  const Ixx = m * b.rGyrPitch * b.rGyrPitch, Iyy = m * b.rGyrYaw * b.rGyrYaw, Izz = m * b.rGyrRoll * b.rGyrRoll
  // Standing on every skid's end, it stays put while what pushes it along the ground, and what turns it about the
  // ground's normal, are less than the skids' friction can hold: the friction meets the push, and what friction is
  // left over stops any slip, within the step if it can.
  if (g && ground && p.press.every(c => c > 0)) {
    const n = normalOf(ground, p.pos[0], p.pos[2])
    const flatOf = (v: Vec3) => sub(v, scale(n, dot(v, n)))
    const mu = Math.min(...h.gear.wheels.map(w => w.grip))
    const push = flatOf(a.force), held = mu * g.normal - math.hypot(push[0], push[1], push[2])
    if (held > 0) {
      const stop = scale(flatOf(p.vel), m / dt), size = math.hypot(stop[0], stop[1], stop[2])
      force = sub(sub(force, flatOf(g.force)), add(push, size > held ? scale(stop, held / size) : stop))
    }
    const spread = h.gear.wheels.reduce((s, w) => s + math.hypot(w.at[0], w.at[2]), 0) / h.gear.wheels.length
    const twist = mu * g.normal * spread - Math.abs(a.torque[1])
    if (twist > 0) torque[1] = -clamp((Iyy * p.spin[1]) / dt, -twist, twist)
  }
  p.spin = [p.spin[0] + (torque[0] / Ixx) * dt, p.spin[1] + (torque[1] / Iyy) * dt, p.spin[2] + (torque[2] / Izz) * dt]
  p.rot = spinBy(p.rot, p.spin, dt)
  const vel = [p.vel[0] + (force[0] / m) * dt, p.vel[1] + (force[1] / m) * dt, p.vel[2] + (force[2] / m) * dt]
  const cap = f.overspeed * rotorTopSpeed(h, f.air.density), size = math.hypot(vel[0], vel[1], vel[2])
  if (size > cap) for (let i = 0; i < 3; i++) vel[i] *= cap / size
  p.vel = vel
  // the rotor's speed, the disc's tilt, the lever, the engine's spool, the aid's heading
  const r = h.rotor
  const load = a.main.torque + a.tail.torque * h.tail.ratio
  p.rotor = clamp(p.rotor + ((a.engineTorque - load) / r.inertia) * dt, 0, r.most * r.speed)
  const tau = p.rotor > 1e-3 ? 16 / (r.lock * p.rotor) : Infinity
  const share = 1 - math.exp(-dt / tau)
  p.flapFore += (a.flap.fore - p.flapFore) * share
  p.flapSide += (a.flap.side - p.flapSide) * share
  p.collective = clamp(p.collective + clamp(p.throttling, -1, 1) * r.collectiveRate * dt, 0, 1)
  p.spool = p.engine ? Math.min(1, p.spool + dt / h.engine.start) : 0
  p.heading = a.heading
  // the aid's trim creeps toward the attitude the stick asks for
  if (p.aid) {
    const at = attitude(p.rot), ad = h.aid, want = aidWants(ad, p)
    p.trimFore = clamp(p.trimFore + ad.trim * (want.pitch - at.pitch) * dt, -ad.most, ad.most)
    p.trimSide = clamp(p.trimSide + ad.trim * (want.bank - at.bank) * dt, -ad.most, ad.most)
  }
  const was = p.pos, now = [was[0] + vel[0] * dt, was[1] + vel[1] * dt, was[2] + vel[2] * dt]
  const hit = ground && impact(ground, was, now, f.sweep)
  if (hit) {
    p.pos = hit
    crashed(p)
  } else p.pos = now
  return a
}

/** A helicopter's row put down at rest at `pos`, turned `rot`, flying `vel`: its engine running and its rotor at its
 *  governed speed, its lever at `collective`, its disc level, its aid on, holding the heading it is put on. */
export function readyHeli(p: Heli, f: Flight, collective: number) {
  const h = heliOf(f, p.type)
  Object.assign(p, { collective, rotor: h.rotor.speed, flapFore: 0, flapSide: 0, engine: true, spool: 1, aid: true, heading: attitude(p.rot).heading, trimFore: 0, trimSide: 0, gear: 1 })
}

/** The power (W) helicopter `h` needs in air of density `rho` flying level at `speed` m/s, at its governed rotor
 *  speed: its disc tipped forward until its thrust holds up its weight and holds back its body's drag from ahead
 *  (`body.drag[2]`), the root pitch that gives that thrust found by bisection, with the air the disc meets at
 *  that tilt; and the tail rotor's pitch that holds the main rotor's torque. `z`, the hub's height over the
 *  ground, gives the ground's effect; left out, none. At `speed` 0 it is the hover's. */
export function levelPower(h: Priced, f: Flight, rho: number, speed = 0, z?: number) {
  const r = h.rotor, t = h.tail
  const weight = h.mass * f.gravity, drag = 0.5 * rho * speed * speed * h.body.drag[2]
  const want = math.hypot(weight, drag), tilt = math.atan2(drag, weight)
  const w = speed * math.sin(tilt), across = speed * math.cos(tilt)
  const k = z === undefined ? 1 : groundShare(r, z, across / (r.speed * r.radius))
  // the root pitch that gives the thrust wanted, by bisection on the thrust
  let lo = -0.2, hi = 0.8
  let main = solve(r, r.speed, 0, r.twist, rho, w, across, k, r.rounds)
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    main = solve(r, r.speed, mid, r.twist, rho, w, across, k, r.rounds)
    if (main.thrust < want) lo = mid
    else hi = mid
  }
  // the tail rotor's pitch that holds its torque
  const hold = main.torque / t.at[2]
  lo = -0.5
  hi = 0.8
  let tail = solve(t, r.speed * t.ratio, 0, 0, rho, 0, speed, 1, r.rounds)
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    tail = solve(t, r.speed * t.ratio, mid, 0, rho, 0, speed, 1, r.rounds)
    if (tail.thrust < hold) lo = mid
    else hi = mid
  }
  return (main.torque + tail.torque * t.ratio) * r.speed
}

/** The power (W) helicopter `h` needs to hover in air of density `rho`, `z` as in `levelPower`. */
export const hoverPower = (h: Priced, f: Flight, rho: number, z?: number) => levelPower(h, f, rho, 0, z)

/** The fastest helicopter `h` flies level at height `y` (m), where the power it needs (`levelPower`) meets its
 *  engine's there (`powerAt`): searched up from the hover a metre a second at a time, then by bisection. */
export function heliTopSpeed(h: Priced, f: Flight, y: number) {
  const rho = densityAt(f.air, y), most = powerAt(h, rho, f.air.density)
  let v = 0
  while (v < 200 && levelPower(h, f, rho, v + 1) <= most) v += 1
  let lo = v, hi = v + 1
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    if (levelPower(h, f, rho, mid) <= most) lo = mid
    else hi = mid
  }
  return lo
}

/** The highest helicopter `h` can hover clear of the ground (m), where the power the hover needs meets its
 *  engine's: bisection on the height up to `top`. */
export function hoverCeiling(h: Priced, f: Flight, top = 20000) {
  const spare = (y: number) => powerAt(h, densityAt(f.air, y), f.air.density) - hoverPower(h, f, densityAt(f.air, y))
  if (spare(0) < 0) return 0
  let lo = 0, hi = top
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (spare(mid) >= 0) lo = mid
    else hi = mid
  }
  return lo
}
