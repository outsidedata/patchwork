// A drone flown from its parts: realistic modeling, `world.drone3d.modeling: 'realistic'` (`drone3d.sim.ts`).
//
// Each step of the game's is cut into steps of 1/1920 s. In each, the flight controller (`drone3d.controller.ts`) reads the gyro and sets
// the four motors; each motor turns its propeller on what the battery gives now (`drone3d.power.ts`); each propeller pushes by the air
// through it (`drone3d.air.ts`); and the drone moves and turns by where each of the four pushes. Once a frame its battery drains and
// warms, its motors warm, the ground under each propeller is felt for, and its mode reads the sticks. What it touches is
// `drone3d.body.ts`'s.
//
// What it remembers is the row's `flight`:
//   charge, sag, volts, cell, amps, used, warm, low   the battery: its charge, 1 full to 0 empty; volts it has still to recover; the
//               volts at its plug and of one cell; the amps flowing; Ah used; °C; true with a cell under its kind's `low`.
//   motors      four, front right, front left, back left, back right: speed, rad/s, under 0 backwards; amps; warm, °C; air, the m/s
//               its propeller draws; eddy, the shake of the air there; turn, where the propeller is; and what is left of its prop and
//               its motor, 1 whole to 0 gone.
//   controller  what the flight controller remembers (`Memory`).
//   home        where it was handed over, for `rescue`.
//   touching    whether it stands on or lies against something.
//   gust, die   the wind's coming and going, and where its own chance has got to: a scene needs no `seed` for it.
// With `flight` null, or none, it is handed over whole, on a full battery, its motors already holding it up.
import { seeded, type Row, type W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { blowing, CALM, chance, cushion, eddying, gusting, washing, type Air } from './drone3d.air.ts'
import { chipped, first, hurt, points, reach, touch, type Moving } from './drone3d.body.ts'
import { AIR, built, lip, type Built } from './drone3d.build.ts'
import { asking, blank, control, range, settled, type Memory } from './drone3d.controller.ts'
import { drawing, drive, grip, heat, ohms, plug, pull, radius, rest, sagging, warming } from './drone3d.power.ts'
import { spun, turned, type Drone, type Meet } from './drone3d.sim.ts'

export type Spinning = { speed: number; amps: number; warm: number; air: number; eddy: number; turn: number; prop: number; motor: number }
export type Flight = {
  charge: number; sag: number; volts: number; cell: number; amps: number; used: number; warm: number; low: boolean
  motors: Spinning[]; controller: Memory; home: number[]; touching: boolean; gust: number[]; die: number
}

const RATE = 1920 // steps a second
const BACKWARDS = 0.59 // of its thrust a propeller gives turning the wrong way
const SHAKE = 0.3 // m/s an eddy moves the air through a propeller, for each the propeller draws hanging still
const NOISE = 0.12, RATTLE = 1.4 // °/s: the gyro's own noise, and what each motor holding the drone up shakes it by
const EASE = 60 // Hz, how quickly the volts at the plug follow the current

function whole(b: Built, me: Row, warm: number): Flight {
  const { hover, battery, cell } = b, volts = rest(cell, 1) * battery.cells
  return {
    charge: 1, sag: 0, volts, cell: volts / battery.cells, amps: hover.amps, used: 0, warm, low: false,
    motors: b.motors.map(() => ({ speed: hover.speed, amps: 0, warm, air: hover.drawn, eddy: 0, turn: 0, prop: 1, motor: 1 })),
    controller: blank(), home: [...me.data.pos], touching: false, gust: [0, 0], die: Math.imul(me.id + 1, 0x9e3779b1) >>> 0,
  }
}

const taken = ({ controller: c, ...f }: Flight): Flight => ({
  ...f, motors: f.motors.map(m => ({ ...m })),
  controller: { ...c, gyro: [...c.gyro], notch: [...c.notch], last: [...c.last], bent: [...c.bent], bent2: [...c.bent2], i: [...c.i], set: [...c.set], slow: [...c.slow] },
})

/** One step of the game's for the drone `me`. */
export function flyRealistic(me: Row, w: W, dt: number) {
  const row = me.data, { gravity, drones, air = CALM } = w.world.drone3d as { gravity: number; drones: Record<string, Drone>; air?: Air }
  const k = drones[row.drone], b = built(w.world, row.drone)
  const { frame, motor, prop, battery, esc, cell, mass, turning, build: { tune, watts } } = b
  const f = row.flight ? taken(row.flight) : whole(b, me, air.temperature)
  const die = seeded(f.die), meets = modsOf<Meet>(w.world, 'drone3d', 'meets')
  const d: Moving = { pos: [...row.pos], vel: [...row.vel], spin: [...row.spin], rot: [...row.rot] }
  const n = Math.max(1, Math.round(dt * RATE)), h = dt / n, r = radius(prop), kt = grip(motor)
  const inWorld = (v: number[]) => turned(d.rot, v)
  const inBody = (v: number[]) => turned([-d.rot[0], -d.rot[1], -d.rot[2], d.rot[3]], v)

  // Once a frame: the wind, the ground under each propeller, what is near, and what the pilot asks.
  f.gust = gusting(f.gust, air.gusts, dt, die)
  const under = first(w, meets, d.pos, [0, -1, 0], 10, 0.25), wind = blowing(air, f.gust, under ? under.t + 0.25 : 10)
  const down = inWorld([0, -1, 0])
  const high = b.motors.map(({ x, y, z }) => first(w, meets, inWorld([x, y, z]).map((v, i) => v + d.pos[i]), down, 5 * r, 0.02)?.t)
  const fast = math.hypot(d.vel[0], d.vel[1], d.vel[2])
  const near = f.touching || !!first(w, meets, d.pos, fast ? d.vel.map(v => v / fast) : [0, -1, 0], fast * dt + 0.03, reach(b))
  const all = near ? points(b) : []
  const { throttle, yaw, pitch, roll } = row
  const asked = asking({ b, sticks: { throttle, yaw, pitch, roll }, pos: d.pos, vel: d.vel, home: f.home, touching: f.touching, gravity, dt, inBody, inWorld, m: f.controller }, row.mode)
  // Standing on something with no throttle, it lets its motors idle and does not fight the ground.
  const quiet = f.touching && Math.abs(asked.throttle) < 0.04 && !asked.waits
  const filters = settled(b, f.motors.map(m => m.speed), h), ohm = ohms(battery, f.charge, f.warm)
  const share = range(tune, f.volts / battery.cells), ease = 1 - math.exp(-2 * Math.PI * EASE * h)
  const calm = Math.sqrt((mass * gravity) / 4 / (2 * AIR * Math.PI * r * r)) // the air a propeller draws hanging still, by the plain sum
  const stiff = (kt * kt) / (motor.ohms + esc.ohms) / b.spin
  const work = [0, 0, 0, 0]
  let flowed = 0, pushed = 0, touching = false

  for (let s = 0; s < n; s++) {
    const turns = d.spin.map(v => (v * 180) / Math.PI + NOISE * chance(die))
    for (const m of f.motors) {
      m.turn = (m.turn + m.speed * h) % (2 * Math.PI)
      const a = RATTLE * (Math.abs(m.speed) / b.hover.speed) * (1 + 8 * (1 - m.prop))
      turns[0] += a * math.sin(m.turn)
      turns[2] += a * math.cos(m.turn)
      turns[1] += 0.2 * a * math.sin(m.turn)
    }
    const set = row.crashed ? [0, 0, 0, 0] : control(b, f.controller, filters, turns, asked, share, quiet)

    const past = inBody([d.vel[0] - wind[0], d.vel[1] - wind[1], d.vel[2] - wind[2]])
    const push = [0, 0, 0], twist = [0, 0, 0]
    let amps = watts / f.volts, held = 0
    for (let i = 0; i < 4; i++) {
      const m = f.motors[i], { x, y, z, way } = b.motors[i], back = m.speed < 0 ? -1 : 1, speed = Math.abs(m.speed)
      const ax = past[0] + d.spin[1] * z - d.spin[2] * y, ay = past[1] + d.spin[2] * x - d.spin[0] * z, az = past[2] + d.spin[0] * y - d.spin[1] * x
      const across = Math.sqrt(ax * ax + az * az), over = across / calm, through = ay * back
      const { lost, shake } = washing(-through / calm, over), rough = SHAKE * calm * (shake * air.propwash + 1.2 * (1 - m.prop)) + air.turbulence
      m.eddy = rough > 0 ? eddying(m.eddy, r, m.air, h, die) : 0
      const got = speed > 20 ? pull(prop, b.set, frame.duct, AIR, speed, through + rough * m.eddy, across, m.air) : { thrust: 0, torque: 0 }
      m.air += (drawing(prop, AIR, got.thrust, through, across, m.air) - m.air) * (1 - math.exp((-h * Math.max(2, across + m.air)) / (0.45 * r)))
      const left = m.prop < 0.3 ? 0.2 : 0.5 + 0.5 * m.prop
      const lift = got.thrust * left * back * (back < 0 ? BACKWARDS : 1) * lip(frame, over) * (1 - lost) * (1 + (high[i] === undefined ? 0 : cushion(high[i]! + 0.02, r, over)))

      const to = set[i] < 0 ? -1 : 1, off = row.crashed || m.motor === 0
      const e = off ? { torque: 0, amps: 0, taken: 0 } : drive(motor, esc, Math.abs(set[i]), f.volts, m.speed * to, m.warm)
      const gave = e.torque * to * m.motor
      amps += e.taken
      m.amps = Math.abs(e.taken)
      work[i] += e.amps * e.amps * h
      m.speed += (((gave - got.torque * left * back) / b.spin) * h) / (1 + stiff * h)

      // Its blades lean back from the air that crosses them, and a duct has that air to turn.
      const lean = across > 0.01 ? (Math.abs(lift) / Math.max(20, speed * r) + AIR * Math.PI * r * r * m.air * frame.duct) : 0
      const fx = -lean * ax, fz = -lean * az
      push[0] += fx
      push[1] += lift
      push[2] += fz
      twist[0] += y * fz - z * lift
      twist[1] += z * fx - x * fz - way * gave
      twist[2] += x * lift - y * fx
      held += way * m.speed * b.spin
      pushed += Math.abs(set[i])
    }
    const speed = math.hypot(past[0], past[1], past[2])
    for (let a = 0; a < 3; a++) push[a] -= 0.5 * AIR * speed * frame.drag[a] * past[a]
    // What spins resists being tipped: the drone's own turning, and its four propellers'.
    const [p, q, t] = d.spin
    twist[0] += (turning[1] - turning[2]) * q * t + held * t
    twist[1] += (turning[2] - turning[0]) * t * p
    twist[2] += (turning[0] - turning[1]) * p * q - held * p

    f.volts += (Math.max(0.5 * battery.cells, plug(battery, cell, f.charge, f.sag, ohm, amps)) - f.volts) * ease
    f.amps += (amps - f.amps) * ease
    flowed += amps * h

    const force = inWorld(push)
    for (let a = 0; a < 3; a++) {
      d.vel[a] += (force[a] / mass - (a === 1 ? gravity : 0)) * h
      d.spin[a] += (twist[a] / turning[a]) * h
    }
    if (near) {
      const hit = touch(w, meets, all, b, k.bounce, d, inWorld, inBody, h)
      touching ||= hit.touched
      hit.edge.forEach((into, i) => { f.motors[i].prop = chipped(f.motors[i].prop, into, frame.duct, frame.tough) })
      hit.arm.forEach((into, i) => { f.motors[i].motor = hurt(f.motors[i].motor, Math.max(into, hit.edge[i]), k.crash) })
      if (hit.worst > k.crash) row.crashed = true
    }
    for (let a = 0; a < 3; a++) d.pos[a] += d.vel[a] * h
    d.rot = spun(d.rot, d.spin, h)
  }

  const mean = flowed / dt
  f.sag = sagging(f.sag, ohm, mean, dt)
  f.charge -= flowed / 3600 / battery.capacity
  f.used += flowed / 3600
  f.warm = warming(battery, f.warm, ohm, mean, air.temperature, dt)
  f.cell = f.volts / battery.cells
  f.low = f.cell < cell.low
  for (const [i, m] of f.motors.entries()) {
    const now = heat(motor, m.warm, m.motor, Math.sqrt(work[i] / dt), Math.abs(m.air), air.temperature, dt)
    m.warm = now.warm
    m.motor = now.left
  }
  f.touching = touching
  f.die = die.state
  Object.assign(row, d, { thrust: pushed / n / 4, flight: f })
}
