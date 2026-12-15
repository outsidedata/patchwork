// flight3d's helicopter, flown on its own over flat ground: the flight game's Huey (`world.flight3d.helicopters.huey`
// of `games/flight/sky.scene.json`), each check one line of the helicopter's spec.
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { densityAt, fromHeading, step, unrotate, type Flight } from './flight3d.sim.ts'
import { attitude, heliOf, hoverPower, readyHeli, rotors, type Heli, type Rotors } from './flight3d.heli.ts'

const f: Flight = JSON.parse(readFileSync(new URL('../../games/flight/sky.scene.json', import.meta.url), 'utf8')).world.flight3d
const h = heliOf(f, 'huey')
const DT = 1 / 60
const flat = () => 0
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** A Huey at `pos` heading north, flying `speed` m/s forward, its engine running, its lever at `collective`. */
function huey(pos: number[], speed = 0, collective = 0): Heli {
  const p = {
    type: 'huey', pos, rot: fromHeading(0), vel: [0, 0, -speed], spin: [0, 0, 0], pitch: 0, roll: 0, yaw: 0, throttling: 0, press: [], crashed: false,
    aileron: 0, elevator: 0, rudder: 0, throttle: 0, airbrake: 0, brake: 0, gear: 1, gearDown: true,
  } as unknown as Heli
  readyHeli(p, f, collective)
  return p
}
/** On its skids on the flat ground at rest. */
const parked = () => {
  const p = huey([0, 1.6, 0])
  for (let i = 0; i < 120; i++) step(p, f, DT, flat)
  return p
}
const run = (p: Heli, seconds: number, hands: (p: Heli) => void = () => {}, ground: ((x: number, z: number) => number) | undefined = flat) => {
  let last: Rotors | undefined
  for (let i = 0; i < Math.round(seconds / DT); i++) { hands(p); last = step(p, f, DT, ground) as Rotors }
  return last!
}
const along = (p: Heli) => { const b = unrotate(p.rot, p.vel); return { fwd: -b[2], side: b[0] } }

/** A pilot's hands through the aid: the stick to hold `speed` forward and nothing sideways, the lever toward the
 *  collective that holds `height`, the pedals centred. */
const holding = (speed: number, height: number) => {
  let lever = 0.4
  return (p: Heli) => {
    const { fwd, side } = along(p)
    const climb = clamp(0.3 * (height - p.pos[1]), -3, 3)
    lever = clamp(lever + 0.15 * (climb - p.vel[1]) * DT, 0, 1)
    p.throttling = clamp(4 * (lever + 0.05 * (climb - p.vel[1]) - p.collective), -1, 1)
    p.pitch = clamp(0.08 * (fwd - speed), -1, 1)
    p.roll = clamp(-0.08 * side, -1, 1)
    p.yaw = 0
  }
}
/** The engine's power, averaged over the last `seconds` of a minute flying level at `speed`. */
function levelPower(speed: number, height = 500, seconds = 10) {
  const p = huey([0, height, 0], speed, 0.35)
  run(p, 60 - seconds, holding(speed, height), undefined)
  let sum = 0
  const n = Math.round(seconds / DT)
  const hands = holding(speed, height)
  for (let i = 0; i < n; i++) { hands(p); sum += (step(p, f, DT) as Rotors).power }
  return { power: sum / n, p }
}

describe('hover (User Story 1)', () => {
  test('raising the collective lifts it off its skids', () => {
    const p = parked()
    expect(p.press.every(c => c > 0)).toBe(true)
    run(p, 6, q => { q.throttling = 1 })
    expect(p.press.every(c => c === 0)).toBe(true)
    expect(p.pos[1]).toBeGreaterThan(5)
    expect(p.crashed).toBe(false)
  })

  test('more collective climbs it and less sinks it', () => {
    const climb = huey([0, 300, 0], 0, 0.6), sink = huey([0, 300, 0], 0, 0.2)
    run(climb, 5, undefined, undefined)
    run(sink, 5, undefined, undefined)
    expect(climb.vel[1]).toBeGreaterThan(1)
    expect(sink.vel[1]).toBeLessThan(-1)
  })

  test('with the pedals held, more collective swings the nose right: the main rotor\'s torque', () => {
    const p = huey([0, 300, 0], 0, 0.4)
    p.aid = false
    const before = attitude(p.rot).heading
    run(p, 1.5, q => { q.throttling = 1 }, undefined)
    expect(attitude(p.rot).heading - before).toBeGreaterThan(0.02)
  })

  test('the cyclic tips it the way it is pushed, and it goes that way', () => {
    for (const [stick, way] of [['pitch', -1], ['roll', 1]] as const) {
      const p = huey([0, 300, 0], 0, 0.4)
      run(p, 4, q => { q[stick] = way === -1 ? -0.5 : 0.5 }, undefined)
      const { fwd, side } = along(p)
      if (stick === 'pitch') { expect(attitude(p.rot).pitch).toBeLessThan(-0.1); expect(fwd).toBeGreaterThan(2) }
      else { expect(attitude(p.rot).bank).toBeGreaterThan(0.1); expect(side).toBeGreaterThan(1) }
    }
  })

  test('in ground effect it hovers on at least a tenth less power than out of it', () => {
    const rho = densityAt(f.air, 0)
    const free = hoverPower(h, f, rho), near = hoverPower(h, f, rho, h.rotor.hub[1] + 1.6 + 0.5)
    expect(near).toBeLessThan(0.9 * free)
  })

  test('out of ground effect at the field it hovers with power to spare', () => {
    const rho = densityAt(f.air, 120)
    expect(hoverPower(h, f, rho)).toBeLessThan(0.85 * h.engine.power * (rho / f.air.density))
  })
})

describe('forward flight and landing (User Story 2)', () => {
  test('at 30 m/s level it needs at least a quarter less power than in the hover', () => {
    const hover = levelPower(0).power, cruise = levelPower(30).power
    expect(cruise).toBeLessThan(0.75 * hover)
  })

  test('at full power, held level, it settles within a tenth of 60 m/s', () => {
    const height = 500
    const p = huey([0, height, 0], 40, 0.4)
    const most = h.engine.power * (densityAt(f.air, height) / f.air.density)
    let power = 0
    const speeds: number[] = []
    run(p, 120, q => {
      // the lever to just short of all the engine's power, the cyclic holding the height
      q.throttling = clamp((4 * (0.98 * most - power)) / most, -1, 1)
      const climb = clamp(0.2 * (height - q.pos[1]), -2, 2)
      q.pitch = clamp(0.5 * (climb - q.vel[1]), -1, 1)
      q.roll = clamp(-0.08 * along(q).side, -1, 1)
      power = rotors(q, f, h).power
      speeds.push(along(q).fwd)
    }, undefined)
    const top = speeds.slice(-600).reduce((x, y) => x + y, 0) / 600
    expect(Math.abs(p.pos[1] - height)).toBeLessThan(25) // these hands hold height in proportion, so a little off it
    expect(top).toBeGreaterThan(54)
    expect(top).toBeLessThan(66)
  })

  test('flying forward its disc flaps back with the cyclic held', () => {
    const slow = huey([0, 300, 0], 5, 0.35), fast = huey([0, 300, 0], 40, 0.35)
    slow.aid = fast.aid = false
    const a = rotors(slow, f, h), b = rotors(fast, f, h)
    expect(b.flap.fore).toBeGreaterThan(a.flap.fore + 0.01)
  })

  test('a gentle landing ends on the skids; one past the sink limit crashes', () => {
    for (const [sink, crash] of [[1, false], [h.gear.sink + 0.5, true]] as const) {
      const p = huey([0, 1.6 + 0.02, 0], 0, 0.3)
      p.vel = [0, -sink, 0]
      run(p, 2)
      expect(p.crashed).toBe(crash)
    }
  })

  test('parked for a minute on level ground it does not creep', () => {
    const p = parked(), was = [...p.pos]
    run(p, 60)
    expect(Math.hypot(p.pos[0] - was[0], p.pos[2] - was[2])).toBeLessThan(0.01)
  })

  test('on a 5° slope it stands still on its skids', () => {
    const slope = (x: number) => -Math.tan((5 * Math.PI) / 180) * x // falling away to the east
    const p = huey([0, 1.7, 0])
    run(p, 2, undefined, slope)
    const was = [...p.pos]
    run(p, 30, undefined, slope)
    expect(p.crashed).toBe(false)
    expect(Math.hypot(p.pos[0] - was[0], p.pos[2] - was[2])).toBeLessThan(0.01)
  })

  test('banked at speed it turns with the pedals centred, its nose into the wind', () => {
    const p = huey([0, 500, 0], 40, 0.35)
    const hands = holding(40, 500)
    run(p, 10, q => { hands(q); q.roll = 0.5 }, undefined)
    // a clean turn: the rate g·tan(bank)/V, and little sideslip
    const turn = -p.spin[1], bank = attitude(p.rot).bank
    const clean = (f.gravity * Math.tan(bank)) / Math.hypot(...p.vel)
    expect(bank).toBeGreaterThan(0.2)
    expect(Math.abs(turn - clean)).toBeLessThan(0.3 * clean)
    expect(Math.abs(along(p).side)).toBeLessThan(3)
  })

  test('a main rotor blade meeting the ground crashes it', () => {
    const p = huey([0, 1.6, 0])
    p.rot = [0, 0, Math.sin(-0.35), Math.cos(-0.35)] // rolled 40° right
    run(p, 0.5)
    expect(p.crashed).toBe(true)
  })
})

describe('the engine out and the vortex ring (User Story 3)', () => {
  test('engine cut at 300 m and 40 m/s, collective down: the rotor holds its speed and it glides down at 7 to 12 m/s', () => {
    const p = huey([0, 300, 0], 40, 0.3)
    p.engine = false
    let speeds: number[] = [], sinks: number[] = []
    run(p, 25, q => {
      const { fwd, side } = along(q)
      q.throttling = -1
      q.pitch = clamp(0.08 * (fwd - 35), -1, 1)
      q.roll = clamp(-0.08 * side, -1, 1)
      if (q.pos[1] < 250) { speeds.push(q.rotor / h.rotor.speed); sinks.push(-q.vel[1]) }
    }, undefined)
    expect(Math.min(...speeds)).toBeGreaterThan(0.9)
    expect(Math.max(...speeds)).toBeLessThanOrEqual(h.rotor.most)
    const sink = sinks.slice(-120).reduce((a, b) => a + b, 0) / 120
    expect(sink).toBeGreaterThan(7)
    expect(sink).toBeLessThan(12)
  })

  test('engine cut, it autorotates down, and a flare and the collective set it on its skids', () => {
    const p = huey([0, 200, 0], 35, 0.3)
    p.engine = false
    let landed = false
    run(p, 60, q => {
      // down: the lever down and the stick and the pedals let go while it slides to a stop
      if (landed || q.press.some(c => c > 0)) { landed = true; q.throttling = -1; q.pitch = q.roll = q.yaw = 0; return }
      const { fwd, side } = along(q)
      const over = q.pos[1] - 1.6, Nr = q.rotor / h.rotor.speed
      // the speed and the sink asked for fall with the height, from the glide's to a walk at the skids
      const wantFwd = Math.min(33, 1.5 * over + 2), wantVy = -Math.min(12, 0.5 * over + 0.5)
      q.pitch = over > 6 ? clamp(0.1 * (fwd - wantFwd), -1, 0.7) : 0 // the flare, then the nose level
      q.roll = over > 3 ? clamp(-0.08 * side, -1, 1) : 0
      const lever = clamp(2 * (wantVy - q.vel[1]), -1, 1)
      // the lever kept the rotor in its band until the last 3 m, where its speed is spent cushioning
      q.throttling = over < 3 ? lever : Nr > 1.03 ? Math.max(lever, 0.5) : Nr < 0.9 ? Math.min(lever, -0.3) : lever
    })
    expect(landed).toBe(true)
    expect(p.crashed).toBe(false)
    expect(Math.hypot(...p.vel)).toBeLessThan(0.1)
  })

  test('engine cut with the collective held up: the rotor runs down and it falls', () => {
    const p = huey([0, 300, 0], 0, 0.45)
    p.engine = false
    run(p, 8, undefined, undefined)
    expect(p.rotor / h.rotor.speed).toBeLessThan(0.8)
    expect(p.vel[1]).toBeLessThan(-10)
  })

  test('sinking straight down at its own downwash\'s speed, more collective does not stop the sink', () => {
    const p = huey([0, 400, 0], 0, 0.3)
    const vh = Math.sqrt((h.mass * f.gravity) / (2 * densityAt(f.air, 400) * Math.PI * h.rotor.radius ** 2))
    p.vel = [0, -0.8 * vh, 0]
    const r = rotors(p, f, h)
    expect(r.ring).toBeLessThan(0.8)
    run(p, 3, q => { q.throttling = q.collective < 0.5 ? 1 : 0 }, undefined)
    expect(p.vel[1]).toBeLessThan(-0.5 * vh)
  })
})

describe('the aid (FR-015)', () => {
  test('kicked into a pitch, with the aid it is back level in 5 s; without it, not', () => {
    for (const aid of [true, false]) {
      const p = huey([0, 300, 0], 0, 0.38)
      p.aid = aid
      p.spin = [0.3, 0, 0.2]
      // the lever holding its height, the stick and the pedals let go
      const lever = holding(0, 300)
      run(p, 5, q => { lever(q); q.pitch = q.roll = q.yaw = 0 }, undefined)
      const a = attitude(p.rot)
      const off = Math.max(Math.abs(a.pitch), Math.abs(a.bank))
      if (aid) expect(off).toBeLessThan(2 * Math.PI / 180)
      else expect(off).toBeGreaterThan(2 * Math.PI / 180)
    }
  })
})

test('the same inputs fly the same Huey for a minute', () => {
  const fly = () => {
    const p = parked()
    const hands = holding(20, 120)
    run(p, 60, hands)
    return JSON.stringify(p)
  }
  expect(fly()).toBe(fly())
})
