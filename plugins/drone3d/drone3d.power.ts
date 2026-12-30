// What drives a drone in realistic modeling (`drone3d.realistic.ts`): its propellers, its motors with their speed
// controllers, and its battery. The parts' numbers are `drone3d.parts.json`'s; the constants here are one set for every part.
//
// THE PROPELLER is cut into six rings. Each ring's piece of blade meets the air at its own angle, from its own speed round, the
// air coming through (`through`, m/s along the propeller's axis, down through it positive) and across (`across`), and the air
// the propeller itself draws down (`drawn`). Its lift and drag at that angle, added up, are the propeller's thrust and the
// torque it takes. `drawn` is kept from step to step and settles toward what that thrust draws (`drawing`).
//
// THE MOTOR is a DC motor of its KV and ohms. It loses some to its bearings and iron, turns its windings later the faster it
// goes, and gives less for each amp near its most.
//
// THE BATTERY is a voltage by its charge (`kinds`), less what its ohms take of the current: most of it at once, the rest
// building up and fading over seconds (`sag`). Cold and nearly empty, its ohms are higher.
//
// The constants were fitted together to 51 rows of makers' thrust tables, for motors from an 0802 to a 3115, and to two tables
// of 0802 motors. README, How close it is, says how far off they are on the rows they were not fitted to.
import * as math from '#plugins/math/math.sim.ts'

export type Motor = { stator: string; kv: number; ohms: number; idle: { amps: number; volts: number }; amps: number; magnets: number; mass: number }
export type Prop = { diameter: number; pitch: number; blades: number; width: number; stiff: number; mass: number }
export type Battery = { kind: string; cells: number; capacity: number; ohms: number; mass: number }
export type Esc = { amps: number; ohms: number; brake: boolean; mass: number }
export type Cell = { volts: number[]; low: number }

const INCH = 0.0254
const THICK = 1.55e-5 // the air's viscosity over its density, m²/s
const RINGS = 6
// Each ring's middle, a share of the radius: the inner fifth is hub.
const RING = Array.from({ length: RINGS }, (_, k) => 0.2 + (0.8 * (k + 0.5)) / RINGS)
// The blade's width at each ring, over its working width.
const TAPER = RING.map(x => 1.19 * (x < 0.55 ? 0.75 + 0.45 * x : 1.13 - 0.62 * ((x - 0.55) / 0.45) * ((x - 0.55) / 0.45)))
const LIFT = 4.0505, CAMBER = 0.0967, SMALL = 35536, STALL = 0.8, DRAG = 0.03626, SKIN = 6.0524, BENT = 0.0934, TIP = 0.6768
const FLAT = 1.77 // a stalled blade's push, as a flat plate's
const TWIST = 0.02 // radians a blade of half stiffness gives at the tip at 200 m/s
export const PULL = 1.5987 // how much more thrust a propeller gets of the air it draws than the plain sum says

const LATE = 8.425e-5, LATER = 0.5589, FULL = 2.105, RIPPLE = 0.2721, STILL = 0.7838
const COPPER = 0.00393 // more ohms for each °C
const HOT = 130, HOTTEST = 150, BURN = 200 // °C: a motor weakens from the first to the second, and past the third burns

const NOW = 0.7, LATERSAG = 0.6 // the shares of a battery's ohms that take their volts at once, and over SETTLE
const SETTLE = 3.3 // s, Bauersfeld and Scaramuzza 2022
const EMPTY = 100 // volts a cell falls for each whole charge taken past empty

export const radius = (p: Prop) => (p.diameter * INCH) / 2

/** The angle each ring of the blade is set at. */
export const angles = (p: Prop) => RING.map(x => math.atan2((p.pitch * INCH) / (2 * Math.PI), x * radius(p)))

/** Thrust (N) and torque (N m) of the propeller turning at `speed` rad/s. `set` is its `angles`. */
export function pull(p: Prop, set: number[], duct: number, rho: number, speed: number, through: number, across: number, drawn: number): { thrust: number; torque: number } {
  const r = radius(p), down = through + drawn, soft = TWIST * (1 / p.stiff - 1) * ((speed * r) / 200) * ((speed * r) / 200)
  let thrust = 0, torque = 0
  for (let k = 0; k < RINGS; k++) {
    const at = RING[k] * r, wide = p.width * TAPER[k], round = speed * at
    const fast = Math.sqrt(round * round + 0.5 * across * across + down * down)
    const re = (fast * wide) / THICK, small = 1 / (1 + (re / SMALL) * (re / SMALL))
    const s = math.sin(set[k] - soft * RING[k] - math.atan2(down, round) + CAMBER * (1 - small))
    const q = (s / STALL) * (s / STALL), held = 1 / (1 + q * q)
    const lift = LIFT * s * held + (1 - held) * FLAT * s
    const drag = DRAG + SKIN / Math.sqrt(re) + small * BENT * lift * lift + (1 - held) * FLAT * s * s
    const push = 0.5 * rho * fast * wide * p.blades * (0.8 / RINGS) * r
    const tip = k === RINGS - 1 ? TIP + (1 - TIP) * duct : 1
    thrust += push * (lift * tip * round - drag * down)
    torque += push * at * (lift * tip * down + drag * round)
  }
  return { thrust, torque }
}

/** The air (m/s) a propeller giving `thrust` draws, when `drawn` is what it draws now. */
export function drawing(p: Prop, rho: number, thrust: number, through: number, across: number, drawn: number): number {
  const r = radius(p), past = Math.sqrt(across * across + (through + drawn) * (through + drawn))
  return thrust / PULL / (2 * rho * Math.PI * r * r * Math.max(past, 0.5))
}

/** The air a propeller giving `thrust` draws hanging still. */
export const still = (p: Prop, rho: number, thrust: number) => Math.sqrt(thrust / PULL / (2 * rho * Math.PI * radius(p) * radius(p)))

/** The torque a motor gives for each amp, N m. */
export const grip = (m: Motor) => 60 / (2 * Math.PI * m.kv)

/** The torque (N m) a motor at `speed` rad/s and `warm` °C gives on `duty`, 0 to 1, of the battery's `volts`; the amps in its
 *  windings, and those it takes from the battery. */
export function drive(m: Motor, esc: Esc, duty: number, volts: number, speed: number, warm: number): { torque: number; amps: number; taken: number } {
  const kt = grip(m), v = Math.abs(speed)
  const ohms = m.ohms * (1 + COPPER * (warm - 25)) + esc.ohms
  const late = m.ohms * LATE * math.pow(Math.max(1, m.mass / 0.033), LATER) * (m.magnets / 2)
  let amps = (duty * volts - kt * speed) / (ohms + late * v)
  // A speed controller lets a punch go over its rating and no further, and slows the motor only when it has a brake.
  amps = Math.max(esc.brake ? -1.5 * esc.amps : 0, Math.min(1.5 * esc.amps, amps))
  const weak = 1 - 0.1 * Math.max(0, Math.min(1, (warm - HOT) / (HOTTEST - HOT)))
  const near = amps / (FULL * m.amps)
  const idle = kt * m.idle.amps * (STILL + ((1 - STILL) * v * kt) / m.idle.volts)
  return {
    torque: (kt * amps * weak) / (1 + near * near) - idle * Math.max(-1, Math.min(1, speed / 20)),
    amps,
    taken: duty * amps + (RIPPLE * m.idle.amps * 4 * duty * (1 - duty) * volts) / m.idle.volts,
  }
}

/** A motor's warmth after `dt` with `amps` in it and `wind` m/s of air over it; and what is left of it, 1 whole to 0 burnt out. */
export function heat(m: Motor, warm: number, left: number, amps: number, wind: number, air: number, dt: number): { warm: number; left: number } {
  const made = amps * amps * m.ohms * (1 + COPPER * (warm - 25))
  const lost = 0.35 * math.pow(m.mass / 0.033, 0.67) * (0.2 + 0.8 * math.pow(wind / 12, 0.8)) * (warm - air)
  const now = warm + ((made - lost) * dt) / (300 * m.mass)
  return { warm: now, left: now > BURN ? Math.max(0, left - dt / 3) : left }
}

/** The volts of a cell at rest, by its charge. */
export function rest(c: Cell, charge: number): number {
  if (charge <= 0) return Math.max(0.5, c.volts[0] + EMPTY * charge)
  const last = c.volts.length - 1, x = Math.min(1, charge) * last, i = Math.min(last - 1, Math.floor(x))
  return c.volts[i] + (c.volts[i + 1] - c.volts[i]) * (x - i)
}

/** The ohms of the whole battery at a charge and a warmth. */
export function ohms(b: Battery, charge: number, warm: number): number {
  return b.ohms * b.cells * math.exp(1900 * (1 / (warm + 273.15) - 1 / 298.15)) * (1 + 1.2 * math.exp(-Math.max(0, charge) / 0.06))
}

/** The volts at its plug while `amps` flow. */
export const plug = (b: Battery, c: Cell, charge: number, sag: number, ohm: number, amps: number) => rest(c, charge) * b.cells - sag - NOW * ohm * amps

/** `sag` after `dt` of `amps`. */
export const sagging = (sag: number, ohm: number, amps: number, dt: number) => sag + (LATERSAG * ohm * amps - sag) * (1 - math.exp(-dt / SETTLE))

/** A battery's warmth after `dt` of `amps`. */
export const warming = (b: Battery, warm: number, ohm: number, amps: number, air: number, dt: number) =>
  warm + ((amps * amps * ohm - 0.02 * math.pow(b.mass / 0.01, 0.67) * (warm - air)) * dt) / (1000 * b.mass)
