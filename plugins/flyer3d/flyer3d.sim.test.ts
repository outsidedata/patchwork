// flyer3d's flying body. Each test writes its own scene: `world.flyer3d`, whose `kinds` holds one kind
// `bird` (the numbers `K` says, with a test's own changes over it), and one row of that kind, whose
// `tick` sets its intents and then flies. The air is written in the test as a height function: flat
// ground at 0, a slope rising along x, and the kind's numbers read back off the row after each step.
// `airOf` is read on scenes a manager loads in `plugins/terrain3d/terrain3d.flyer3d.test.ts`; here, a
// scene that names no `height` throws.
import { expect, test } from 'vitest'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { airOf, check, fly, seek, type Air, type Numbers } from './flyer3d.sim.ts'

const DT = 1 / 60
const K: Numbers = {
  radius: 0.3, accel: 3, turnRate: 6, turnMax: 4, climb: 3, dive: 6, clearance: 2, ceiling: 40,
  bank: 0.15, bankMax: 0.9, pitch: 0.1, pitchMax: 0.6, lean: 8, perch: 0.3, seekSpeed: 8,
}
// A flying row's prefab.
const BIRD = { pos: [0, 0, 0], yaw: 0, vel: [0, 0, 0], grounded: false, speed: 0, pitch: 0, roll: 0, want: [0, 0, 0], face: null }
const wrap = (a: number) => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI))

type Height = (x: number, z: number) => number
type Run = {
  at?: number[]; vel?: number[]; yaw?: number; grounded?: boolean; want?: number[]; face?: number | null
  over?: Partial<Numbers>; steps?: number; kind?: string
  drive?: (me: Row, w: W, air: Air, i: number) => void
  each?: (me: Row, i: number) => boolean | void
}

const scene = (k: Numbers, o: Run): Scene => ({
  world: { flyer3d: { kinds: { bird: k } } },
  prefabs: { [o.kind ?? 'bird']: BIRD },
  actors: [{
    is: o.kind ?? 'bird', pos: o.at ?? [0, 10, 0], vel: o.vel ?? [0, 0, 0], yaw: o.yaw ?? 0, grounded: o.grounded ?? false,
    want: o.want ?? [0, 0, 0], face: o.face ?? null,
  }],
})

// Boots a scene on `height` and steps it. `each` sees the body after every step, and ends the run by
// returning true.
function run(height: Height, o: Run = {}) {
  const air: Air = { height }
  const k = { ...K, ...o.over }
  let i = 0
  const truth = boot(scene(k, o), {
    [o.kind ?? 'bird']: { tick(me: Row, dt: number, w: W) { o.drive?.(me, w, air, i); fly(me, w, dt, air) } },
  })
  const me = truth.rows.find(r => r.kind === (o.kind ?? 'bird'))!
  for (; i < (o.steps ?? 120); i++) {
    truth.step(DT)
    if (o.each?.(me, i) === true) break
  }
  return { me, truth, k, steps: i }
}

const flat: Height = () => 0

test('vel eases toward want across by 1 − exp(−accel·dt) a step', () => {
  const e = 1 - Math.exp(-K.accel * DT)
  const seen: number[][] = []
  run(flat, { want: [5, 0, -2], steps: 30, each: me => { seen.push(me.data.vel) } })
  seen.forEach((v, n) => {
    const part = 1 - (1 - e) ** (n + 1)
    expect(v[0]).toBeCloseTo(5 * part, 10)
    expect(v[2]).toBeCloseTo(-2 * part, 10)
    expect(v[1]).toBe(0)
  })
  // It moved by its velocity: x is the sum of each step's vel·dt.
  const { me } = run(flat, { want: [5, 0, -2], steps: 30 })
  expect(me.data.pos[0]).toBeCloseTo(seen.reduce((s, v) => s + v[0] * DT, 0), 10)
  expect(me.data.speed).toBeCloseTo(Math.hypot(seen[29][0], seen[29][2]), 12)
})

test('it rises no faster than climb and falls no faster than dive', () => {
  let top = 0
  const up = run(flat, { want: [0, 100, 0], steps: 240, each: me => { top = Math.max(top, me.data.vel[1]) } })
  // It eases toward climb: 3·e^(−accel·4 s) short of it after 4 s, and never past it.
  expect(top).toBeLessThanOrEqual(K.climb)
  expect(up.me.data.vel[1]).toBeCloseTo(K.climb - K.climb * Math.exp(-K.accel * 4), 9)
  let least = 0
  // Asked down hard from high, perching, it falls at dive and not faster.
  const down = run(flat, { at: [0, 39, 0], want: [0, -100, 0], steps: 600, each: me => { least = Math.min(least, me.data.vel[1]); return me.data.grounded } })
  expect(least).toBeCloseTo(-K.dive, 3)
  expect(least).toBeGreaterThanOrEqual(-K.dive - 1e-9)
  expect(down.me.data.grounded).toBe(true)
})

test('under the clearance it is lifted at climb, never snapped, and holds clearance over rising ground', () => {
  // On flat ground, from 0.5 m up: each step it rises climb·dt until it is clearance up.
  const ys: number[] = []
  run(flat, { at: [0, 0.5, 0], want: [4, 0, 0], steps: 60, each: me => { ys.push(me.data.pos[1]) } })
  expect(ys[0]).toBeCloseTo(0.5 + K.climb * DT, 12)
  expect(ys[1]).toBeCloseTo(0.5 + 2 * K.climb * DT, 12)
  for (let n = 1; n < ys.length; n++) expect(ys[n] - ys[n - 1]).toBeLessThanOrEqual(K.climb * DT + 1e-12)
  expect(ys[ys.length - 1]).toBeCloseTo(K.clearance, 12)
  // A slope rising 0.25 m a metre, flown up at 8 m/s: the ground rises 2 m/s, under climb.
  const slope: Height = x => 0.25 * x
  let under = Infinity
  const { me } = run(slope, { at: [0, K.clearance, 0], vel: [8, 0, 0], want: [8, 0, 0], steps: 300, each: m => { under = Math.min(under, m.data.pos[1] - slope(m.data.pos[0], 0)) } })
  expect(under).toBeGreaterThanOrEqual(K.clearance - 1e-9)
  expect(me.data.pos[1] - slope(me.data.pos[0], 0)).toBeCloseTo(K.clearance, 9)
  expect(me.data.vel[1]).toBeCloseTo(2, 9)
  expect(me.data.grounded).toBe(false)
  // Off a cliff 20 m high it holds the height it flies at; asked down over the foot, it comes down at
  // no more than dive and rests on the clearance there.
  const cliff: Height = x => (x < 10 ? 20 : 0)
  const off = run(cliff, { at: [0, 20 + K.clearance, 0], vel: [8, 0, 0], want: [8, 0, 0], steps: 300 })
  expect(off.me.data.pos[1]).toBe(20 + K.clearance)
  const fall: number[] = []
  const down = run(cliff, {
    at: [0, 20 + K.clearance, 0], vel: [8, 0, 0], steps: 600, each: m => { fall.push(m.data.pos[1]) },
    drive: (m, _w, _a, i) => { m.data.want = i < 120 ? [8, 0, 0] : [8, -20, 0] },
  })
  for (let n = 1; n < fall.length; n++) expect(fall[n - 1] - fall[n]).toBeLessThanOrEqual(K.dive * DT + 1e-12)
  expect(Math.min(...fall)).toBeCloseTo(K.clearance, 12)
  expect(down.me.data.pos[1]).toBeCloseTo(K.clearance, 12)
  expect(down.me.data.grounded).toBe(false)
})

test('over the ceiling it is lowered at dive to the ceiling and held under it', () => {
  const ys: number[] = []
  const { me } = run(flat, { at: [0, 60, 0], want: [0, 3, 0], steps: 400, each: m => { ys.push(m.data.pos[1]) } })
  expect(ys[0]).toBeCloseTo(60 - K.dive * DT, 12)
  expect(ys[1]).toBeCloseTo(60 - 2 * K.dive * DT, 12)
  expect(Math.max(...ys.slice(-100))).toBeCloseTo(K.ceiling, 12)
  expect(me.data.pos[1]).toBeCloseTo(K.ceiling, 12)
})

test('yaw eases toward face by turnRate, at most turnMax a second, the short way round', () => {
  // A slow turner: every step is turnMax·dt until it is near.
  const yaws: number[] = []
  run(flat, { face: Math.PI / 2, over: { turnMax: 1 }, steps: 60, each: m => { yaws.push(m.data.yaw) } })
  yaws.slice(0, 20).forEach((y, n) => expect(y).toBeCloseTo((n + 1) * DT, 12))
  // A free one eases: the gap left shrinks by exp(−turnRate·dt) a step.
  const free: number[] = []
  run(flat, { face: Math.PI / 2, over: { turnMax: 1000 }, steps: 30, each: m => { free.push(m.data.yaw) } })
  free.forEach((y, n) => expect(y).toBeCloseTo((Math.PI / 2) * (1 - Math.exp(-K.turnRate * DT * (n + 1))), 10))
  // The short way: from 3 rad to −3 rad goes up through π, not down through 0.
  const { me } = run(flat, { yaw: 3, face: -3, steps: 1 })
  expect(me.data.yaw).toBeCloseTo(3 + (2 * Math.PI - 6) * (1 - Math.exp(-K.turnRate * DT)), 12)
  // With no face it turns toward where want goes across: (sin θ, cos θ).
  const way = run(flat, { want: [-3, 0, 3], steps: 240 })
  expect(way.me.data.yaw).toBeCloseTo(-Math.PI / 4, 6)
})

test('it banks into a turn by bank times the turn rate, held by bankMax, and pitches with its climb', () => {
  // Turning at turnMax for good (a face always ahead of it): roll settles at bank·turnMax.
  const { me } = run(flat, { want: [0, 0, 5], steps: 240, drive: m => { m.data.face = wrap(m.data.yaw + 2) } })
  expect(me.data.roll).toBeCloseTo(K.bank * K.turnMax, 6)
  const left = run(flat, { want: [0, 0, 5], steps: 240, drive: m => { m.data.face = wrap(m.data.yaw - 2) } })
  expect(left.me.data.roll).toBeCloseTo(-K.bank * K.turnMax, 6)
  // A bigger bank is held by bankMax.
  const held = run(flat, { want: [0, 0, 5], over: { bank: 1 }, steps: 240, drive: m => { m.data.face = wrap(m.data.yaw + 2) } })
  expect(held.me.data.roll).toBeCloseTo(K.bankMax, 6)
  // Climbing at climb: pitch settles at pitch·climb; diving hard, held by pitchMax.
  const up = run(flat, { want: [5, 10, 0], steps: 240 })
  expect(up.me.data.vel[1]).toBeCloseTo(K.climb, 4)
  expect(up.me.data.pitch).toBeCloseTo(K.pitch * K.climb, 4)
  const down = run(flat, { at: [0, 39, 0], want: [5, -10, 0], over: { pitch: 0.2 }, steps: 120 })
  expect(down.me.data.vel[1]).toBeCloseTo(-K.dive * (1 - Math.exp(-K.accel * DT * 120)), 9)
  expect(down.me.data.pitch).toBeCloseTo(-K.pitchMax, 6)
  // Level and straight, it lays itself flat again.
  const flatOut = run(flat, { want: [5, 0, 0], steps: 480, drive: (m, _w, _a, i) => { m.data.want = i < 120 ? [5, 10, 0] : [5, 0, 0] } })
  expect(Math.abs(flatOut.me.data.pitch)).toBeLessThan(1e-3)
  expect(Math.abs(flatOut.me.data.roll)).toBeLessThan(1e-9)
})

test('a perched body stays on the ground until asked up or across, then takes off', () => {
  const slope: Height = x => 0.1 * x + 1
  const { me } = run(slope, {
    at: [5, 1.5, 0], grounded: true, steps: 120,
    drive: (m, _w, _a, i) => { m.data.want = i < 60 ? [0, -1, 0] : [0, 2, 0] },
    each: (m, i) => {
      if (i < 60) {
        expect(m.data.grounded).toBe(true)
        expect(m.data.pos).toEqual([5, 1.5, 0])
        expect(m.data.vel).toEqual([0, 0, 0])
      }
      if (i === 60) expect(m.data.grounded).toBe(false)
    },
  })
  expect(me.data.grounded).toBe(false)
  expect(me.data.pos[1]).toBeGreaterThan(1.5 + 1)
  // Asked across from the ground, it leaves it and is lifted to clearance at climb.
  const across = run(flat, { at: [0, 0, 0], grounded: true, want: [4, 0, 0], steps: 120 })
  expect(across.me.data.grounded).toBe(false)
  expect(across.me.data.pos[1]).toBeCloseTo(K.clearance, 12)
})

test('asked down and not across, it comes down through the clearance and settles on the ground', () => {
  let settled = -1
  const { me } = run(flat, {
    at: [0, 5, 0], vel: [0, 0, 0], want: [0, -2, 0], steps: 300,
    each: (m, i) => { if (settled < 0 && m.data.grounded) settled = i },
  })
  expect(settled).toBeGreaterThan(0)
  expect(me.data.grounded).toBe(true)
  expect(me.data.pos).toEqual([0, 0, 0])
  expect(me.data.vel).toEqual([0, 0, 0])
  expect(me.data.speed).toBe(0)
  expect(Math.abs(me.data.pitch)).toBeLessThan(1e-6)
  // Asked across, low, it never settles: the clearance holds it.
  const low = run(flat, { at: [0, 0.2, 0], want: [1, 0, 0], steps: 300 })
  expect(low.me.data.grounded).toBe(false)
  expect(low.me.data.pos[1]).toBeCloseTo(K.clearance, 12)
  // Hovering, asked nothing, above perch: it hovers.
  const hover = run(flat, { at: [0, 5, 0], steps: 120 })
  expect(hover.me.data.grounded).toBe(false)
  expect(hover.me.data.pos).toEqual([0, 5, 0])
})

test('seek flies straight at a goal in the air, closing on it every step, and stops within arrive', () => {
  const goal = [30, 20, -40]
  const gaps: number[] = []
  let there = -1
  const { me } = run(flat, {
    steps: 900,
    drive: (m, w, air) => { if (seek(m, w, goal, 0.25, air) && there < 0) there = gaps.length },
    each: m => { gaps.push(Math.hypot(...goal.map((g, i) => g - m.data.pos[i]))) },
  })
  expect(there).toBeGreaterThan(0)
  expect(gaps[there - 1]).toBeLessThanOrEqual(0.25)
  // It never moves away from the goal on the way: no circling.
  for (let n = 1; n < there; n++) expect(gaps[n]).toBeLessThanOrEqual(gaps[n - 1] + 1e-12)
  expect(me.data.want).toEqual([0, 0, 0])
  expect(me.data.face).toBe(null)
  expect(Math.hypot(...goal.map((g, i) => g - me.data.pos[i]))).toBeLessThanOrEqual(0.25)
  // Its top speed on the way is seekSpeed.
  let fastest = 0
  run(flat, { steps: 400, drive: (m, w, air) => { seek(m, w, goal, 0.25, air) }, each: m => { fastest = Math.max(fastest, Math.hypot(...m.data.vel)) } })
  expect(fastest).toBeLessThanOrEqual(K.seekSpeed + 1e-9)
  expect(fastest).toBeGreaterThan(K.seekSpeed * 0.95)
})

test('seek to a goal under the clearance is a perch: it flies there, comes down and settles on it', () => {
  const ground: Height = (x, z) => 0.05 * x + 0.02 * z
  const goal = [20, -5, 10]
  let arrived = false
  const { me } = run(ground, {
    at: [0, 6, 0], steps: 1200,
    drive: (m, w, air) => { arrived = seek(m, w, goal, 0.3, air) },
    each: () => arrived,
  })
  expect(arrived).toBe(true)
  expect(me.data.grounded).toBe(true)
  expect(Math.hypot(me.data.pos[0] - goal[0], me.data.pos[2] - goal[2])).toBeLessThanOrEqual(0.3)
  expect(me.data.pos[1]).toBe(ground(me.data.pos[0], me.data.pos[2]))
  expect(me.data.want).toEqual([0, 0, 0])
})

test('seek to a goal over the ceiling flies to the ceiling under it', () => {
  let arrived = false
  const { me } = run(flat, { steps: 1200, drive: (m, w, air) => { arrived = seek(m, w, [10, 500, 0], 0.2, air) }, each: () => arrived })
  expect(arrived).toBe(true)
  expect(Math.hypot(me.data.pos[0] - 10, me.data.pos[1] - K.ceiling, me.data.pos[2])).toBeLessThanOrEqual(0.2)
})

test('a row flies as the kind its `as` names', () => {
  const air: Air = { height: flat }
  const truth = boot({
    world: { flyer3d: { kinds: { bird: K } } },
    prefabs: { player: { ...BIRD, as: 'bird' } },
    actors: [{ is: 'player', pos: [0, 10, 0], want: [0, 100, 0] }],
  }, { player: { tick(me: Row, dt: number, w: W) { fly(me, w, dt, air) } } })
  for (let i = 0; i < 120; i++) truth.step(DT)
  const bird = run(flat, { want: [0, 100, 0], steps: 120 })
  expect(truth.rows.find(r => r.kind === 'player')!.data.pos).toEqual(bird.me.data.pos)
  expect(truth.rows.find(r => r.kind === 'player')!.data.vel).toEqual(bird.me.data.vel)
})

test('a number out of range throws naming the kind and the field', () => {
  expect(() => check({ bird: { ...K, climb: 0 } })).toThrow('flyer3d kind bird: climb 0 is not a number above 0')
  expect(() => check({ bird: { ...K, clearance: -1 } })).toThrow('flyer3d kind bird: clearance -1 is not a number at or above 0')
  expect(() => check({ bird: { ...K, bankMax: NaN } })).toThrow('flyer3d kind bird: bankMax NaN is not a number at or above 0')
  expect(() => check({ bird: { ...K, ceiling: 2 } })).toThrow('flyer3d kind bird: ceiling 2 is not above clearance 2')
  expect(() => run(flat, { over: { perch: 0 }, steps: 1 })).toThrow('flyer3d kind bird: perch 0 is not a number above 0')
})

test('a kind the table lacks throws naming it', () => {
  expect(() => run(flat, { kind: 'bat', steps: 1 })).toThrow('flyer3d kinds has no kind bat')
})

test('a scene that names no height throws when asked for its air', () => {
  let seen: W | undefined
  const truth = boot({ world: { flyer3d: { kinds: { bird: K } } }, prefabs: { probe: {} }, actors: [{ is: 'probe' }] }, { probe: { tick(_me: Row, _dt: number, w: W) { seen = w } } })
  truth.step(DT)
  expect(() => airOf(seen!)).toThrow('flyer3d is asked for the air its mods make, and the scene names no world.flyer3d.mods.height')
})

test('two runs of the same intents land on the same numbers', () => {
  const hills: Height = (x, z) => 3 * Math.sin(x / 7) * Math.cos(z / 5)
  const once = () => {
    const out: unknown[] = []
    run(hills, { at: [0, 4, 0], steps: 600, drive: (m, w, air, i) => { if (i < 400) seek(m, w, [40, 1, -25], 0.3, air); else m.data.want = [3, 0, 2] }, each: m => { out.push(structuredClone(m.data)) } })
    return out
  }
  const a = once(), b = once()
  expect(a).toEqual(b)
  expect(a.length).toBe(600)
})
