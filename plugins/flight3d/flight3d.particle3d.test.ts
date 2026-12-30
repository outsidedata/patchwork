// flight3d's mod for particle3d: the sources it hands for planes on rows written here, and its effects file read by
// particle3d's own check, the vapour's `pull` worked out by its drivers.
import { expect, test } from 'vitest'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Row } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import { plan } from '#plugins/particle3d/drivers.ts'
import { check, type Effects, type Source } from '#plugins/particle3d/particle3d.plugin.ts'
import file from './flight3d.effects.json' with { type: 'json' }
import engines from './flight3d.engines.json' with { type: 'json' }
import { sources } from './flight3d.particle3d.ts'
import type { Flight, Model, Sheet } from './flight3d.sim.ts'

const sheet: Sheet = {
  structureMass: 880, maxThrust: 2700, propSpeed: 39.6, throttleRate: 0.5, wingArea: 16.2, span: 11, incidence: 0.063,
  clAlpha: 5.2, clPostStall: 1, alphaStall: 0.32, stallBlend: 0.05, cd0: 0.0365, oswald: 0.8, cdFlatPlate: 1.2, brakeCd: 0.06,
  cyBeta: -0.6, clDeltaA: 0.15, clP: -0.45, cm0: 0.0067, cmAlpha: -1, cmQ: -12, cmDeltaE: 1, cnBeta: 0.08, cnR: -0.2, cnDeltaR: 0.06,
  maxAileron: 0.3, maxElevator: 0.35, maxRudder: 0.35, aileronRate: 2, elevatorRate: 2, rudderRate: 2,
  rGyrRoll: 1.5, rGyrPitch: 1.4, rGyrYaw: 1.8, engineTorque: 474, engineInertia: 3, engineSpin: 283,
}
const twin: Model = {
  airframe: sheet, gear: { retract: 0 }, look: { model: 'twin', spin: 0, airbrake: 0, gear: 0 },
  engines: [{ name: 'left', side: -1, rear: [[-1, 0, 3]] }, { name: 'right', side: 1, rear: [[1, 0, 3]] }],
  tips: [[-5, 0, 1], [5, 0, 1]],
}
const flight = (over: Partial<Flight> = {}): Flight => ({
  gravity: 9.81, air: { density: 1.225, scaleHeight: 8500, calm: 0.5 }, materials: { engineDensity: 40, wingDensity: 10, structureDrag: 0.00005 },
  overspeed: 1.05, sweep: 1, parts: {}, planes: { twin }, sources: ['plane'], ...over,
})
// A plane at 100 m/s along its nose, −z, its nose `up` radians off the way it goes: the pull.
const plane = (up: number, over: Record<string, unknown> = {}): Row => ({
  id: 7, kind: 'plane',
  data: { type: 'twin', pos: [100, 50, 0], rot: [Math.sin(up / 2), 0, 0, Math.cos(up / 2)], vel: [0, 0, -100], spin: [0, 0, 0], aileron: 0, elevator: 0, rudder: 0,
    pitch: 0, roll: 0, yaw: 0, throttle: 0.6, throttling: 0, airbrake: 0, gear: 0, gearDown: false, crashed: false, broken: [], ...over },
}) as Row

const page = (rows: Row[], f = flight()) => ({ wire: { scene: { world: { flight3d: f } }, rows }, render3d: { camera: { position: { toArray: () => [99, 50, 23] } } } }) as unknown as Plugins
const by = (list: Source[], on: string) => list.filter(s => s.on === on)
const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6))

test('every plane hands a source at each wing tip and each engine rear, turned with it, thrown aft', () => {
  // turned to head along +x: its right is +z
  const s = Math.SQRT1_2
  const p = page([plane(0, { rot: [0, -s, 0, s], vel: [100, 0, 0] })])
  const list = sources(p)
  near(by(list, 'tip')[0].at, [99, 50, -5])
  near(by(list, 'tip')[1].at, [99, 50, 5])
  near(by(list, 'engine')[1].at, [97, 50, 1])
  for (const one of list) { near(one.dir!, [-1, 0, 0]); expect(one.of).toBe('twin') }
})

test('an engine turned straight down throws its exhaust down', () => {
  for (const one of by(sources(page([plane(0, { angle: 90 })], flight({ vtol: { turn: 30, lean: 25, yaw: 45, righting: 3, lift: 1.3 } }))), 'engine')) near(one.dir!, [0, -1, 0])
})

test('an engine on a tilting nacelle throws from the nacelle\'s tail, under its hinge at 90 and behind it at 0', () => {
  const engines = [{ name: 'right', side: 6, rear: [[6, -1, 0]], hinge: [6, 1, 0] }]
  const at = (angle: number) => by(sources(page([plane(0, { angle })], flight({ planes: { twin: { ...twin, engines } }, vtol: { turn: 30, lean: 25, yaw: 45, righting: 3, lift: 1.3 } }))), 'engine')[0].at
  near(at(90), [106, 49, 0])
  near(at(0), [106, 51, 2])
})

test('the vapour\'s pull is none in level flight, and thick in a hard pull; a crashed plane\'s load is 0', () => {
  const load = (row: Row) => by(sources(page([row])), 'tip')[0].drivers
  expect((load(plane(-0.042))).load).toBeLessThan(1.2)
  const hard = load(plane(0.2))
  expect(hard.load).toBeGreaterThan(4)
  expect(hard.speed).toBeCloseTo(100)
  expect(load(plane(0.2, { crashed: true }))).toEqual({ load: 0, speed: 100 })
})

test('an engine\'s throttle is the lever, and 0 for one the plane has lost', () => {
  const list = by(sources(page([plane(0, { broken: ['left'] })])), 'engine')
  expect(list.map(s => s.drivers.throttle)).toEqual([0, 0.6])
})

test('an engine throws the effect of its plane\'s kit item, whatever the game calls the plane; one not listed, the turbofan\'s', () => {
  const drawnFrom = (model: string) => by(sources(page([plane(0)], flight({ planes: { twin: { ...twin, look: { ...twin.look, model } } } }))), 'engine').map(s => s.effect)
  expect(drawnFrom('p51d')).toEqual(['flight3d/prop', 'flight3d/prop'])
  expect(drawnFrom('a380')).toEqual(['flight3d/turbofan', 'flight3d/turbofan'])
  expect(drawnFrom('f16')).toEqual(['flight3d/afterburner', 'flight3d/afterburner'])
  expect(drawnFrom('sr71')).toEqual(['flight3d/shock diamonds', 'flight3d/shock diamonds'])
  expect(drawnFrom('yf23')).toEqual(['flight3d/square', 'flight3d/square'])
  expect(drawnFrom('b52')).toEqual(['flight3d/smoky turbofan', 'flight3d/smoky turbofan'])
  expect(drawnFrom('f4')).toEqual(['flight3d/smoky afterburner', 'flight3d/smoky afterburner'])
  expect(drawnFrom('tu95m')).toEqual(['flight3d/smoky prop', 'flight3d/smoky prop'])
  expect(drawnFrom('a plane nobody listed')).toEqual(['flight3d/turbofan', 'flight3d/turbofan'])
  for (const type of [engines.default, ...Object.values(engines.planes)]) expect(Object.keys(file.effects)).toContain((engines.types as Record<string, string>)[type])
})

test('an engine is handed how far it is from the camera, and its flame and its trail are drawn bigger by it', () => {
  // the left engine is at [99, 50, 3], and the camera 20 m behind it
  expect(by(sources(page([plane(0)])), 'engine')[0].drivers.far).toBeCloseTo(20)
  const drawn = (far: number) => plan(file.drivers, 'flight3d').run({ far }, 0)
  expect([drawn(20).flare, drawn(20).spread]).toEqual([1, 1])
  expect(drawn(2000).flare).toBeGreaterThan(10)
  expect(drawn(2000).spread).toBeGreaterThan(10)
})

test('a row that becomes another plane has its engines under other keys, so particle3d throws the new plane\'s effect', () => {
  const keys = (model: string) => by(sources(page([plane(0)], flight({ planes: { twin: { ...twin, look: { ...twin.look, model } } } }))), 'engine').map(s => s.key)
  expect(keys('a380')[0]).not.toBe(keys('f16')[0])
})

test('between two steps a source is where the plane is drawn, not where the newest step has it', () => {
  const p = page([plane(0)])
  Object.assign(p.wire, { n: 1, between: 0 })
  sources(p)
  const next = plane(0)
  next.data.pos = [100, 50, -4]
  Object.assign(p.wire, { n: 2, between: 0.25, rows: [next] })
  near(by(sources(p), 'engine')[0].at, [99, 50, 2])
  p.wire.between = undefined
  near(by(sources(p), 'engine')[0].at, [99, 50, -1])
})

test('a kind not listed hands none; a plane with no tips is refused by name', () => {
  expect(sources(page([{ ...plane(0), kind: 'stand' } as Row]))).toEqual([])
  const { tips: _, ...bare } = twin
  const p = page([plane(0)], flight({ planes: { twin: bare as Model } }))
  expect(() => sources(p)).toThrow('world.flight3d.planes.twin has no tips')
})

test('particle3d takes the effects file and the scene\'s attach, and its pull is 0 up to a load of 1.2 or 40 m/s and 1 at 4', async () => {
  const at = { effects: 'fx', mods: { sources: ['flight3d'] }, attach: [{ on: 'tip', effect: 'flight3d/vapour' }] }
  await prepare({} as never, [], { particle3d: at } as never)
  check({ cap: 100, ...file } as unknown as Effects, at, {}, { particle3d: at })
  const pull = (load: number, speed: number) => plan(file.drivers, 'flight3d').run({ load, speed }, 0).pull
  expect([pull(1.2, 100), pull(4, 40), pull(4, 100)]).toEqual([0, 0, 1])
  expect(pull(2.6, 100)).toBeCloseTo(0.5)
  const burn = (throttle: number) => plan(file.drivers, 'flight3d').run({ throttle }, 0).burn
  expect([burn(0.6), burn(1)]).toEqual([0, 1])
})

test('particle3d takes the ground explosion, the air burst and the motor, and the motor throws nothing once its throttle is 0', () => {
  const at = { effects: 'fx' }
  check({ cap: 100, ...file } as unknown as Effects, at, {}, { particle3d: at })
  const effects = file.effects as unknown as Record<string, { n: (string | number)[] }[]>
  for (const name of ['flight3d/ground explosion', 'flight3d/air burst', 'flight3d/motor']) expect(effects[name].length).toBeGreaterThan(2)
  const thrown = (throttle: number) => effects['flight3d/motor'].map(l => Number(new Function('throttle', `return ${l.n[0]}`)(throttle)))
  expect(thrown(1).every(n => n > 0)).toBe(true)
  expect(thrown(0)).toEqual([0, 0, 0])
})
