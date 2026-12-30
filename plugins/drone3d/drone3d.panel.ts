// drone3d's panel: the drone being flown, picked, put together and set live on a game's dev page. A dev page hands it its
// lil-gui panel once, and every frame the page's plugins and the scene's truth:
//
//   import { panel as dronePanel } from '#plugins/drone3d/drone3d.panel.ts'
//   const drone = dronePanel(gui)
//   // each frame
//   drone(page.client?.plugins, window.__scenes?.get(page.name))
//
// The `drone3d` folder is for the drone the camera is on (`followed`, `drone3d.plugin.ts`), and shows that drone's own numbers:
//   drone, modeling, gravity
//   camera               its angle, 0° straight along the nose and 90° straight up; the field of view, render3d's, from the
//                        picture's bottom to its top; and the OSD
//   signal               `world.drone3d.signal` (`drone3d.signal.ts`)
//   realistic modeling   its mode, a full battery, its parts, its rates, its tune and the air
//   simple modeling      the numbers it flies by with that, and its rates
//   hits                 what it does when it hits something
// The planes (`world.drone3d.planes`, `drone3d.plane.ts`) are in the list `drone` too. A plane has the folder `plane`, its numbers and its
// rates, in place of the two kinds of modeling.
//
// What is changed is written in the truth's world, which the drone flies by, and in the page's copy, which the camera, the OSD and
// the signal are drawn by. Another part, or another modeling, hands the drone over whole on a full battery. The folder is built again
// for a new client, another drone and another type of rates, and what was open in it stays open.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import { MODES } from './drone3d.controller.ts'
import parts from './drone3d.parts.json' with { type: 'json' }

type Range = [number, number, number]
type Truth = { world: Record<string, any>; rows: { id: number; data: Record<string, any> }[] }

const PARTS = { frame: 'frames', motor: 'motors', prop: 'props', battery: 'batteries', esc: 'escs' } as const
const PART_NAMES = { frame: 'frame', motor: 'motor', prop: 'propeller', battery: 'battery', esc: 'speed controller' } as const
const AXES = ['pitch', 'roll', 'yaw'] as const
const GAINS: Record<string, Range> = { p: [0, 150, 1], i: [0, 200, 1], d: [0, 100, 1], f: [0, 300, 1] }

// Each setting by where it is, its label, and its range and step.
const TUNE: [string, string, Range][] = [
  ['relax', 'I term relax (Hz)', [1, 50, 1]], ['antigravity', 'anti gravity', [0, 250, 1]],
  ['tpa.rate', 'TPA rate (%)', [0, 100, 1]], ['tpa.breakpoint', 'TPA breakpoint', [1000, 1950, 10]],
  ['linear', 'thrust linearization (%)', [0, 150, 1]], ['sag', 'sag compensation (%)', [0, 150, 1]],
  ['idle', 'motor idle (%)', [0, 20, 0.5]], ['limit', 'motor limit (%)', [25, 100, 1]],
  ['filters.gyro', 'gyro filter (Hz)', [50, 500, 5]], ['filters.dterm', 'D term filter (Hz)', [30, 250, 5]], ['filters.stick', 'stick filter (Hz)', [10, 100, 5]],
  ['angle.strength', 'angle strength', [0, 200, 1]], ['angle.limit', 'angle limit (°)', [10, 85, 1]],
  ['horizon', 'horizon strength', [0, 200, 1]], ['trainer', 'trainer limit (°)', [10, 85, 1]],
  ['hold.climb', 'hold: climb (m/s)', [0.5, 20, 0.5]], ['hold.deadband', 'hold: deadband (%)', [0, 50, 1]],
  ['rescue.height', 'rescue: height (m)', [5, 100, 1]], ['rescue.speed', 'rescue: speed (m/s)', [1, 30, 1]],
  ['launch.throttle', 'launch: throttle (%)', [0, 90, 1]], ['launch.angle', 'launch: angle (°)', [0, 85, 1]],
  ['turtle', 'turtle power (%)', [10, 100, 1]],
]
const AIR: [string, string, Range][] = [
  ['wind.0', 'wind x (m/s)', [-15, 15, 0.5]], ['wind.1', 'wind z (m/s)', [-15, 15, 0.5]], ['gusts', 'gusts (m/s)', [0, 10, 0.5]],
  ['turbulence', 'turbulence (m/s)', [0, 3, 0.05]], ['propwash', 'propwash', [0, 3, 0.05]], ['temperature', 'temperature (°C)', [-20, 40, 1]],
]
const SIMPLE: [string, string, Range][] = [
  ['motor', 'motor lag (s)', [0.005, 0.2, 0.001]],
  ['drag.rotor.0', 'propeller drag, side', [0, 1, 0.001]], ['drag.rotor.1', 'propeller drag, top', [0, 1, 0.001]], ['drag.rotor.2', 'propeller drag, front', [0, 1, 0.001]],
  ['drag.air', 'air drag', [0, 0.1, 0.0001]],
  ['turning.0', 'turning, pitch (rad/s²)', [10, 4000, 1]], ['turning.1', 'turning, yaw (rad/s²)', [10, 4000, 1]], ['turning.2', 'turning, roll (rad/s²)', [10, 4000, 1]],
]
const HITS: [string, string, Range][] = [
  ['radius', 'size, its ball\'s radius (m)', [0.02, 0.5, 0.005]], ['bounce', 'bounce', [0, 1, 0.01]], ['scrape', 'scrape', [0, 1, 0.01]], ['crash', 'crashes past (m/s)', [0.5, 40, 0.5]],
]
const PLANE: [string, string, Range][] = [
  ['mass', 'weight (kg)', [0.1, 5, 0.01]], ['thrust', 'thrust (N)', [0.5, 60, 0.1]], ['motor', 'motor lag (s)', [0.005, 0.5, 0.005]],
  ['pitchSpeed', 'propeller pushes up to (m/s)', [5, 100, 0.1]], ['cruise', 'cruise (m/s)', [5, 50, 0.1]],
  ['wing.area', 'wing area (m²)', [0.02, 1, 0.005]], ['wing.lift', 'lift for each radian', [1, 7, 0.05]], ['wing.stall', 'stalls at (°)', [5, 30, 0.5]],
  ['drag.body', 'drag', [0.005, 0.3, 0.001]], ['drag.lift', 'drag of its lift', [0, 0.3, 0.001]], ['drag.side', 'drag of its side', [0, 3, 0.01]],
  ['turning.0', 'turning, pitch (rad/s²)', [1, 100, 1]], ['turning.1', 'turning, yaw (rad/s²)', [1, 100, 1]], ['turning.2', 'turning, roll (rad/s²)', [1, 100, 1]],
  ['steady', 'nose follows the air (1/s)', [0, 15, 0.1]],
]
const SIGNAL: [string, string, Range][] = [
  ['reach', 'reach (m)', [10, 2000, 10]], ['snow', 'static', [0, 1, 0.01]], ['tear', 'sliding lines', [0, 0.5, 0.005]], ['bleed', 'smeared colour', [0, 0.1, 0.001]],
  ['chop', 'chopping (s)', [0, 1, 0.01]], ['every', 'breaks up every (s)', [0.5, 60, 0.5]], ['spell', 'for (s)', [0.1, 10, 0.1]],
]

// Each type of rates: its numbers' ranges, and what a drone that never had it starts from, the Betaflight Configurator's own.
const RATES: Record<string, Record<string, { range: Range; from: number }>> = {
  actual: { center: { range: [10, 1000, 10], from: 70 }, max: { range: [10, 2000, 10], from: 670 }, expo: { range: [0, 1, 0.01], from: 0 } },
  betaflight: { rate: { range: [0.01, 2.55, 0.01], from: 1 }, super: { range: [0, 0.99, 0.01], from: 0.7 }, expo: { range: [0, 1, 0.01], from: 0 } },
  raceflight: { rate: { range: [10, 2000, 10], from: 370 }, acro: { range: [0, 255, 1], from: 80 }, expo: { range: [0, 100, 1], from: 50 } },
  kiss: { rate: { range: [0.01, 2.55, 0.01], from: 1 }, super: { range: [0, 0.99, 0.01], from: 0.7 }, curve: { range: [0, 1, 0.01], from: 0 } },
  quick: { rate: { range: [0.01, 2.55, 0.01], from: 1 }, max: { range: [10, 2000, 10], from: 670 }, expo: { range: [0, 1, 0.01], from: 0 } },
}

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let shown: Plugins | undefined, drone = '', stale = false
  // The rates a drone had of each type, so a type gone back to has its own numbers again.
  const had: Record<string, Record<string, any>> = {}

  return (plugins: Plugins | undefined, truth?: Truth): void => {
    const row = truth?.rows.find(r => r.id === plugins?.drone3d?.followed())
    if (!plugins || !truth || !row) return
    if (plugins === shown && row.data.drone === drone && !stale) return
    const open = folder ? folder.foldersRecursive().filter(f => !f._closed).map(f => f._title) : []
    const closed = folder?._closed
    folder?.destroy()
    shown = plugins
    drone = row.data.drone
    stale = false

    const worlds = [truth.world.drone3d, plugins.wire.scene.world!.drone3d]
    const [mine] = worlds, plane = !!mine.planes?.[drone], flown = [plane ? 'planes' : 'drones', drone]
    const whole = () => { row.data.flight = null }
    const again = () => { stale = true }
    const all = (folder = gui.addFolder('drone3d'))
    if (closed) all.close()
    const sub = (to: GUI, title: string) => {
      const f = to.addFolder(title)
      return open.includes(title) ? f : f.close()
    }
    // A control on the setting at `path` of both worlds.
    const at = (path: string[]) => path.slice(0, -1).reduce((o, k) => o[k], mine)[path.at(-1)!]
    const set = (path: string[], v: unknown) => { for (const w of worlds) path.slice(0, -1).reduce((o, k) => o[k], w)[path.at(-1)!] = structuredClone(v) }
    const knob = (to: GUI, label: string, path: string[], ...range: any[]) =>
      to.add({ get it() { return at(path) }, set it(v) { set(path, v) } }, 'it', ...range).name(label)
    const table = (to: GUI, path: string[], rows: [string, string, Range][]) => {
      for (const [where, label, range] of rows) knob(to, label, [...path, ...where.split('.')], ...range)
    }

    all.add(row.data, 'drone', Object.keys({ ...mine.drones, ...mine.planes })).onChange(whole)
    knob(all, 'modeling', ['modeling'], ['simple', 'realistic']).onChange(whole)
    // With simple modeling a drone weighs less than its thrust: the throttle's curve is worked out from the two.
    const most = Math.min(25, ...Object.values<any>(mine.drones).map(d => (0.9 * d.thrust) / d.mass))
    knob(all, 'gravity (m/s²)', ['gravity'], 0.5, most, 0.01).onFinishChange(again)

    const camera = sub(all, 'camera'), lens = plugins.render3d.camera, prefab = plugins.wire.scene.prefabs.render3d.camera
    knob(camera, 'angle (°)', [...flown, 'camera'], 0, 90, 1)
    camera.add({
      get fov() { return lens.fov },
      set fov(v: number) { lens.fov = prefab.fov = v; lens.updateProjectionMatrix() },
    }, 'fov', 20, 140, 1).name('field of view (°)')
    camera.add({ get osd() { return !!mine.osd }, set osd(v) { set(['osd'], v) } }, 'osd').name('OSD')

    if (mine.signal) {
      const signal = sub(all, 'signal')
      knob(signal, 'on', ['signal', 'on'])
      table(signal, ['signal'], SIGNAL)
    }

    // The rates of Betaflight's Actual kind, which simple modeling and a plane have, from `least` up.
    const actual = (to: GUI, least = Infinity) => {
      for (const axis of AXES) for (const [k, { range: [low, high, step] }] of Object.entries(RATES.actual)) knob(to, `${axis} ${k}`, [...flown, 'rates', axis, k], Math.min(least, low), high, step)
    }
    const hits = () => table(sub(all, 'hits'), flown, HITS)
    if (plane) {
      const its = sub(all, 'plane')
      table(its, flown, PLANE)
      actual(its, 0) // a plane with no rudder has a yaw of 0
      return hits()
    }

    if (mine.drones[drone].build) {
      const real = sub(all, 'realistic modeling'), build = [...flown, 'build']
      real.add(row.data, 'mode', Object.keys(MODES)).listen()
      real.add({ whole }, 'whole').name('a full battery')

      const its = sub(real, 'parts')
      for (const [part, kind] of Object.entries(PARTS) as [keyof typeof PARTS, (typeof PARTS)[keyof typeof PARTS]][]) {
        knob(its, PART_NAMES[part], [...build, part], Object.keys({ ...parts[kind], ...mine.parts?.[kind] })).onChange(whole)
      }
      knob(its, 'carries (kg)', [...build, 'carries'], 0, 0.3, 0.001)
      knob(its, 'the rest uses (W)', [...build, 'watts'], 0, 20, 0.5)
      knob(its, 'holds its height at', [...build, 'throttle', 'hover'], 0.1, 0.9, 0.01)

      const rates = sub(real, 'rates'), { type } = at([...build, 'rates'])
      rates.add({ type }, 'type', Object.keys(RATES)).onChange((to: string) => {
        const kept = (had[drone] ??= {})
        kept[type] = structuredClone(at([...build, 'rates']))
        const from = () => Object.fromEntries(Object.entries(RATES[to]).map(([k, n]) => [k, n.from]))
        set([...build, 'rates'], kept[to] ?? { type: to, pitch: from(), yaw: from(), roll: from() })
        again()
      })
      for (const axis of AXES) for (const [k, { range }] of Object.entries(RATES[type])) knob(rates, `${axis} ${k}`, [...build, 'rates', axis, k], ...range)

      const tune = sub(real, 'tune')
      for (const axis of AXES) for (const [gain, range] of Object.entries(GAINS)) knob(tune, `${axis} ${gain}`, [...build, 'tune', axis, gain], ...range)
      table(tune, [...build, 'tune'], TUNE)
      knob(tune, 'rpm filter', [...build, 'tune', 'filters', 'rpm'])

      if (mine.air) table(sub(real, 'air'), ['air'], AIR)
    }

    const simple = sub(all, 'simple modeling'), { mass, thrust } = mine.drones[drone]
    knob(simple, 'weight (kg)', [...flown, 'mass'], 0.02, (0.9 * thrust) / mine.gravity, 0.001).onFinishChange(again)
    knob(simple, 'thrust (N)', [...flown, 'thrust'], 1.1 * mass * mine.gravity, 150, 0.01).onFinishChange(again)
    table(simple, flown, SIMPLE)
    actual(simple)
    hits()
  }
}
