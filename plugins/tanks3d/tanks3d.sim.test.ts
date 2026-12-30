// tanks3d's simulation, driven in `tanks3d.yard.ts`'s yard: a manager and one child booted by `load` as a game's
// would, with the library's M1A2 facts. Each case drives the tank by a script of presses and reads what tanks3d wrote
// on its row.
import { expect, test } from 'vitest'
import { drive, DT } from './tanks3d.yard.ts'

const at = <T>(samples: T[], t: number) => samples[Math.round(t / DT)]
const shapes = (kinds: Record<string, any>, prefabs: Record<string, any>) => ({
  world: { shapes3d: { kinds }, tanks3d: { mods: { ground: 'shapes3d', behaviors: 'shapes3d' } } },
  prefabs, actors: Object.keys(prefabs).map(is => ({ is })),
})

test('at rest on flat ground the wheels carry the weight and the hull stands still', async () => {
  const { samples } = await drive({ script: [{ t: 0 }], seconds: 12 })
  const at2 = at(samples, 2), last = samples[samples.length - 1]
  const weight = 9.81 * (40100 + 18700 + 3300)
  const carried = last.m.loads.flat().reduce((a: number, x: number) => a + x, 0)
  expect(Math.abs(carried - weight) / weight).toBeLessThan(0.01)
  expect(Math.hypot(...last.pos.map((v, i) => v - at2.pos[i]))).toBeLessThan(0.01)
  expect(Math.abs(last.m.pitch)).toBeLessThan(2)
})

test('pulling away the hull squats onto its back wheels, and stopping it dives onto its front ones', async () => {
  const { samples } = await drive({ script: [{ t: 0 }, { t: 3, throttle: 1 }, { t: 11, throttle: 0 }], seconds: 15 })
  const base = at(samples, 3).m.pitch
  expect(Math.max(...samples.slice(Math.round(3 / DT), Math.round(4 / DT)).map(s => s.m.pitch)) - base).toBeGreaterThan(0.5)
  expect(Math.min(...samples.slice(Math.round(11 / DT), Math.round(13 / DT)).map(s => s.m.pitch)) - base).toBeLessThan(-1)
  const pulling = at(samples, 3.4)
  expect(pulling.m.loads[0][0]).toBeGreaterThan(pulling.m.loads[0][6])
})

test('held forward it reaches 32 km/h in about 7 s and its top speed after; let go it stops', async () => {
  const { samples } = await drive({ script: [{ t: 0, throttle: 1 }, { t: 20, throttle: 0 }], seconds: 26 })
  expect(at(samples, 7).m.speed).toBeGreaterThan(8.9)
  expect(at(samples, 19).m.speed).toBeCloseTo(18.6, 3)
  expect(samples[samples.length - 1].m.speed).toBe(0)
})

test('steered at a standstill the tracks run opposite ways and it turns on the spot', async () => {
  const { samples } = await drive({ script: [{ t: 0, steer: 1 }], seconds: 8 })
  const last = samples[samples.length - 1]
  expect(last.m.band[0]).toBeGreaterThan(1)
  expect(last.m.band[1]).toBeLessThan(-1)
  expect(last.m.yaw).toBeGreaterThan(180)
  // the kit's zero moves a few centimetres as the hull settles about its centre of mass, and no further
  expect(Math.hypot(last.pos[0], last.pos[2])).toBeLessThan(0.05)
})

test('held forward and steered, let go of the steer it drives straight at once', async () => {
  const { samples } = await drive({ script: [{ t: 0, throttle: 1 }, { t: 6, throttle: 1, steer: -1 }, { t: 8, throttle: 1 }], seconds: 10 })
  const turning = at(samples, 7.9).m.yaw - at(samples, 7.8).m.yaw
  expect(Math.abs(turning)).toBeGreaterThan(0.1)
  expect(Math.abs(at(samples, 9.9).m.yaw - at(samples, 8.25).m.yaw)).toBeLessThan(0.05)
})

test('over a ridge it pitches nose up climbing and nose down coming off, and drives on', async () => {
  const run = 1.5 / Math.tan((20 * Math.PI) / 180), half = 6
  const ridge = { shape: { triangles: { triangles: [
    [[20 - run, 0, -half], [20, 1.5, -half], [20, 1.5, half]], [[20 - run, 0, -half], [20, 1.5, half], [20 - run, 0, half]],
    [[20, 1.5, -half], [20 + run, 0, -half], [20 + run, 0, half]], [[20, 1.5, -half], [20 + run, 0, half], [20, 1.5, half]],
  ] } }, look: { thick: 6 } }
  const { samples } = await drive({ ...shapes({ ridge }, { ridge: {} }), script: [{ t: 0, throttle: 0.3 }], seconds: 14 })
  expect(Math.max(...samples.map(s => s.m.pitch))).toBeGreaterThan(10)
  expect(Math.min(...samples.map(s => s.m.pitch))).toBeLessThan(-10)
  expect(Math.max(...samples.map(s => s.pos[1]))).toBeGreaterThan(1)
  expect(samples[samples.length - 1].pos[0]).toBeGreaterThan(28)
})

test('a wall stops it, and a block lower than its climb it drives up onto', async () => {
  const block = (h: number) => shapes({ block: { shape: { box: { size: [2, h, 12] } } } }, { block: { pos: [11, 0, 0], yaw: 0 } })
  const wall = await drive({ ...block(3), script: [{ t: 0, throttle: 0.6 }], seconds: 8 })
  const low = await drive({ ...block(0.5), script: [{ t: 0, throttle: 0.6 }], seconds: 10 })
  expect(Math.max(...wall.samples.map(s => s.pos[0]))).toBeLessThan(10)
  expect(Math.max(...low.samples.map(s => s.pos[1]))).toBeGreaterThan(0.3)
  expect(low.samples[low.samples.length - 1].pos[0]).toBeGreaterThan(20)
})

test('thrown up spinning it lands and comes to rest', async () => {
  const { samples } = await drive({ script: [{ t: 0 }], seconds: 20, every: (_w, me, t) => { if (Math.abs(t - 1) < DT / 2) Object.assign(me.data, { rise: 15, tilt: [5, 7] }) } })
  expect(Math.max(...samples.map(s => s.pos[1]))).toBeGreaterThan(8)
  expect(Math.max(...samples.map(s => Math.abs(s.m.roll)))).toBeGreaterThan(170)
  const late = at(samples, 18), last = samples[samples.length - 1]
  expect(Math.hypot(...last.pos.map((v, i) => v - late.pos[i]))).toBeLessThan(0.001)
  expect(Math.abs(last.m.pitch - late.m.pitch) + Math.abs(last.m.roll - late.m.roll)).toBeLessThan(0.01)
})

test('sliding on its roof it scrapes to a stop and stays on its roof, and its tracks do not drive it', async () => {
  const flip = (_w: unknown, me: { data: Record<string, any> }, t: number) => {
    if (Math.abs(t - 1) < DT / 2) Object.assign(me.data, { roll: Math.PI, pos: [0, 3.5, 0], coast: [10, 0], grounded: false })
  }
  const { samples } = await drive({ script: [{ t: 0 }, { t: 10, throttle: 1 }], seconds: 16, every: flip })
  const stopped = at(samples, 10), last = samples[samples.length - 1]
  expect(stopped.pos[0]).toBeGreaterThan(3)
  expect(stopped.m.speed).toBe(0)
  expect(Math.abs(last.m.roll)).toBeGreaterThan(170)
  expect(last.m.grounded).toBe(false)
  expect(last.m.band[0]).toBeGreaterThan(5)
  expect(Math.abs(last.pos[0] - stopped.pos[0])).toBeLessThan(0.01)
  expect(last.pos[1]).toBeGreaterThan(2)
})

test('the turret and the gun slew to the aim at their rates and stop at the gun limits', async () => {
  const { samples } = await drive({ script: [{ t: 0, aim: [90, 40] }, { t: 4, aim: [0, -30] }], seconds: 8 })
  expect(at(samples, 1).m.turret).toBeGreaterThan(38)
  expect(at(samples, 1).m.turret).toBeLessThan(42)
  expect(at(samples, 3.9).m.turret).toBeCloseTo(90, 3)
  expect(at(samples, 3.9).m.gun).toBeCloseTo(20, 3)
  expect(samples[samples.length - 1].m.turret).toBeCloseTo(0, 3)
  expect(samples[samples.length - 1].m.gun).toBeCloseTo(-9, 3)
})

test('the muzzle stands at the end of the bore, turned with the turret and raised with the gun, wherever the hull is turned', async () => {
  const MUZZLE = [0, 5.14, 1.914]
  const { TANKS } = await import('./tanks3d.yard.ts')
  const { muzzle, rotate } = await import('./tanks3d.sim.ts')
  const vehicles = { m1a2: { ...TANKS.vehicles.m1a2, gun: { at: 'cannon', muzzle: MUZZLE } } }
  const { me, w } = await drive({ world: { tanks3d: { vehicles } }, yaw: 1, script: [{ t: 0, aim: [30, 10] }], seconds: 3 })
  expect(me.data.turret).toBeCloseTo(30, 6)
  expect(me.data.gun).toBeCloseTo(10, 6)
  const { from, dir } = muzzle(me, w)
  const r = Math.PI / 180, c = Math.cos(10 * r)
  // the bore's way in the hull's frame (x forward, y up, z right): forward, up by the gun, to the left by the turret
  const want = rotate(me.data.rot, [Math.cos(30 * r) * c, Math.sin(10 * r), -Math.sin(30 * r) * c])
  for (let i = 0; i < 3; i++) expect(dir[i]).toBeCloseTo(want[i], 9)
  // the muzzle is the bore's length out from the trunnion along it
  const tr = [0, 1, 1.914] // the M1A2's trunnion, kit frame
  const trunnion = (() => {
    const ring = [0, -0.8, 1.556], t = 30 * r
    const p = [tr[0] - ring[0], tr[1] - ring[1], tr[2] - ring[2]]
    const k = [p[0] * Math.cos(t) - p[1] * Math.sin(t) + ring[0], p[0] * Math.sin(t) + p[1] * Math.cos(t) + ring[1], p[2] + ring[2]]
    const at = rotate(me.data.rot, [k[1], k[2], k[0]])
    return at.map((v, i) => v + me.data.pos[i])
  })()
  const out = from.map((v, i) => v - trunnion[i])
  expect(Math.hypot(...out)).toBeCloseTo(MUZZLE[1] - tr[1], 9)
  for (let i = 0; i < 3; i++) expect(out[i] / Math.hypot(...out)).toBeCloseTo(dir[i], 9)
})
