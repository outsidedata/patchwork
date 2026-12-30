// The flight controller of a drone in realistic modeling (`drone3d.realistic.ts`), built the way Betaflight is and set in its
// numbers: the sticks through the rates to a turn the pilot asks for, the gyro through its filters to the turn there is, and P,
// I, D and feedforward between them mixed onto four motors. Source: github.com/betaflight/betaflight, src/main/fc/rc.c,
// flight/pid.c, flight/mixer.c.
//
// A build gives it two blocks (`drone3d.build.ts`):
//   rates   { type, pitch, yaw, roll }, each of the three with its type's own numbers, as the Betaflight Configurator shows them:
//             actual      center, max (°/s), expo (0 to 1)
//             betaflight  rate, super, expo
//             raceflight  rate, acro, expo
//             kiss        rate, super, curve
//             quick       rate, max (°/s), expo
//   tune    pitch, yaw, roll   { p, i, d, f }
//           relax         Hz, I term relax's cutoff
//           antigravity   its gain: more I while the throttle moves
//           tpa           { rate, breakpoint }: % less D at full throttle, from that throttle (1000 to 2000)
//           linear        %, thrust linearization
//           sag           %, battery sag compensation
//           idle, limit   %, the least a motor turns at and the most
//           filters       { gyro, dterm, stick } Hz, and rpm, true to take the motors' own shake out of the gyro
//           angle         { strength, limit }: how hard it levels, and the most it tips, °
//           horizon       its level strength
//           trainer       °, acro trainer's limit
//           hold          { climb, deadband }: m/s at full stick, and % of the stick's way about its middle that holds
//           rescue        { height, speed }: m over home it flies back at, and m/s
//           launch        { throttle, angle }: % that lets it go, and how far nose down it waits, °
//           turtle        %, the motors' power flipping it
//
// THE MODES, each a row's `mode`:
//   acro       a stick is a turn, and let go it stays as it is. Air mode: it turns as well at no throttle as at any.
//   angle      the right stick is how far it is tipped, and let go it is level.
//   horizon    angle about the stick's middle, acro toward its end.
//   trainer    acro that will not tip past a limit.
//   altitude   angle, its height held while the throttle is about its middle, else climbing or sinking by it.
//   position   altitude, its place held too while the right stick is let go.
//   cinema     position, for a drone whose camera is on a gimbal and whose sticks are the table `cinema` (`drone3d.plugin.ts`).
//   rescue     flies itself home: up, over, down, and its motors off once it stands.
//   launch     waits nose down on the ground, and is acro once the throttle passes its trigger.
//   turtle     on its back: the right stick turns two motors backwards, and it flips over the way the stick is pushed.
//   3d         the throttle's middle is nothing, over it the motors push up and under it down, so it flies upside down.
import * as math from '#plugins/math/math.sim.ts'
import type { Built } from './drone3d.build.ts'

export type Gains = { p: number; i: number; d: number; f: number }
export type Tune = {
  pitch: Gains; yaw: Gains; roll: Gains
  relax: number; antigravity: number; tpa: { rate: number; breakpoint: number }; linear: number; sag: number; idle: number; limit: number
  filters: { gyro: number; dterm: number; stick: number; rpm: boolean }
  angle: { strength: number; limit: number }; horizon: number; trainer: number
  hold: { climb: number; deadband: number }; rescue: { height: number; speed: number }; launch: { throttle: number; angle: number }; turtle: number
}
export type Rates = { type: string } & Record<'pitch' | 'yaw' | 'roll', Record<string, number>>
export type Build = { rates: Rates; tune: Tune }

/** What it remembers from step to step. Threes are pitch, yaw, roll, about the drone's right, top and tail. */
export type Memory = {
  gyro: number[]; notch: number[]; last: number[]; bent: number[]; bent2: number[]; i: number[]
  set: number[]; slow: number[]; ease: number
  /** The mode it was in, and what that mode keeps. */
  mode: string; height: number; at: number[]; lift: number; gone: boolean
}
export const blank = (): Memory => ({
  gyro: [0, 0, 0], notch: Array(24).fill(0), last: [0, 0, 0], bent: [0, 0, 0], bent2: [0, 0, 0], i: [0, 0, 0],
  set: [0, 0, 0], slow: [0, 0, 0], ease: 0, mode: '', height: 0, at: [0, 0], lift: 0, gone: false,
})

/** The drone as its modes see it. Its sticks are its row's. */
export type Seen = {
  b: Built; sticks: { throttle: number; yaw: number; pitch: number; roll: number }
  pos: number[]; vel: number[]; home: number[]; touching: boolean; gravity: number; dt: number
  /** A way of the world's in the drone's own axes, and the drone's in the world's. */
  inBody: (v: number[]) => number[]; inWorld: (v: number[]) => number[]
  m: Memory
}
/** What a mode asks for: a turn (°/s about its right, top and tail) and a throttle, or each motor by itself. */
export type Asked = { turn: number[]; throttle: number; motors?: number[]; both?: boolean; waits?: boolean }

const DEG = Math.PI / 180
const hold = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const cube = (x: number) => x * x * x
const LIMIT = 1998

// ---------------------------------------------------------------- rates

const over = (x: number) => 1 / hold(1 - x, 0.01, 1)
/** °/s a stick at `x`, −1 to 1, asks for, by the type of its rates. */
export const RATES: Record<string, (r: Record<string, number>, x: number) => number> = {
  actual({ center, max, expo }, x) {
    return x * center + Math.max(0, max - center) * Math.abs(x) * (x * x * cube(x) * expo + x * (1 - expo))
  },
  betaflight({ rate, super: more, expo }, x) {
    const a = Math.abs(x), y = x * cube(a) * expo + x * (1 - expo), r = rate > 2 ? rate + 14.54 * (rate - 2) : rate
    return 200 * r * y * over(a * more)
  },
  raceflight({ rate, acro, expo }, x) {
    const y = (1 + 0.01 * expo * (x * x - 1)) * x
    return rate * y * (1 + Math.abs(x) * acro * 0.01)
  },
  kiss({ rate, super: more, curve }, x) {
    return hold(200 * over(Math.abs(x) * more) * (cube(x) * curve + x * (1 - curve)) * rate, -LIMIT, LIMIT)
  },
  quick({ rate, max, expo }, x) {
    const c = rate * 200, top = Math.max(max, c), a = Math.abs(x)
    return hold(x * c * over((cube(a) * expo + a * (1 - expo)) * (1 - c / top)), -LIMIT, LIMIT)
  },
}

// ---------------------------------------------------------------- throttle

// What reaches a motor, 0 to 1 of the battery, for `x` of the mix.
const output = (t: Tune, x: number, range: number) => {
  const e = t.linear / 100, idle = t.idle / 100
  return idle + ((t.limit / 100) * range - idle) * Math.min(1, x * (1 + e * (1 - x) * (1 - x)))
}
const thrown = (t: Tune, x: number) => x * (1 - (t.linear / 100) * (1 - x))

/** The share of the battery sag compensation leaves the motors, with a cell at `volts`. */
export const range = (t: Tune, volts: number) => 1 - (t.sag / 100) * ((4.2 - 3.5) / 4.2) * (1 - hold((4.2 - volts) / (4.2 - 3.5), 0, 1))

/** The throttle that holds a drone still on a full battery. */
export function hovering({ build: { tune }, hover, cell }: Built): number {
  let low = 0, high = 1
  for (let i = 0; i < 20; i++) {
    const x = (low + high) / 2
    if (output(tune, thrown(tune, x), range(tune, cell.volts.at(-1)!)) < hover.duty) low = x
    else high = x
  }
  return (low + high) / 2
}

// The stick's way, 0 to 1, to a throttle: nothing at its bottom, all of it at its top, and holding still at the build's `hover`.
const curve = (b: Built, way: number) => math.pow(way, math.log(hovering(b)) / math.log(b.build.throttle.hover))

// ---------------------------------------------------------------- modes

const rated = ({ b: { build: { rates } }, sticks }: Seen) =>
  [-RATES[rates.type](rates.pitch, sticks.pitch), -RATES[rates.type](rates.yaw, sticks.yaw), -RATES[rates.type](rates.roll, sticks.roll)]
const pushed = (s: Seen) => curve(s.b, (1 + s.sticks.throttle) / 2)

// Its nose and its right, laid flat.
function heading({ inWorld }: Seen) {
  const [x, , z] = inWorld([0, 0, -1]), l = math.hypot(x, z) || 1
  return { nose: [x / l, z / l], right: [-z / l, x / l] }
}

// °/s that turn the drone's top toward `way` of the world, `strength` °/s for each 10° it is off.
function toward(s: Seen, way: number[], strength: number) {
  const [x, y, z] = s.inBody(way), off = math.hypot(x, z), angle = math.atan2(off, y) / DEG
  const k = off > 1e-6 ? (strength * 0.1 * angle) / off : 0
  // Straight upside down there is no nearer way round: it rolls.
  return off > 1e-6 ? [z * k, 0, -x * k] : [0, 0, y < 0 ? strength * 18 : 0]
}

// The way of the world its top points, tipped `ahead` and `aside` degrees from upright.
function tipped(s: Seen, ahead: number, aside: number) {
  const { nose, right } = heading(s), a = math.tan(ahead * DEG), r = math.tan(aside * DEG)
  return [nose[0] * a + right[0] * r, 1, nose[1] * a + right[1] * r]
}

function levelled(s: Seen, ahead: number, aside: number) {
  const { angle } = s.b.build.tune, turn = toward(s, tipped(s, ahead, aside), angle.strength)
  turn[1] = rated(s)[1]
  return turn
}

// The throttle that climbs at `climb` m/s, whatever the battery gives and however far it is tipped.
function climbing(s: Seen, climb: number) {
  const base = hovering(s.b), off = climb - s.vel[1], up = Math.max(0.3, s.inWorld([0, 1, 0])[1])
  s.m.lift = hold(s.m.lift + off * s.dt * 0.4, -0.8, 3)
  return hold((base * (1 + 0.35 * off + s.m.lift)) / Math.sqrt(up), 0, 1)
}

// The climb the throttle stick asks for, holding its height about the middle.
function climb(s: Seen) {
  const { hold: { climb: most, deadband } } = s.b.build.tune, x = s.sticks.throttle, dead = deadband / 100
  if (Math.abs(x) > dead) {
    s.m.height = s.pos[1]
    return (Math.sign(x) * most * (Math.abs(x) - dead)) / (1 - dead)
  }
  return hold((s.m.height - s.pos[1]) * 1.5, -most, most)
}

// Its top's way to move over the ground at `x`, `z` m/s.
function moving(s: Seen, x: number, z: number) {
  const most = math.tan(s.b.build.tune.angle.limit * DEG * 0.6)
  const a = [(x - s.vel[0]) * 0.18, (z - s.vel[2]) * 0.18], l = math.hypot(a[0], a[1])
  return [a[0] * Math.min(1, most / (l || 1)), 1, a[1] * Math.min(1, most / (l || 1))]
}

export const MODES: Record<string, (s: Seen) => Asked> = {
  acro: s => ({ turn: rated(s), throttle: pushed(s) }),

  angle(s) {
    const { limit } = s.b.build.tune.angle
    return { turn: levelled(s, s.sticks.pitch * limit, s.sticks.roll * limit), throttle: pushed(s) }
  },

  horizon(s) {
    // Betaflight's `calcHorizonLevelStrength`: least with the stick past 75 % or the drone past 135°.
    const tilt = math.acos(hold(s.inWorld([0, 1, 0])[1], -1, 1)) / DEG, stick = Math.max(Math.abs(s.sticks.pitch), Math.abs(s.sticks.roll))
    const level = Math.max(0, (135 - tilt) / 135) * Math.max(0, (0.75 - stick) / 0.75), turn = rated(s), back = toward(s, [0, 1, 0], s.b.build.tune.horizon)
    return { turn: turn.map((r, i) => (i === 1 ? r : r + back[i] * level)), throttle: pushed(s) }
  },

  trainer(s) {
    const limit = s.b.build.tune.trainer, turn = rated(s), [x, y, z] = s.inBody([0, 1, 0])
    // How far its nose is up and its left side down. The nearer the limit, the slower it may turn toward it.
    const nose = -math.asin(hold(z, -1, 1)) / DEG, left = math.atan2(x, y) / DEG
    for (const [axis, now] of [[0, nose], [2, left]]) turn[axis] = hold(turn[axis], (-limit - now) * 7.5, (limit - now) * 7.5)
    return { turn, throttle: pushed(s) }
  },

  altitude(s) {
    const { limit } = s.b.build.tune.angle
    return { turn: levelled(s, s.sticks.pitch * limit, s.sticks.roll * limit), throttle: climbing(s, climb(s)) }
  },

  position(s) {
    const { angle, hold: { deadband } } = s.b.build.tune, { pitch, roll } = s.sticks
    if (Math.max(Math.abs(pitch), Math.abs(roll)) > deadband / 100) {
      s.m.at = [s.pos[0], s.pos[2]]
      return MODES.altitude(s)
    }
    const turn = toward(s, moving(s, hold((s.m.at[0] - s.pos[0]) * 0.8, -5, 5), hold((s.m.at[1] - s.pos[2]) * 0.8, -5, 5)), angle.strength)
    turn[1] = rated(s)[1]
    return { turn, throttle: climbing(s, climb(s)) }
  },

  cinema: s => MODES.position(s),

  rescue(s) {
    const { angle, rescue: { height, speed } } = s.b.build.tune, x = s.home[0] - s.pos[0], z = s.home[2] - s.pos[2], far = math.hypot(x, z)
    if (far < 3 && s.touching) s.m.gone = true
    if (s.m.gone) return { turn: [0, 0, 0], throttle: 0, motors: [0, 0, 0, 0] }
    const top = s.home[1] + height
    // Up first, then home, then down over the last metres of the way.
    const near = far < 12, high = near || s.pos[1] > top - 2, fast = high ? Math.min(speed, far * 0.6) : 0
    const up = near ? (far < 2 ? (s.pos[1] - s.home[1] > 4 ? -3 : -0.8) : hold(s.home[1] + Math.max(4, height * (far / 12)) - s.pos[1], -3, 3)) : hold(top - s.pos[1], -4, 4)
    const turn = toward(s, moving(s, (x / (far || 1)) * fast, (z / (far || 1)) * fast), angle.strength)
    if (far > 3) {
      const { nose, right } = heading(s)
      turn[1] = hold((-math.atan2(right[0] * x + right[1] * z, nose[0] * x + nose[1] * z) / DEG) * 2, -90, 90)
    }
    return { turn, throttle: climbing(s, up) }
  },

  launch(s) {
    const { launch, angle } = s.b.build.tune, throttle = pushed(s)
    if (throttle * 100 > launch.throttle) s.m.gone = true
    return s.m.gone ? { turn: rated(s), throttle } : { turn: toward(s, tipped(s, launch.angle, 0), angle.strength), throttle: 0, waits: true }
  },

  turtle(s) {
    const { pitch, roll } = s.sticks, on = s.inWorld([0, 1, 0])[1] < 0.5
    return { turn: [0, 0, 0], throttle: 0, motors: s.b.motors.map(({ x, z }) => (on ? -Math.min(1, Math.max(0, Math.sign(x) * roll - Math.sign(z) * pitch)) * (s.b.build.tune.turtle / 100) : 0)) }
  },

  '3d': s => ({ turn: rated(s), throttle: Math.sign(s.sticks.throttle) * curve(s.b, Math.abs(s.sticks.throttle)), both: true }),
}

/** What the row's mode asks for this frame. A mode it has just come to starts from where the drone is. */
export function asking(s: Seen, mode: string): Asked {
  if (s.m.mode !== mode) Object.assign(s.m, { mode, height: s.pos[1], at: [s.pos[0], s.pos[2]], lift: 0, gone: false })
  return MODES[mode](s)
}

// ---------------------------------------------------------------- the loop

const P = 0.032029, I = 0.244381, D = 0.000529, F = 0.013754 * 0.01 // pid.h's scales
const AXES = ['pitch', 'yaw', 'roll'] as const

/** What stays the same through a frame's steps of `h` seconds: how far each filter goes in one, and the motors' notches. */
export function settled({ build: { tune } }: Built, speeds: number[], h: number) {
  const step = (hz: number) => 1 - math.exp(-2 * Math.PI * hz * h)
  const notch = speeds.map(speed => {
    const w = Math.abs(speed) * h
    // Betaflight's rpm filter leaves a motor under 100 turns a second alone; over half the steps a second there is nothing to see.
    if (!tune.filters.rpm || Math.abs(speed) < 100 * 2 * Math.PI || w > 0.95 * Math.PI) return undefined
    const a = math.sin(w) / 10, d = 1 / (1 + a)
    return { b0: d, b1: -2 * math.cos(w) * d, a2: (1 - a) * d }
  })
  return { h, gyro: step(tune.filters.gyro), dterm: step(tune.filters.dterm), dterm2: step(2 * tune.filters.dterm), stick: step(tune.filters.stick), relax: step(tune.relax), ease: step(5), notch }
}

/** One step: what the gyro reads (°/s) and what is asked to the share of the battery each motor gets, under 0 backwards. */
export function control(b: Built, m: Memory, k: ReturnType<typeof settled>, read: number[], asked: Asked, span: number, quiet: boolean): number[] {
  const { tune } = b.build
  if (asked.motors) return asked.motors.map(v => v * span)
  const lift = Math.sign(asked.throttle) * thrown(tune, Math.abs(asked.throttle))
  m.ease += (Math.abs(asked.throttle) - m.ease) * k.ease
  const heavy = 1 + (tune.antigravity / 80) * 4 * Math.abs(Math.abs(asked.throttle) - m.ease)
  const from = (tune.tpa.breakpoint - 1000) / 1000, thin = 1 - (tune.tpa.rate / 100) * hold((Math.abs(lift) - from) / (1 - from), 0, 1)
  const out = [0, 0, 0]
  for (let a = 0; a < 3; a++) {
    let seen = read[a]
    for (let n = 0; n < 4; n++) {
      const f = k.notch[n]
      if (!f) continue
      const j = (n * 3 + a) * 2, y = f.b0 * seen + m.notch[j]
      m.notch[j] = f.b1 * seen - f.b1 * y + m.notch[j + 1]
      m.notch[j + 1] = f.b0 * seen - f.a2 * y
      seen = y
    }
    m.gyro[a] += (seen - m.gyro[a]) * k.gyro
    const was = m.set[a]
    m.set[a] += (asked.turn[a] - was) * k.stick
    m.slow[a] += (m.set[a] - m.slow[a]) * k.relax
    const g = tune[AXES[a]], off = m.set[a] - m.gyro[a]
    const calm = a === 1 ? 1 : Math.max(0, 1 - Math.abs(m.set[a] - m.slow[a]) / 40)
    m.i[a] = quiet ? 0 : hold(m.i[a] + I * g.i * off * calm * heavy * k.h, -400, 400)
    const bend = (m.last[a] - m.gyro[a]) / k.h
    m.last[a] = m.gyro[a]
    m.bent[a] += (bend - m.bent[a]) * k.dterm
    m.bent2[a] += (m.bent[a] - m.bent2[a]) * k.dterm2
    const sum = P * g.p * off + m.i[a] + D * g.d * m.bent2[a] * thin + (F * g.f * (m.set[a] - was)) / k.h
    out[a] = quiet ? 0 : hold(sum, a === 1 ? -400 : -500, a === 1 ? 400 : 500) / 1000
  }
  const mix = b.motors.map(({ x, z, way }) => -Math.sign(z) * out[0] - way * out[1] + Math.sign(x) * out[2])
  // Air mode: the mix comes first, and the throttle gives it room.
  const low = Math.min(...mix), high = Math.max(...mix), least = asked.both ? -1 : 0, k2 = Math.min(1, (1 - least) / Math.max(1e-9, high - low))
  const at = hold(lift, least - low * k2, 1 - high * k2)
  return mix.map(v => {
    const x = hold(at + v * k2, least, 1)
    return (x < 0 ? -1 : 1) * output(tune, Math.abs(x), span)
  })
}
