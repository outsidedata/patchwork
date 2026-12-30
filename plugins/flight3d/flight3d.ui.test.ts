// flight3d's instruments on a scene written here, one plane and one helicopter and nothing of any game's: a real ui
// ticks on a page with no canvas, its words delivered as the scenemanager loads a mod, and what each instrument shows is
// read off the panel by its key. The mods a game would give, `land`, `craft` and `cues`, are the test's own, written to a
// folder as a game's plugin.
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as PIXI from 'pixi.js'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { ui } from '#plugins/ui/ui.plugin.ts'
import { fromAttitude, type Craft, type Cue, type Quat } from './flight3d.sim.ts'

const DEG = 180 / Math.PI
const stroke = { colour: 0x7ef29a, width: 1.5, shadow: { colour: 0, alpha: 0.35, width: 3.5 } }
const tape = { stroke, height: 240, tick: 5, label: 10, small: 4, big: 8, beside: 4, clear: 8, style: 'small', box: { size: [58, 22], style: 'text' }, band: { colour: 0xff0000, width: 3, off: 2 } }
const words = {
  ladder: { stroke, centre: [640, 360], pxPerDeg: 8, step: 10, reach: 160, rung: 44, gap: 36, tip: 6, horizon: 300, dash: 5, label: 12, style: 'small' },
  boresight: { stroke, centre: [640, 360], wing: 16, drop: 6 },
  fpm: { stroke, centre: [640, 360], pxPerDeg: 8, reach: 160, radius: 5, wing: 9, fin: 5 },
  bank: { stroke, centre: [640, 360], radius: 190, ticks: [10, 20, 30, 45], tick: 5, long: 10, pointer: { long: 8, half: 5, off: 2 } },
  heading: { stroke, at: [640, 62], width: 300, span: 60, tick: 5, label: 10, small: 4, big: 8, under: 2, style: 'small', box: { size: [58, 22], off: 4, style: 'text' } },
  speed: { ...tape, at: [430, 360], span: 60, unit: { text: 'KM/H', off: 6 } },
  altitude: { ...tape, at: [850, 360], span: 400, tick: 25, label: 100, unit: { text: 'M', off: 6 } },
  readouts: {
    style: 'text', line: 19, left: [362, 502], right: [850, 502], radar: 500, burner: { text: ' LIT', from: { jet: 0.6 } },
    lines: {
      plane: { left: ['POWER {throttle}%{burner}', 'G {g}', 'AOA {aoa}'], right: ['VS {climb}', 'R {radar}'] },
      helicopter: { left: ['NR {rotor}%', 'TQ {torque}%', 'COL {collective}%'], right: ['VS {climb}'] },
      balloon: { left: ['HEAT {heat}', 'G {g}'], right: [] },
    },
  },
  warnings: {
    at: [640, 578], line: 26, blink: 2, stall: 0.5, rotor: 0.9, pull: { sink: 8, seconds: 6 },
    say: [
      { when: 'stall', style: 'text', text: 'STALLED', blinks: true }, { when: 'rotor', style: 'text', text: 'LOW ROTOR', blinks: false },
      { when: 'engine', style: 'text', text: 'ENGINE OUT', blinks: false }, { when: 'aid', style: 'text', text: 'AID OFF', blinks: false },
      { when: 'pull', style: 'text', text: 'PULL UP', blinks: false }, { when: 'brake', style: 'text', text: 'BRAKE', blinks: false, of: ['jet'] },
    ],
  },
  crashed: { at: [640, 578], style: 'text', text: 'DOWN' },
  cue: { stroke, centre: [640, 360], size: 9, inset: 40, edge: [540, 290], style: 'small', under: 4, inside: 27 },
}
const airframe = {
  structureMass: 880, maxThrust: 2700, propSpeed: 39.6, throttleRate: 0.5, wingArea: 16.2, span: 11, incidence: 0.063,
  clAlpha: 5.2, clPostStall: 1, alphaStall: 0.32, stallBlend: 0.05, cd0: 0.0365, oswald: 0.8, cdFlatPlate: 1.2, brakeCd: 0.06,
  cyBeta: -0.6, clDeltaA: 0.15, clP: -0.45, cm0: 0.0067, cmAlpha: -1, cmQ: -12, cmDeltaE: 1, cnBeta: 0.08, cnR: -0.2, cnDeltaR: 0.06,
  maxAileron: 0.3, maxElevator: 0.35, maxRudder: 0.35, aileronRate: 2, elevatorRate: 2, rudderRate: 2,
  rGyrRoll: 1.5, rGyrPitch: 1.4, rGyrYaw: 1.8, engineTorque: 474, engineInertia: 3, engineSpin: 283,
}
// A helicopter's sheet, the Huey's size.
const helicopter = {
  rotor: { radius: 7.315, chord: 0.533, blades: 2, lift: 5.73, cd0: 0.0095, twist: -0.1745, lock: 5.2, speed: 33.93, inertia: 2500, hub: [0, 2.08, 0], cyclicFore: 0.26, cyclicSide: 0.17, collectiveLow: 0.165, collectiveHigh: 0.4, collectiveRate: 1, flapMost: 0.19, rounds: 40, loading: 0.13, most: 1.12, groundEffect: [0.9926, 0.0379], groundReach: 1, ring: { from: 0.3, to: 1.5, loss: 0.55, speed: 0.06 } },
  tail: { radius: 1.295, chord: 0.214, blades: 2, lift: 5.73, cd0: 0.0095, ratio: 5.108, at: [-0.4, 1.624, 8.374], pitch0: 0.12, pitch: 0.22 },
  engine: { power: 820000, gov: 60000, start: 20 },
  body: { structureMass: 3180, drag: [10, 14, 3.5], wash: 0.4, rGyrRoll: 1.02, rGyrPitch: 2.27, rGyrYaw: 2.17 },
  fin: { at: [0, 0.9, 7.4], area: 1.5, lift: 2.5, stall: 0.35, flat: 1.1 },
  elevator: { at: [0, 0.01, 5.56], area: 1.65, lift: 3.5, stall: 0.3, flat: 1.1, link: 0.3 },
  aid: { pitch: 0.35, bank: 0.6, turn: 0.6, attitude: 2, rate: 1.5, trim: 0.6, most: 1, yaw: 1.5, yawRate: 0.8, free: 0.1, hover: 15, slip: 4 },
  look: { model: 'heli' },
}

const folder = mkdtempSync(join(tmpdir(), 'flight3d-ui-'))
afterAll(() => rmSync(folder, { recursive: true }))
mkdirSync(join(folder, 'plugins/mine'), { recursive: true })
writeFileSync(join(folder, 'plugins/mine/mine.flight3d.ts'), `
export const land = () => globalThis.flight3dUi.land
export const craft = (_plugins, row) => globalThis.flight3dUi.craft?.(row)
export const cues = () => globalThis.flight3dUi.cues
`)
type Given = { land?: { height(x: number, z: number): number }; craft?: (row: any) => Craft | undefined; cues: Cue[] }
const given: Given = ((globalThis as any).flight3dUi = { cues: [] })
let now = 0
beforeEach(() => {
  Object.assign(given, { land: undefined, craft: undefined, cues: [] })
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  now = 0
})

const plane = {
  type: 'jet', pos: [0, 600, 0], rot: [0, 0, 0, 1] as Quat, vel: [0, 0, -60], spin: [0, 0, 0], aileron: 0, elevator: 0, rudder: 0, pitch: 0, roll: 0, yaw: 0,
  throttle: 0.5, throttling: 0, airbrake: 0, gear: 0, gearDown: false, crashed: false, broken: [],
}

// A page on a scene whose panel gives `look`, its seat's own row flying `over`, and what its panel shows.
async function page(look: Record<string, unknown>, over: Record<string, unknown> = {}, mods: Record<string, unknown> = { land: 'mine', craft: 'mine', cues: ['mine'] }) {
  const world: any = {
    scenemanager: { home: pathToFileURL(folder + '/').href }, shipped: { plugins: ['mine'] },
    flight3d: {
      gravity: 9.81, air: { density: 1.225, scaleHeight: 8500, calm: 0.5 }, materials: { engineDensity: 40, wingDensity: 10, structureDrag: 0.00005, powerDensity: 4000, bladeDensity: 28 },
      overspeed: 1.05, sweep: 1, planes: { jet: { airframe, gear: { retract: 0 }, look: { model: 'jet' }, engines: [], tips: [] } }, helicopters: { heli: helicopter }, mods,
    },
    ui: { mods: { behaviors: ['flight3d'] }, panels: { hud: { anchor: 'center', size: [1280, 720], ...look } }, styles: { small: { fontSize: 11, fill: 0xffffff }, text: { fontSize: 15, fill: 0xffffff } }, keys: {} },
  }
  await prepare({}, [], world)
  const me = { id: 1, kind: 'player', data: { mine: true, ...structuredClone(plane), ...over } as any }
  const wire = { rows: [me] as any[], scene: { world, plugins: ['flight3d', 'ui', 'shipped'], prefabs: { engine: { width: 1280, height: 720 } } } }
  let holder: unknown
  const U = ui()
  const plugins: any = { wire, ui: U, render3d: { claimed: () => holder, project: (at: number[]) => ({ x: at[0], y: at[1], behind: at[2] > 0 }) } }
  const shown = () => (U.panel('hud').children as PIXI.Container[]).map(c => c.label)
  const texts = () => (U.panel('hud').children as PIXI.Container[]).flatMap(c => c.children.filter((t): t is PIXI.Text => t instanceof PIXI.Text && t.visible))
  return {
    me, wire, shown, texts, frame() { U.tick(plugins); U.afterTick() }, claim(by: unknown) { holder = by },
    said: () => texts().map(t => t.text), of: (key: string) => texts().find(t => t.label === key),
  }
}
test('a plane\'s instruments, every number and word its settings\' own', async () => {
  given.land = { height: () => 200 }
  const p = await page(words, { rot: fromAttitude(90 / DEG, 10 / DEG), vel: [60, 3, 0], throttle: 0.7, airbrake: 1 })
  p.frame()
  expect(p.shown()).toEqual(['ladder', 'boresight', 'fpm', 'bank', 'heading', 'speed', 'altitude', 'readouts', 'warnings', 'cue'])
  expect(p.said()).toEqual(expect.arrayContaining(['090', '60', '600', 'KM/H', 'POWER 70% LIT', 'VS +3.0', 'R 400', 'BRAKE']))
  // the nose is 10 degrees up, so the 10 degree rung is level with it
  expect(p.of('rung 10 1')!.y).toBeCloseTo(360, 6)
  expect(p.of('left 2')!.text).toMatch(/^AOA \d/)
})

test('a helicopter reads its rotor, torque and collective and no plane\'s lever, and warns of its own', async () => {
  const p = await page(words, { type: 'heli', vel: [0, 0, -5], rotor: helicopter.rotor.speed * 0.8, collective: 0.5, engine: false, aid: false, spool: 0, flapFore: 0, flapSide: 0, trimFore: 0, trimSide: 0, heading: 0 })
  p.frame()
  const said = p.said()
  expect(said).toEqual(expect.arrayContaining(['NR 80%', 'COL 50%', 'LOW ROTOR', 'ENGINE OUT', 'AID OFF']))
  expect(said.some(t => /^TQ -?\d+%$/.test(t))).toBe(true)
  expect(said.some(t => t.startsWith('POWER') || t.startsWith('AOA'))).toBe(false)
})

test('a panel shows the instruments it names and no others, and none for a word it stops at', async () => {
  const p = await page({ speed: words.speed })
  p.frame()
  expect(p.shown()).toEqual(['speed'])
})

test('nothing is drawn with no aircraft or while the camera is claimed, and a crashed one shows its words alone', async () => {
  const p = await page(words)
  p.claim({})
  p.frame()
  expect(p.shown()).toEqual([])
  p.claim(undefined)
  p.frame()
  expect(p.shown()).toContain('speed')
  p.me.data.crashed = true
  p.frame()
  expect(p.said()).toEqual(['DOWN'])
  p.me.data.crashed = false
  p.me.data.type = 'boat'
  p.frame()
  expect(p.shown()).toEqual([])
})

test('the aircraft read is the one the seat\'s row holds, and never another seat\'s', async () => {
  const p = await page({ speed: words.speed })
  p.wire.rows.unshift({ id: 5, kind: 'player', data: { ...structuredClone(plane), vel: [0, 0, -99] } })
  p.frame()
  expect(p.of('speed')!.text).toBe('60')
  p.me.data.held = { kind: 'plane', id: 7 }
  p.wire.rows.push({ id: 7, kind: 'plane', data: { ...structuredClone(plane), vel: [0, 0, -45] } })
  p.frame()
  expect(p.of('speed')!.text).toBe('45')
})

test('with no land there is no height over the ground and no PULL UP; with it, sinking at it warns', async () => {
  const p = await page(words, { pos: [0, 60, 0], vel: [0, -20, -60] })
  p.frame()
  expect(p.said().some(t => t.startsWith('R ') || t === 'PULL UP')).toBe(false)
  given.land = { height: () => 0 }
  p.frame()
  expect(p.said()).toEqual(expect.arrayContaining(['R 60', 'PULL UP']))
  const bare = await page(words, { pos: [0, 60, 0], vel: [0, -20, -60] }, {})
  bare.frame()
  expect(bare.said()).not.toContain('PULL UP')
})

test('a stall warns, flashing as often as its settings say', async () => {
  // falling flat, belly first
  const p = await page({ warnings: words.warnings }, { vel: [0, -40, -5] })
  const lit = [0, 200, 300, 400, 550].map(t => { now = t; p.frame(); return p.said().includes('STALLED') })
  expect(lit).toEqual([true, true, false, false, true])
})

test('a game\'s own aircraft shows the lines, readings and warnings its mod hands over', async () => {
  given.craft = row => row.data.type === 'balloon' ? { lines: 'balloon', force: [0, 0, 0], weight: 5000, readings: { heat: '88' }, warnings: { engine: true } } : undefined
  const p = await page(words, { type: 'balloon' })
  p.frame()
  expect(p.said()).toEqual(expect.arrayContaining(['HEAT 88', 'G 1.0', 'ENGINE OUT']))
  expect(p.said().some(t => t.startsWith('POWER'))).toBe(false)
})

test('a target is marked where it is on the screen, and by its way when it is off it or behind', async () => {
  given.cues = [{ key: 'gate', at: [300, 200, -1], label: 'GATE' }, { key: 'far', at: [5000, 360, -1], label: 'FAR' }, { key: 'back', at: [900, 360, 1], label: 'BACK' }]
  const p = await page({ cue: words.cue })
  p.frame()
  expect([p.of('gate')!.x, p.of('gate')!.y]).toEqual([300, 213])
  expect(p.of('far')!.x).toBeCloseTo(640 + 540 - 27, 6)
  // behind, and to the right as the camera projects it, so the way to it is left
  expect(p.of('back')!.x).toBeCloseTo(640 - (540 - 27), 6)
})

test('a setting that is wrong throws, naming the panel, the word and what is wrong', async () => {
  const frame = async (look: Record<string, unknown>, over = {}) => { const p = await page(look, over); p.frame() }
  await expect(frame({ speed: { ...words.speed, span: undefined } })).rejects.toThrow('ui panel hud\'s speed has no span, which is a number')
  const lines = (left: string[]) => ({ readouts: { ...words.readouts, lines: { plane: { left, right: [] } } } })
  await expect(frame(lines(['FUEL {fuel}']))).rejects.toThrow('say {fuel}, which is no reading of plane: g, climb, radar, throttle, burner, aoa')
  await expect(frame(lines([]), { type: 'heli' })).rejects.toThrow('give no lines for helicopter: they give plane')
  await expect(frame({ warnings: { ...words.warnings, say: [{ when: 'tired', style: 'text', text: 'TIRED', blinks: false }] } })).rejects.toThrow('say tired, which is no warning: stall, pull, brake, rotor, engine, aid')
})
