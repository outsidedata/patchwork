// @vitest-environment jsdom
// The panel on a real lil-gui, for a drone of a world this test writes: a drone and its parts picked, its camera, its rates and its
// signal set, and every slider pulled to both its ends with the drone still flying. And a plane picked from the same list.
import { expect, test } from 'vitest'
import GUI from 'lil-gui'
import * as THREE from 'three'
import type { W } from '#engine/engine.ts'
import { built } from './drone3d.build.ts'
import { panel } from './drone3d.panel.ts'
import { fly } from './drone3d.sim.ts'

window.matchMedia = () => ({ matches: false }) as MediaQueryList // jsdom has none, and lil-gui asks it for a touch screen

const gains = { p: 45, i: 80, d: 30, f: 120 }
const actual = { center: 180, max: 700, expo: 0.5 }
const drone = (motor: string, camera: number) => ({
  mass: 0.768, thrust: 60, motor: 0.039, drag: { rotor: [0.3, 0.15, 0.3], air: 0.022 }, turning: [1115, 85, 937],
  rates: { pitch: actual, yaw: actual, roll: actual }, radius: 0.15, bounce: 0.3, scrape: 0.2, crash: 6, camera, eye: [0, 0, 0], cg: [0, 0, 0],
  build: {
    frame: 'racer_5inch', motor, prop: '5.1x4.3x3', battery: 'lipo_4s_1500', esc: '45a', carries: 0.06, watts: 8, throttle: { hover: 0.5 },
    rates: { type: 'actual', pitch: actual, yaw: actual, roll: actual },
    tune: {
      pitch: gains, yaw: gains, roll: gains, relax: 15, antigravity: 80, tpa: { rate: 65, breakpoint: 1350 }, linear: 0, sag: 0, idle: 5.5, limit: 100,
      filters: { gyro: 250, dterm: 75, stick: 30, rpm: true }, angle: { strength: 50, limit: 60 }, horizon: 75, trainer: 20,
      hold: { climb: 5, deadband: 20 }, rescue: { height: 30, speed: 10 }, launch: { throttle: 20, angle: 45 }, turtle: 42,
    },
  },
})

const plane = {
  mass: 1.13, thrust: 13.5, motor: 0.1, pitchSpeed: 48.4, cruise: 20.8, wing: { area: 0.18, lift: 4, stall: 17.5 }, drag: { body: 0.0236, lift: 0.108, side: 0.23 },
  rates: { pitch: actual, yaw: { center: 0, max: 0, expo: 0 }, roll: actual }, turning: [12, 8, 42], steady: 4, radius: 0.2, bounce: 0.1, scrape: 0.008, crash: 5, camera: 5, eye: [0, 0, 0], cg: [0, 0, 0],
}

function flown() {
  const drone3d = {
    modeling: 'realistic', gravity: 9.81, air: { temperature: 20, wind: [0, 0], gusts: 0, turbulence: 0, propwash: 1 },
    signal: { on: true, reach: 250, snow: 0.7, tear: 0.06, bleed: 0.012, chop: 0.12, every: 6, spell: 1.5 },
    parts: { motors: { mine: { stator: '2207', kv: 2000, ohms: 0.05, idle: { amps: 1, volts: 10 }, amps: 40, magnets: 14, mass: 0.09 } } },
    drones: { slow: drone('2207_1750', 30), quick: drone('2207_2550', 45) },
    planes: { wing: plane, other: { ...plane, cruise: 15 } },
  }
  const row = { id: 7, kind: 'player', data: { drone: 'slow', mode: 'acro', pos: [0, 50, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], spin: [0, 0, 0], thrust: 0, throttle: 0.2, yaw: 0.1, pitch: 0.1, roll: 0.1, crashed: false, flight: null as unknown } }
  const truth = { world: structuredClone({ drone3d }) as Record<string, any>, rows: [row] }
  const lens = new THREE.PerspectiveCamera(83)
  const page = { drone3d } as Record<string, any>
  const plugins = { drone3d: { followed: () => 7 }, render3d: { camera: lens }, wire: { scene: { world: page, prefabs: { render3d: { camera: { fov: 83 } } } } } } as never
  const gui = new GUI(), show = panel(gui)
  const frame = () => show(plugins, truth)
  const control = (folder: string, name: string) => gui.foldersRecursive().find(f => f._title === folder)!.controllers.find(c => c._name === name)!
  const step = () => fly(row as never, { world: truth.world } as W, 1 / 60)
  frame()
  return { gui, row, truth, page, lens, frame, control, step }
}

test('a drone and its parts are picked from the lists, and the panel shows the picked drone\'s own', () => {
  const { row, truth, frame, control, step } = flown()
  step()
  const light = built(truth.world, 'slow').mass
  control('parts', 'motor').setValue('mine') // the game's own part, beside the ready ones
  expect(built(truth.world, 'slow').mass).toBeGreaterThan(light)
  expect(row.data.flight).toBe(null)
  step()
  control('drone3d', 'drone').setValue('quick')
  frame()
  expect(row.data.drone).toBe('quick')
  expect([control('parts', 'motor').getValue(), control('camera', 'angle (°)').getValue()]).toEqual(['2207_2550', 45])
  control('drone3d', 'drone').setValue('slow')
  frame()
  expect(control('parts', 'motor').getValue()).toBe('mine')
})

test('the camera, the OSD and the signal are set on the page that draws them', () => {
  const { page, lens, control } = flown()
  const narrow = lens.projectionMatrix.elements[5]
  control('camera', 'angle (°)').setValue(90)
  control('camera', 'field of view (°)').setValue(110)
  control('camera', 'OSD').setValue(true)
  control('signal', 'reach (m)').setValue(500)
  expect([page.drone3d.drones.slow.camera, page.drone3d.osd, page.drone3d.signal.reach]).toEqual([90, true, 500])
  expect(lens.projectionMatrix.elements[5]).toBeLessThan(narrow)
})

test('another type of rates has its own numbers, and the first type\'s are there to go back to', () => {
  const { truth, frame, control, step, gui } = flown()
  for (const [type, names] of [['kiss', ['rate', 'super', 'curve']], ['raceflight', ['rate', 'acro', 'expo']], ['actual', ['center', 'max', 'expo']]] as const) {
    control('rates', 'type').setValue(type)
    frame()
    step()
    expect(gui.foldersRecursive().find(f => f._title === 'rates')!.controllers.map(c => c._name).slice(1, 4)).toEqual(names.map(n => `pitch ${n}`))
  }
  expect(truth.world.drone3d.drones.slow.build.rates.roll).toEqual(actual)
})

test('every slider pulled to either end leaves the drone flying', () => {
  for (const modeling of ['realistic', 'simple']) {
    const { gui, row, control, step } = flown()
    control('drone3d', 'modeling').setValue(modeling)
    const sliders = gui.controllersRecursive().filter(c => typeof (c as any)._min === 'number') as any[]
    expect(sliders.length).toBeGreaterThan(70)
    for (const c of sliders) {
      const was = c.getValue()
      for (const end of [c._min, c._max]) {
        c.setValue(end)
        step()
        expect([...row.data.pos, ...row.data.rot].every(Number.isFinite), `${modeling}: ${c._name} at ${end}`).toBe(true)
        Object.assign(row.data, { pos: [0, 50, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], spin: [0, 0, 0], flight: null, crashed: false })
      }
      c.setValue(was)
    }
  }
})

test('a plane is picked from the same list, the panel shows its own numbers, and every slider pulled to either end leaves it flying', () => {
  const { gui, row, truth, page, frame, control, step } = flown()
  control('drone3d', 'drone').setValue('wing')
  frame()
  expect([control('plane', 'cruise (m/s)').getValue(), control('camera', 'angle (°)').getValue()]).toEqual([20.8, 5])
  control('plane', 'weight (kg)').setValue(2)
  control('camera', 'angle (°)').setValue(12)
  expect([truth.world.drone3d.planes.wing.mass, page.drone3d.planes.wing.camera]).toEqual([2, 12])
  for (const c of gui.controllersRecursive().filter(c => typeof (c as any)._min === 'number') as any[]) {
    const was = c.getValue()
    for (const end of [c._min, c._max]) {
      c.setValue(end)
      step()
      expect([...row.data.pos, ...row.data.rot].every(Number.isFinite), `${c._name} at ${end}`).toBe(true)
      Object.assign(row.data, { pos: [0, 50, 0], rot: [0, 0, 0, 1], vel: [0, 0, -15], spin: [0, 0, 0], thrust: 0.2, crashed: false })
    }
    c.setValue(was)
  }
  control('drone3d', 'drone').setValue('other')
  frame()
  expect(control('plane', 'cruise (m/s)').getValue()).toBe(15)
})
