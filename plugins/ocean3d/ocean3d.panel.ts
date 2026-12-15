// ocean3d's panel: every number and colour of `world.ocean3d`, tuned live on a game's dev page. A dev
// page hands it its lil-gui panel once, and the page's plugins every frame:
//
//   import { panel as oceanPanel } from '#plugins/ocean3d/ocean3d.panel.ts'
//   const ocean = oceanPanel(gui, { worlds: () => [room()?.world], held: 10, view: 'sea' })
//   // each frame
//   const folder = ocean(page.client?.plugins)
//   // each truth step, while the sea is held: the truth's ocean3d row's t pinned to it
//   if (ocean.held() !== undefined) row.data.t = ocean.held()
//
// It edits a copy of the client's `world.ocean3d` and lays it into the client's world and every world
// `worlds()` hands (the truths the page steps) a quarter second after the last change; a change to the
// disc or the seabed tile closes the page's sea, so it is built again. Its folders: sea (and weather),
// look, fixed light (when the scene gives one), disc and seabed tile, time and view (the probe's hold and
// view, from `held` and `view` at the start), surf (when the scene names it), and a copy button putting
// the whole of world.ocean3d on the clipboard as JSON, and a reset to the numbers it started from. The
// `ocean3d` folder is built again for each new client whose scene has a sea, and the folder of the client
// before it taken away; the frame it is built it is handed back, and every other frame nothing is.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import { VIEWS } from './ocean3d.plugin.ts'

type Options = { worlds?: () => (Record<string, any> | undefined)[]; held?: number; view?: (typeof VIEWS)[number] }
const DISC = ['rings', 'segs', 'far', 'depthHalf', 'depthMax', 'depthRes', 'depthRows']
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

export function panel(gui: GUI, options: Options = {}) {
  let folder: GUI | undefined
  let shown: Plugins | undefined
  const timing = { held: options.held !== undefined, t: options.held ?? 0, view: options.view ?? 'sea' }
  const frame = (plugins: Plugins | undefined): GUI | undefined => {
    if (!plugins || plugins === shown) return
    const world = plugins.wire.scene.world
    const ocean = plugins.ocean3d
    if (!world?.ocean3d || !ocean) return
    shown = plugins
    folder?.destroy()
    folder = gui.addFolder('ocean3d')
    const fileSea = clone(world.ocean3d)
    const sea = clone(fileSea)
    let built = JSON.stringify(DISC.map(k => sea[k]))
    let timer: ReturnType<typeof setTimeout> | undefined
    const apply = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        for (const w of [...(options.worlds?.() ?? []), world]) if (w?.ocean3d) Object.assign(w.ocean3d, clone(sea))
        const disc = JSON.stringify(DISC.map(k => sea[k]))
        if (disc !== built) {
          built = disc
          ocean.close()
        }
      }, 250)
    }
    const num = (f: GUI, o: any, key: string | number, lo: number, hi: number, step: number, name?: string) =>
      f.add(o, key as string, lo, hi, step).name(name ?? String(key)).onChange(apply)
    const colour = (f: GUI, o: any, key: string, name?: string) => f.addColor(o, key).name(name ?? key).onChange(apply)

    const sf = folder.addFolder('sea')
    num(sf, sea, 'windSpeed', 0.5, 40, 0.1, 'wind speed m/s')
    num(sf, sea, 'windDeg', 0, 360, 1, 'wind toward °')
    num(sf, sea, 'fetchKm', 1, 1000, 1, 'fetch km')
    num(sf, sea, 'swellScale', 0, 2, 0.01, 'swell share')
    num(sf, sea, 'swellDeg', 0, 360, 1, 'swell toward °')
    num(sf, sea, 'amp', 0, 4, 0.01, 'amp (height ×)')
    num(sf, sea, 'chop', 0, 2, 0.01, 'chop (sideways ×)')
    num(sf, sea, 'foamRecovery', 0, 4, 0.01, 'foam recovery')
    num(sf, sea, 'seed', 0, 9999, 1)
    sea.patches.forEach((_: number, i: number) => num(sf, sea.patches, i, 1, 2000, 0.5, `patch ${i} m`))
    num(sf, sea, 'shoalDepth', 0.1, 50, 0.1, 'shoal depth m')
    num(sf, sea, 'shoalFloor', 0, 1, 0.01, 'shoal floor')
    num(sf, sea, 'repeat', 20, 1000, 1, 'repeat s')
    if (sea.weather) {
      const wf = sf.addFolder('weather')
      num(wf, sea.weather, 'windRef', 1, 40, 0.1, 'wind for full sea m/s')
      num(wf, sea.weather, 'floor', 0, 1, 0.01, 'sea in no wind')
    }

    const lf = folder.addFolder('look')
    colour(lf, sea, 'deep')
    colour(lf, sea, 'scatter')
    num(lf, sea, 'glow', 0, 3, 0.01)
    num(lf, sea, 'glowPower', 0.5, 32, 0.1, 'glow power')
    num(lf, sea, 'glint', 0, 10, 0.05)
    num(lf, sea, 'glintPower', 1, 2000, 1, 'glint power')
    colour(lf, sea, 'foamColour', 'foam colour')
    num(lf, sea.foamJ, 0, -1, 2, 0.01, 'foam full at J')
    num(lf, sea.foamJ, 1, -1, 2, 0.01, 'foam none at J')
    num(lf, sea, 'bubbles', 0, 10, 0.05, 'bubbles /m')
    num(lf, sea, 'bubbleEdge', 0, 1, 0.01, 'bubble edge')
    num(lf, sea, 'alpha', 0, 1, 0.01)
    num(lf, sea, 'clearDepth', 0.1, 50, 0.1, 'clear depth m')

    if (sea.light) {
      const ff = folder.addFolder('fixed light')
      num(ff, sea.light.sun, 0, -1, 1, 0.01, 'sun x')
      num(ff, sea.light.sun, 1, -1, 1, 0.01, 'sun y')
      num(ff, sea.light.sun, 2, -1, 1, 0.01, 'sun z')
      colour(ff, sea.light, 'sunColor', 'sun colour')
      colour(ff, sea.light, 'zenith')
      colour(ff, sea.light, 'horizon')
    }

    const df = folder.addFolder('disc and seabed tile')
    num(df, sea, 'rings', 8, 400, 1)
    num(df, sea, 'segs', 16, 512, 1)
    num(df, sea, 'far', 200, 20000, 10, 'far m')
    num(df, sea, 'depthHalf', 100, 5000, 10, 'tile half m')
    num(df, sea, 'depthMax', 1, 200, 1, 'tile depth max m')
    num(df, sea, 'depthRes', 16, 1024, 1, 'tile texels')
    num(df, sea, 'depthRows', 1, 256, 1, 'tile rows a frame')
    df.close()

    const hf = folder.addFolder('time and view')
    const holdNow = () => ocean.probe.hold(timing.held ? timing.t : undefined)
    hf.add(timing, 'held').name('hold the sea').onChange(holdNow)
    hf.add(timing, 't', 0, fileSea.repeat, 0.05).name('t s').onChange(holdNow)
    hf.add(timing, 'view', [...VIEWS]).onChange((v: (typeof VIEWS)[number]) => ocean.probe.view(v))
    holdNow()
    ocean.probe.view(timing.view)

    if (sea.surf) {
      const uf = folder.addFolder('surf')
      num(uf, sea.surf, 'reach', 0, 600, 1, 'reach m')
      num(uf, sea.surf, 'length', 2, 80, 0.5, 'length m')
      num(uf, sea.surf, 'period', 2, 20, 0.1, 'period s')
      num(uf, sea.surf, 'height', 0, 4, 0.01, 'height m')
      num(uf, sea.surf, 'run', 0, 30, 0.1, 'run up m')
      num(uf, sea.surf, 'keep', 0, 1, 0.01)
      num(uf, sea.surf, 'foam', 0, 2, 0.01)
      colour(uf, sea.surf, 'shallow')
      num(uf, sea.surf, 'clear', 0, 1, 0.01, 'shallow alpha')
    }

    folder.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify(sea, null, 2)) }, 'copy').name('copy ocean3d JSON')
    // The starting numbers written into the copy key by key, so every slider keeps its object.
    const into = (to: any, from: any) => {
      for (const [k, v] of Object.entries(from)) {
        if (v && typeof v === 'object') into(to[k], v)
        else to[k] = v
      }
    }
    folder.add({ reset: () => {
      into(sea, fileSea)
      for (const c of folder!.controllersRecursive()) c.updateDisplay()
      apply()
    } }, 'reset').name('reset to the file')
    return folder
  }
  // The time the sea is held at, or undefined: the page pins its truth's ocean3d row to it.
  return Object.assign(frame, { held: () => (timing.held ? timing.t : undefined) })
}
