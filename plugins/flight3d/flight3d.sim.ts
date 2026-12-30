// The server half of flight3d: a fixed-wing aeroplane as forces and moments, a linearised
// stability-derivative airframe with a stalling lift polar, integrated semi-implicitly. It holds no
// library and no memory between steps: everything a plane is doing is on its row, so the server and
// a replay fly the identical plane.
//
// A plane is one `flight3d` row. It holds what changes:
//   type                  the name of its entry in `world.flight3d.planes`: which plane it is.
//   pos, rot, vel, spin   where it is (m), its attitude (a quaternion [x, y, z, w], body to world),
//                         its velocity (m/s, world) and its angular velocity (rad/s, body frame).
//   aileron, elevator, rudder   the surfaces' angles (rad), each chasing the stick at its rate.
//   pitch, roll, yaw      the stick, each -1 to 1: +pitch is nose up, +roll is right wing down,
//                         +yaw is nose right.
//   throttle              the lever, 0 to 1.
//   throttling            which way the lever is being pushed, -1 to 1: it moves at the airframe's
//                         `throttleRate` (full travel a second) times this.
//   airbrake              0 to 1.
//   gear                  how far the gear is down, 0 up to 1 down: only drawn, nothing flies or lands by it.
//   gearDown              the gear button: true down, false up.
//   autopilot             optional, a plane's: `{ altitude, heading, speed }`, any of them, what the autopilot flies it to,
//                         and `route`, the points it flies it through
//                         (`flight3d.autopilot.ts`).
//   angle, angling        a VTOL plane's: its engine's angle, 0 forward to 90 down, degrees, and which way it is being
//                         turned, -1 to 1, + down (`flight3d.vtol.ts`).
//   ignited               a rocket's: true once it is launched (`flight3d.rocket.ts`).
//   crashed               true once it has hit the ground too hard (THE GROUND, below); a crashed plane lies where it hit.
// A rule writes `type` when it makes the plane, and the stick, `throttling`, `angling`, `airbrake` and `gearDown`;
// this plugin writes the rest. How fast it flies, its angle of attack, its sideslip and how stalled it
// is are not on the row: they follow from `vel` and `rot`, and `windAngles` and `aero` hand them to
// whatever shows them.
//
// What never changes is the scene's `world.flight3d`:
//   gravity     m/s², down.
//   air         `density`, kg/m³ at y = 0; `scaleHeight`, m, the air thinning as e^(−y/scaleHeight);
//               `calm`, m/s, the speed below which there is no relative wind to fly on.
//   materials   what an airframe's mass is priced from (`price`): `engineDensity`, N of thrust a kg
//               of engine; `wingDensity`, kg a m² of wing; `structureDrag`, m² of drag area a kg of
//               structure.
//   planes      the planes there are, by name, each `{ airframe, gear, look, engines, tips }`:
//                 airframe  the sheet (`Sheet`): what was bought, with no mass on it — the mass is its
//                           parts'.
//                 gear      `{ retract, stand, sit }`: the seconds the gear takes to go up or down, only drawn; and, for a
//                           plane that lands, its middle over the ground on its wheels, m, and how far nose up it sits
//                           parked, rad.
//                 look      how the browser half draws it (`flight3d.plugin.ts`).
//                 engines   its engines, each `{ name, side, rear, hinge }` (`Engine`).
//                 tips      where its wing tips are, m, in the body frame, `[]` for a plane with none:
//                           `flight3d.particle3d.ts` places effects at them, and at each engine's `rear`.
//                 shape     optional `{ spread, tucked }` (`Shape`): factors on its airframe's numbers at throttle 0
//                           and 1, blended between by the throttle each step (a wingsuit's body: spread is slow and
//                           floating, tucked fast; `running: 0` in both makes the lever give no thrust).
//                 hover     optional (`Hover`, `flight3d.hover.ts`): a second way to fly it, upright and gentle, with
//                           a button between the two (a jetpack man).
//                 autopilot optional `{ pitch, roll, throttle, g }` (`Envelope`): the most of each input the autopilot uses, % of
//                           full, and its G limit (`flight3d.autopilot.ts`).
//   overspeed   the cap on speed, as a multiple of a sheet's top speed at y = 0 (`topSpeed`).
//   sweep       m: the path a step flies is checked against the ground this often along it.
//   landing     `{ hard, brake, settle }`: the fastest a plane may come into the ground and land, m/s; how hard the
//               throttle held down brakes it on the ground, m/s²; how fast it comes level there, rad/s
//               (`flight3d.landing.ts`). With none, any touch of the ground is a crash.
//   mods        `{ ground: '<a>' }`: the plugin whose mod `plugins/<a>/<a>.flight3d.ts` hands flight3d
//               `ground(w, x, z)`, the height of the ground under a world x, z (`addons/scenemanager`'s
//               mods). With none the plane flies over nothing and never crashes. `updrafts: '<a>'`: the plugin whose
//               `updrafts(w, at)` is how fast the air rises at a point, m/s, 0 out of every updraft
//               (`shapes3d.flight3d.ts`). `carried: '<a>'`: the plugin that
//               says where each engine and wing tip is and what has been done to it (`flight3d.particle3d.ts`).
//               The instruments (`flight3d.ui.ts`) ask three more, each on the page and handed its `plugins`:
//               `land: '<a>'`, the ground this page has, `{ height(x, z) }`, or undefined before it has come down, with
//               none no height over it is shown; `craft: '<a>'`, `craft(plugins, row)`, what the instruments read of an
//               aircraft the game flies by a rule of its own (`Craft`), undefined for one flight3d flies; and
//               `cues: ['<a>', ...]`, each a list of the targets its `cue` word marks this frame (`Cue`).
//   helicopters the helicopters there are, by name, each `{ rotor, tail, engine, body, fin, elevator, aid,
//               look }`: a row whose `type` names one is flown by `flight3d.heli.ts` (`step` sends it
//               there), which reads `materials.powerDensity` and `materials.bladeDensity` too; its header
//               holds the whole of it.
//   rockets     the rockets there are, by name: a row whose `type` names one is flown by `flight3d.rocket.ts` (`step`
//               sends it there), whose header holds the whole of an entry.
//   weapons     `{ hold, kinds, types }`: the bombs and rockets a plane lets go of, each a row of its own
//               (`flight3d.weapon.ts`, whose header holds the whole of it).
//   kinds       the kinds whose rows are planes, `['flight3d']` when it gives none: a game whose seat
//               flies its own `player` row lists `player`, and that kind's rule flies it with `step` (or
//               this kind's `tick`), so a page running the scene ahead draws the seat's plane from its
//               copy. The browser half draws every row of these kinds.
//   sources     the kinds whose rows hand particle3d their wing tips and engines to throw effects from
//               (`flight3d.particle3d.ts`), needed only where a scene names that mod.
//   navball     true puts the nav ball on the screen, and is all there is to give (`flight3d.navball.ts`).
//
// THE ENGINE. Thrust is `maxThrust` times the lever, falling with the air's density; a propeller's
// (`propSpeed` > 0) also falls as propSpeed / speed above `propSpeed`, so it is power, not force, that
// runs out (thrust times speed is maxThrust·propSpeed there). The engine puts `engineTorque` (N·m at
// full throttle) back on the airframe against its turn, and its spinning mass, `engineInertia` (kg·m²)
// turning `engineSpin` (rad/s at full throttle, positive clockwise seen from the cockpit), carries an
// angular momentum H along the nose: turning the airframe turns H, and the engine pushes back with
// H × ω. A clockwise engine rolls the plane left under power, drops the nose in a right turn and
// raises it in a left, and yaws it right in a pull: the Camel's whole reputation.
//
// THE GEAR is only drawn: `gear` travels toward `gearDown` over the plane's `gear.retract` seconds end to end.
// Nothing about flying or landing reads it. A plane on the ground has it down.
//
// THE GROUND. A plane that meets it closing faster than `landing.hard` crashes, where it is; slower, it lands and rolls on
// its wheels until its lift carries it off again (`flight3d.landing.ts`). With no `landing`, or no `gear.stand` on the plane,
// it crashes when the path its centre flies in a step meets the ground.
//
// FRAMES AND SIGNS. World: x/z is the ground plane, y is up, metres. Body: +X is the right wing, +Y
// is up, −Z is the nose. The aerodynamics are written in the aviation frame, x forward, y right,
// z down, with rates p (roll right), q (nose up), r (nose right), because every stability derivative
// is quoted in it. The mapping between the two, once:
//   aviation forward = −Z_body     aviation right = +X_body     aviation down = −Y_body
//   p = −wz     +wz raises the right wing, so it rolls left
//   q = +wx     +wx swings the nose toward +Y, so it pitches up
//   r = −wy     +wy swings the nose toward −X, so it yaws left
//   α = atan2(−v_body.y, |v_body.z|)   air from below is +α
//   β = atan2( v_body.x, |v_body.z|)   velocity to the right is +β
// The moments, in their aviation signs, as the derivatives are stored:
//   L = qd·S·b·(clDeltaA·δa + clP·p̂)                      roll right positive
//   M = qd·S·c̄·(cm0 + cmAlpha·α + cmQ·q̂ + cmDeltaE·δe)    nose up positive
//   N = qd·S·b·(cnBeta·β + cnR·r̂ + cnDeltaR·δr)            nose right positive
// and back to body torques by the same identities: τx = +M, τy = −N, τz = −L. So +pitch is nose
// up, +roll is right, +yaw is nose right, and every derivative keeps a textbook's sign. The airframe's
// own gyroscopic coupling (ω × Iω) is left out: near-symmetric inertia at modest rates. The engine's is
// not (THE ENGINE): its H lies along −Z_body, so the engine's moment on the airframe is
// (h·wy, −h·wx, engineTorque·throttle) with h = engineInertia·engineSpin·throttle.
//
// A PARACHUTE is a plane drawn from a model `flight3d.parachutes.json` names (its `look.model`): the numbers of the
// `airframe` there are flown in place of the scene's, and it turns about a point in its canopy, `pivot` metres up the body
// from `pos`. Its weight acts at that point, so it does not roll it upright. `vel` is how that point moves, and `pos`, the
// person, swings round it.
//
// AN UPDRAFT is air that rises. A plane in one flies on its velocity through that air, its own less the
// air's `rise`, so the air comes at its wing from below and lifts it.
//
// Each step, in `tick`: the surfaces slew toward the stick, the lever moves, the forces (world) and
// moments (body) of the air and the engine are worked out (`aero`),
// the angular velocity then the attitude, and the velocity then the position, are stepped —
// semi-implicit, which keeps a circling turn from spiralling out at a fixed step — and the path from
// where the plane was to where it is now is checked against the ground every `sweep` metres, so a
// plane at 300 m/s cannot pass through a ridge between two steps.
import type { Kind, Row, W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { isHelicopter, stepHeli, type Heli, type Helicopter, type Rotors } from './flight3d.heli.ts'
import { isRocket, stepRocket, type Burn, type Rocket } from './flight3d.rocket.ts'
import type { Weapons } from './flight3d.weapon.ts'
import type { Jammer, Radar, Receiver, Seeker } from './flight3d.radar.ts'
import { autopilot, routed, type Envelope, type Goals } from './flight3d.autopilot.ts'
import { touch } from './flight3d.landing.ts'
import { computer, pushWay, type Vtol } from './flight3d.vtol.ts'
import { hoverPush, hoverShare, moveHover, onFeet, type Hover } from './flight3d.hover.ts'
import parachutes from './flight3d.parachutes.json' with { type: 'json' }

export type Vec3 = number[]
export type Quat = [x: number, y: number, z: number, w: number]

/** What a designer buys. It carries no mass: the mass is priced from the parts (`price`). */
export type Sheet = {
  structureMass: number // kg of hull; it also casts a drag shadow, so structure is never free
  maxThrust: number // N at full throttle at y = 0
  throttleRate: number // lever travel a second while it is pushed
  wingArea: number // m²
  span: number // m
  incidence: number // rad the wing's zero-lift line is set nose up from the body's −Z (its rigging plus its aerofoil's camber): the angle it lifts on is α plus this
  clAlpha: number; clPostStall: number; alphaStall: number; stallBlend: number
  cd0: number; oswald: number; cdFlatPlate: number; brakeCd: number
  cyBeta: number
  clDeltaA: number; clP: number
  cm0: number; cmAlpha: number; cmQ: number; cmDeltaE: number
  cnBeta: number; cnR: number; cnDeltaR: number
  maxAileron: number; maxElevator: number; maxRudder: number // rad
  aileronRate: number; elevatorRate: number; rudderRate: number // rad/s
  rGyrRoll: number; rGyrPitch: number; rGyrYaw: number // m, I = m·r²
  propSpeed: number // m/s above which a propeller's thrust falls as propSpeed / speed; 0 for a jet
  engineTorque: number // N·m the engine puts back on the airframe at full throttle
  engineInertia: number; engineSpin: number // kg·m² of turning engine, rad/s at full throttle (+ clockwise from the cockpit)
  pendulum?: number // m the weight hangs below where the wing pulls (a wingsuit's person): banked, the weight rolls it back level by weight·pendulum·sin(bank); 0 or left out, none
}
/** A sheet priced: the two numbers the integrator reads, both derived. */
/** `running`, the share of the engines still running (1 with none lost); `arm`, m: the sum over the lost engines of
 *  each one's `side` over the engine count, so the thrust left yaws the plane by −thrust·arm (0 with none lost). */
export type Airframe = Sheet & { mass: number; structureDragArea: number; roll: number; yaw: number; running: number; arm: number }
/** A part a plane may lose (`world.flight3d.parts`): `times`, a factor on each of the sheet's numbers it
 *  names (0 takes the term away, below 0 turns a steadying term against the plane); `roll`, the rolling
 *  moment coefficient each unit of lift coefficient makes, from lift left on one side only; `yaw`, the
 *  yawing moment coefficient of what is left of it standing in the air on one side (+ nose right). */
export type Part = { times: Partial<Record<keyof Sheet, number>>; roll: number; yaw: number }
export type Materials = { engineDensity: number; wingDensity: number; structureDrag: number; powerDensity?: number; bladeDensity?: number }
export type Air = { density: number; scaleHeight: number; calm: number }
/** `retract`, the seconds the gear takes to go up or down; `stand`, m, the plane's middle over the ground on its wheels,
 *  and `sit`, rad, how far nose up it sits parked, both left out for a plane that crashes on any touch of the ground. */
export type Gear = { retract: number; stand?: number; sit?: number }
/** The scene's landing numbers (`flight3d.landing.ts`): `hard`, m/s, the fastest a plane may come into the ground and
 *  land; `brake`, m/s², how hard the throttle held down brakes it there; `settle`, rad/s, how fast it comes level there. */
export type Landing = { hard: number; brake: number; settle: number }
/** How the browser half draws a plane: its loader model, its propeller's rad/s at full throttle on the
 *  page's clock (+ clockwise from the cockpit), and the radians its airbrake nodes turn at full brake. */
export type Look = { model: string; spin: number; airbrake: number; gear: number }
/** One of a plane's engines, as its `<plane>.things.json` names it (flight's bake writes them): its name, which a
 *  row's `broken` loses it by, `side`, m right of the plane's middle (− left), and `rear`, each point its exhaust
 *  leaves it by, m, in the body frame. One on a nacelle that tilts has a `hinge`, the point it tilts about, across the plane,
 *  and its `rear` is where that is with the engine straight up, its `angle` 90. */
export type Engine = { name: string; side: number; rear: Vec3[]; hinge?: Vec3 }
/** One plane of the catalogue. */
/** How a plane's lever shapes its airframe (`world.flight3d.planes.<p>.shape`): `spread` and `tucked`, each a factor
 *  on each of the airframe's numbers it names (a number it does not name keeps 1), laid on at throttle 0 and 1, and
 *  the straight line between them at any throttle between. */
export type Shape = { spread: Partial<Record<keyof Airframe, number>>; tucked: Partial<Record<keyof Airframe, number>> }
export type Model = { airframe: Sheet; gear: Gear; look: Look; engines: Engine[]; tips: Vec3[]; shape?: Shape; hover?: Hover; autopilot?: Envelope; vtol?: true; pivot?: number }
export type Flight = {
  gravity: number
  air: Air
  materials: Materials
  planes: Record<string, Model>
  helicopters?: Record<string, Helicopter>
  rockets?: Record<string, Rocket>
  weapons?: Weapons
  radars?: Record<string, Radar> // the radars of its scene, by name (`flight3d.radar.ts`)
  receivers?: Record<string, Receiver> // and what hears them, by name (the same file)
  seekers?: Record<string, Seeker> // its heat seekers, by name (the same file)
  jammers?: Record<string, Jammer> // and its jammers, by name (the same file)
  overspeed: number
  sweep: number
  landing?: Landing
  vtol?: Vtol // its VTOL planes' numbers (`flight3d.vtol.ts`)
  mods?: Record<string, string>
  kinds?: string[]
  sources?: string[]
  navball?: boolean
  damage?: boolean // the damage panel (`flight3d.damage.ts`)
  parts: Record<string, Part>
}
/** The stick as the integrator takes it. */
export type Stick = { pitch: number; roll: number; yaw: number; airbrake: number }
/** What a `flight3d` row carries. */
export type Plane = {
  type: string
  pos: Vec3; rot: Quat; vel: Vec3; spin: Vec3
  aileron: number; elevator: number; rudder: number
  pitch: number; roll: number; yaw: number
  throttle: number; throttling: number; airbrake: number
  gear: number; gearDown: boolean
  crashed: boolean
  broken: string[] // the names of the parts of `parts` it has lost
  hovering?: boolean; hover?: number; heading?: number // a plane with a `hover`'s own (`flight3d.hover.ts`)
  autopilot?: Goals // what the autopilot flies it to (`flight3d.autopilot.ts`)
  angle?: number; angling?: number // a VTOL plane's own (`flight3d.vtol.ts`)
  ignited?: boolean // a rocket's own (`flight3d.rocket.ts`)
}
export type Ground = (w: W, x: number, z: number) => number
export type Updrafts = (w: W, at: Vec3) => number
/** What the mod `craft` hands the instruments of an aircraft flight3d does not fly: `lines`, the set of `readouts.lines`
 *  it shows; the force on it (N, its weight in it) and its weight, for its G; and its own readings and warnings, by name,
 *  laid over those every aircraft has. */
export type Craft = { lines: string; force: Vec3; weight: number; readings: Record<string, string | undefined>; warnings: Record<string, boolean> }
/** A target the mod `cues` hands the instruments: a world point and the words by it, `key` its own among them all. */
export type Cue = { key: string; at: Vec3; label: string }

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)
const toward = (now: number, want: number, step: number) =>
  now < want ? Math.min(now + step, want) : Math.max(now - step, want)
export function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

// ---------------------------------------------------------------- the ledger

export const massOf = (s: Sheet, m: Materials) => s.structureMass + s.maxThrust / m.engineDensity + s.wingArea * m.wingDensity
export const dragShadowOf = (s: Sheet, m: Materials) => s.structureMass * m.structureDrag
/** The one way to make a flyable airframe: its weight is the sum of its parts, every time. */
export const price = (s: Sheet, m: Materials): Airframe => ({ ...s, mass: massOf(s, m), structureDragArea: dragShadowOf(s, m), roll: 0, yaw: 0, running: 1, arm: 0 })
/** The airframe flown with every part in `broken` lost: each part's factors laid on its numbers and its
 *  roll added; each of the plane's `engines` lost takes its share of the thrust (`running`) and adds its
 *  side to `arm`. Laid on after pricing, so the mass is the plane's own. */
export function damaged(t: Airframe, f: Flight, broken: string[], engines: Engine[]): Airframe {
  if (!broken.length) return t
  const out = { ...t }
  for (const name of broken) {
    const engine = engines.find(e => e.name === name)
    if (engine) {
      out.running -= 1 / engines.length
      out.arm += engine.side / engines.length
      continue
    }
    const part = f.parts[name]
    if (!part) throw new Error(`flight3d has no part ${name}: ${[...Object.keys(f.parts), ...engines.map(e => e.name)].join(', ')}`)
    for (const [k, v] of Object.entries(part.times)) (out as any)[k] *= v as number
    out.roll += part.roll
    out.yaw += part.yaw
  }
  return out
}
/** The airframe as its model's `shape` makes it at `throttle`; with no `shape`, the airframe. */
export function shaped(t: Airframe, m: Model, throttle: number): Airframe {
  if (!m.shape) return t
  const { spread, tucked } = m.shape, thr = clamp(throttle, 0, 1)
  const out = { ...t }
  for (const k of new Set([...Object.keys(spread), ...Object.keys(tucked)]) as Set<keyof Airframe>) {
    const a = spread[k] ?? 1, b = tucked[k] ?? 1
    ;(out as any)[k] *= a + (b - a) * thr
  }
  return out
}
/** Thrust at a lever, an air density (of `rho0` at y = 0) and a speed: a propeller's falls as
 *  propSpeed / speed above `propSpeed`. */
export function thrustOf(t: Sheet, throttle: number, rho: number, rho0: number, speed: number) {
  const fade = t.propSpeed > 0 && speed > t.propSpeed ? t.propSpeed / speed : 1
  return t.maxThrust * clamp(throttle, 0, 1) * (rho / rho0) * fade
}
/** Top speed in closed form, where full thrust meets parasite drag at density `rho` (as at y = 0): for
 *  a jet thrust is constant there, √(T / k); for a propeller past `propSpeed` it is power, ∛(T·propSpeed / k). */
export function topSpeed(t: Airframe, rho: number) {
  const k = 0.5 * rho * (t.wingArea * t.cd0 + t.structureDragArea)
  const flat = Math.sqrt(t.maxThrust / k)
  return t.propSpeed > 0 && flat > t.propSpeed ? math.cbrt((t.maxThrust * t.propSpeed) / k) : flat
}
/** The speed below which the wing cannot hold the plane up in level flight at density `rho`. */
export const stallSpeed = (t: Airframe, gravity: number, rho: number) =>
  Math.sqrt((2 * t.mass * gravity) / (rho * t.wingArea * t.clAlpha * t.alphaStall))
/** The air's density at height y. */
export const densityAt = (air: Air, y: number) => air.density * math.exp(-y / air.scaleHeight)
/** Plane `type` of this world's catalogue, refused naming the planes there are. A parachute's has its numbers of
 *  `flight3d.parachutes.json` laid on. */
export function modelOf(f: Flight, type: string): Model {
  const m = f.planes[type]
  if (!m) throw new Error(`world.flight3d.planes has no ${type}: its planes are ${Object.keys(f.planes).join(', ')}`)
  const chute = (parachutes as Record<string, { pivot: number; airframe: Partial<Sheet> }>)[m.look.model]
  return chute ? { ...m, pivot: chute.pivot, airframe: { ...m.airframe, ...chute.airframe } } : m
}
/** Plane `type`'s airframe, priced. */
export const airframeOf = (f: Flight, type: string) => price(modelOf(f, type).airframe, f.materials)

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
  const n = math.hypot(nx, ny, nz, nw) || 1
  return [nx / n, ny / n, nz / n, nw / n]
}
/** Wings level with the nose `heading` radians clockwise from −Z seen from above: a turn about up. */
export const fromHeading = (heading: number): Quat => [0, math.sin(-heading / 2), 0, math.cos(-heading / 2)]
/** The nose on `heading` and `pitch` radians up from level, wings level: the heading's turn, then the
 *  pitch about the wing. */
export function fromAttitude(heading: number, pitch: number): Quat {
  const [, y, , w] = fromHeading(heading)
  const s = math.sin(pitch / 2), c = math.cos(pitch / 2)
  // (0, y, 0, w) · (s, 0, 0, c)
  return [w * s, y * c, -y * s, w * c]
}
/** The nose's direction for a heading, as `fromHeading` turns it. */
export const noseOf = (heading: number): Vec3 => [math.sin(heading), 0, -math.cos(heading)]

// ---------------------------------------------------------------- the flight picture

/** Speed, angle of attack and sideslip, off the plane's own state. The one place α and β are made. */
export function windAngles(p: Pick<Plane, 'vel' | 'rot'>, air: Air): { aoa: number; slip: number; speed: number } {
  const speed = math.hypot(p.vel[0], p.vel[1], p.vel[2])
  if (speed < air.calm) return { aoa: 0, slip: 0, speed }
  const b = unrotate(p.rot, p.vel)
  const fwd = Math.abs(b[2]) // keeps both angles sane flying backwards
  return { aoa: math.atan2(-b[1], fwd), slip: math.atan2(b[0], fwd), speed }
}

export type Aero = {
  aoa: number; slip: number; speed: number
  qd: number; cl: number; cd: number
  lift: number; drag: number; side: number; thrust: number; weight: number
  stall: number // 0 attached, 1 fully separated
  surfaces: { aileron: number; elevator: number; rudder: number }
  force: Vec3 // world, N
  torque: Vec3 // body, N·m
}

/** The whole flight picture for one step: the surfaces slewed toward the stick, then the forces and
 *  moments that follow. Pure, so a HUD, a panel and a test read it without stepping anything. */
export function aero(p: Plane, stick: Stick, f: Flight, t: Airframe, dt: number): Aero {
  const aileron = toward(p.aileron, clamp(stick.roll, -1, 1) * t.maxAileron, t.aileronRate * dt)
  const elevator = toward(p.elevator, clamp(stick.pitch, -1, 1) * t.maxElevator, t.elevatorRate * dt)
  const rudder = toward(p.rudder, clamp(stick.yaw, -1, 1) * t.maxRudder, t.rudderRate * dt)
  const surfaces = { aileron, elevator, rudder }
  const q = p.rot
  const rho = densityAt(f.air, p.pos[1])
  const S = t.wingArea, b = t.span, chord = S / b, aspect = (b * b) / S
  const weight = t.mass * f.gravity
  const { aoa, slip, speed } = windAngles(p, f.air)
  // The engine breathes: thrust falls with the air, so a plane runs out of climb before it runs out
  // of wing; and a propeller's with speed.
  const thr = clamp(p.throttle, 0, 1)
  // Each engine lost takes its share; the ones left, off the middle, yaw the plane toward the lost side.
  // Turned down, a VTOL plane's engine pushes its share of `lift` times the weight at the least (`flight3d.vtol.ts`).
  const way = pushWay(p), down = way[1]
  const more = down > 0 ? down * Math.max(0, f.vtol!.lift * weight - t.maxThrust) * thr * (rho / f.air.density) : 0
  const full = thrustOf(t, thr, rho, f.air.density, speed) + more
  const thrust = full * t.running
  const push = rotate(q, way), up = rotate(q, [0, 1, 0]), right = rotate(q, [1, 0, 0])
  const force = [thrust * push[0], thrust * push[1] - weight, thrust * push[2]]
  // The engine's moment on the airframe: its torque against its turn, and its spinning mass's H × ω.
  const h = t.engineInertia * t.engineSpin * thr * t.running
  // A weight hung below the wing rolls it back level: right wing down (right's y below 0) rolls it left.
  const engine = [h * p.spin[1], -h * p.spin[0] - full * t.arm, t.engineTorque * thr * t.running - weight * (t.pendulum ?? 0) * right[1]]
  if (speed < f.air.calm) {
    return { aoa, slip, speed, qd: 0, cl: 0, cd: 0, lift: 0, drag: 0, side: 0, thrust, weight, stall: 0, surfaces, force, torque: engine }
  }
  const qd = 0.5 * rho * speed * speed
  // The lift polar, on the angle the wing meets the air at, α plus its incidence: linear until the
  // flow lets go, then a flat plate. It keys on that angle's size, so it stalls the same upside down.
  const wing = aoa + t.incidence
  const stall = smootherstep(t.alphaStall - t.stallBlend, t.alphaStall + t.stallBlend, Math.abs(wing))
  const cl = (1 - stall) * (t.clAlpha * wing) + stall * (t.clPostStall * math.sin(2 * wing))
  const sinA = math.sin(wing)
  const cd = t.cd0 + (cl * cl) / (Math.PI * aspect * t.oswald) + stall * t.cdFlatPlate * sinA * sinA + t.brakeCd * clamp(stick.airbrake, 0, 1)
  const lift = qd * S * cl
  const drag = qd * S * cd + qd * t.structureDragArea
  const side = qd * S * t.cyBeta * slip
  // Lift along the body's up with the velocity's part taken out, side force likewise along its right,
  // drag straight back: all three square to the velocity.
  const vh = [p.vel[0] / speed, p.vel[1] / speed, p.vel[2] / speed]
  const perp = (axis: Vec3): Vec3 => {
    const d = axis[0] * vh[0] + axis[1] * vh[1] + axis[2] * vh[2]
    const o = [axis[0] - vh[0] * d, axis[1] - vh[1] * d, axis[2] - vh[2] * d]
    const n = math.hypot(o[0], o[1], o[2])
    return n < 1e-6 ? [0, 0, 0] : [o[0] / n, o[1] / n, o[2] / n]
  }
  const liftDir = perp(up), sideDir = perp(right)
  for (let i = 0; i < 3; i++) force[i] += liftDir[i] * lift - vh[i] * drag + sideDir[i] * side
  // The rates in aviation signs, over twice the speed.
  const twoV = 2 * speed
  const pHat = (-p.spin[2] * b) / twoV, qHat = (p.spin[0] * chord) / twoV, rHat = (-p.spin[1] * b) / twoV
  const L = qd * S * b * (t.clDeltaA * aileron + t.clP * pHat + t.roll * cl)
  const M = qd * S * chord * (t.cm0 + t.cmAlpha * aoa + t.cmQ * qHat + t.cmDeltaE * elevator)
  const N = qd * S * b * (t.cnBeta * slip + t.cnR * rHat + t.cnDeltaR * rudder + t.yaw)
  return { aoa, slip, speed, qd, cl, cd, lift, drag, side, thrust, weight, stall, surfaces, force, torque: [M + engine[0], -N + engine[1], -L + engine[2]] }
}

/** Where the path from `a` to `b` first meets the ground, checked every `sweep` metres along it and
 *  at its end, or undefined when it stays above. */
export function impact(ground: (x: number, z: number) => number, a: Vec3, b: Vec3, sweep: number): Vec3 | undefined {
  const n = Math.max(1, Math.ceil(math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / sweep))
  for (let i = 1; i <= n; i++) {
    const k = i / n
    const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k
    const h = ground(x, z)
    if (y <= h) return [x, h, z]
  }
  return undefined
}

/** `p` crashed where it is. */
export function crashed(p: Plane) {
  p.vel = [0, 0, 0]
  p.spin = [0, 0, 0]
  p.throttle = 0
  p.throttling = 0
  p.airbrake = 0
  p.crashed = true
}

/** An aircraft as it moves through air rising at `rise` m/s: its velocity less the air's. */
export const through = <P extends Plane>(p: P, rise: number): P => ({ ...p, vel: [p.vel[0], p.vel[1] - rise, p.vel[2]] })

/** One step of a plane, a helicopter (`flight3d.heli.ts`) or a rocket (`flight3d.rocket.ts`), by its `type`, in place, over `ground` (undefined:
 *  nothing to touch or hit), in air rising at `rise` m/s (`riseAt`). */
export function step(p: Plane, f: Flight, dt: number, ground?: (x: number, z: number) => number, rise = 0): Aero | Rotors | Burn {
  if (isHelicopter(f, p.type)) return stepHeli(p as Heli, f, dt, ground, rise)
  if (isRocket(f, p.type)) return stepRocket(p, f, dt, ground, rise)
  return stepPlane(p, f, dt, ground, rise)
}

/** One step of a plane, in place, over `ground` (undefined: nothing to touch or hit), in air rising at `rise` m/s. */
export function stepPlane(p: Plane, f: Flight, dt: number, ground?: (x: number, z: number) => number, rise = 0): Aero {
  const plane = modelOf(f, p.type)
  const t = shaped(damaged(price(plane.airframe, f.materials), f, p.broken, plane.engines), plane, p.throttle)
  const flown = through(p, rise)
  // The stick and lever it flies on: the pilot's, but for what the autopilot works.
  if (p.autopilot?.route) p.autopilot = routed(p, p.autopilot, plane.autopilot!)
  const hands = p.autopilot ? autopilot(p, p.autopilot, plane.autopilot!, aero(flown, p, f, t, 0), f, t, dt) : p
  const a = aero(flown, hands, f, t, dt)
  if (p.crashed) return a
  const { force, torque } = a
  const m = t.mass
  const Ixx = m * t.rGyrPitch * t.rGyrPitch // body X is the pitch axis
  const Iyy = m * t.rGyrYaw * t.rGyrYaw // body Y is the yaw axis
  const Izz = m * t.rGyrRoll * t.rGyrRoll // body Z is the roll axis
  let push = [force[0] / m, force[1] / m, force[2] / m], twist = [torque[0] / Ixx, torque[1] / Iyy, torque[2] / Izz]
  // With its engine turned down the flight computer turns it, by the share of the push that is up.
  const down = pushWay(p)[1]
  if (down > 0) {
    const turns = computer(p, hands, f.vtol!)
    twist = twist.map((v, i) => v + (turns[i] - v) * down)
  }
  // A plane with a hover flies the two mixed, by how far into it it is; at none, its own alone.
  const hover = plane.hover, share = hover ? hoverShare(p) : 0
  if (hover && share > 0) {
    const h = hoverPush(flown, hover, ground)
    push = push.map((v, i) => v + (h.push[i] - v) * share)
    twist = twist.map((v, i) => v + (h.twist[i] - v) * share)
  }
  p.spin = [p.spin[0] + twist[0] * dt, p.spin[1] + twist[1] * dt, p.spin[2] + twist[2] * dt]
  const turned = p.rot
  p.rot = spinBy(p.rot, p.spin, dt)
  const vel = [p.vel[0] + push[0] * dt, p.vel[1] + push[1] * dt, p.vel[2] + push[2] * dt]
  // A plane dies to the ground, never to the integrator: speed is capped a little over the sheet's
  // own top speed, the direction untouched, so a dive rides the cap instead of chattering on it.
  const cap = f.overspeed * topSpeed(t, f.air.density), size = math.hypot(vel[0], vel[1], vel[2])
  if (size > cap) for (let i = 0; i < 3; i++) vel[i] *= cap / size
  p.vel = vel
  p.aileron = a.surfaces.aileron
  p.elevator = a.surfaces.elevator
  p.rudder = a.surfaces.rudder
  if (!p.hovering) p.throttle = clamp(p.throttle + clamp(hands.throttling, -1, 1) * t.throttleRate * dt, 0, 1)
  if (plane.vtol) p.angle = clamp((p.angle ?? 0) + clamp(p.angling ?? 0, -1, 1) * f.vtol!.turn * dt, 0, 90)
  if (hover) moveHover(p, hover, t.throttleRate, dt)
  // The gear, only drawn, travels toward the button.
  if (plane.gear.retract > 0) p.gear = toward(p.gear, p.gearDown ? 1 : 0, dt / plane.gear.retract)
  const was = p.pos
  let now = [was[0] + vel[0] * dt, was[1] + vel[1] * dt, was[2] + vel[2] * dt]
  // A parachute turns about its canopy: the person swings round it.
  if (plane.pivot) {
    const old = rotate(turned, [0, plane.pivot, 0]), arm = rotate(p.rot, [0, plane.pivot, 0])
    now = now.map((v, i) => v + old[i] - arm[i])
  }
  if (hover && p.hovering && ground) now = onFeet(p, hover, now, dt, ground)
  p.pos = now
  // Parked, a plane that sits on its tail comes level as its engine turns down, so it goes straight up.
  const gear = { ...plane.gear, sit: plane.gear.sit! * (1 - down) } as Required<Gear>
  const lands = f.landing && plane.gear.stand !== undefined
  const hit = ground && (lands
    ? touch(p, was, f.landing!, gear, ground, f.sweep, stallSpeed(t, f.gravity, densityAt(f.air, now[1])), clamp(hands.throttling, -1, 1), dt)
    : impact(ground, was, now, f.sweep))
  if (hit) {
    p.pos = hit
    crashed(p)
  }
  return a
}

/** This scene's ground, off its `ground` mod, as a height under x, z; undefined when it names none. */
export function groundOf(w: W): ((x: number, z: number) => number) | undefined {
  const g = mod<Ground>(w.world, 'flight3d', 'ground')
  return g && ((x, z) => g(w, x, z))
}

/** How fast this scene's air rises at `at`, m/s, off its `updrafts` mod; 0 when it names none. */
export const riseAt = (w: W, at: Vec3) => mod<Updrafts>(w.world, 'flight3d', 'updrafts')?.(w, at) ?? 0

export const flight3d: Kind = {
  tick(me: Row, dt, w) {
    step(me.data as Plane, w.world.flight3d as Flight, dt, groundOf(w), riseAt(w, me.data.pos))
  },
}
