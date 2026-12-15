// grass3d's panel: every number and colour of the grasses file, tuned live on a game's dev page. A dev
// page hands it its lil-gui panel once, and the page's plugins every frame:
//
//   import { panel as grassPanel } from '#plugins/grass3d/grass3d.panel.ts'
//   const grass = grassPanel(gui)
//   // each frame
//   const folder = grass(page.client?.plugins)
//
// It edits the loader's one copy of the grasses file `world.grass3d.grasses` names, which grass3d compares
// each frame and grows again whenever it differs: the wind, the gusts, the bend and the trampling, and for
// each grass where it grows (its rules), how many blades and how far (density, reach, fade, tile,
// widening, segments, chunks), each blade's size, lean and colours, and every number of its program's
// nodes. The `grass` folder is built again for each new client whose scene has grass, and the folder of
// the client before it taken away; the frame it is built, it is handed back, so the page may place it
// (mech puts it first and closes the rest), and every other frame nothing is. Its copy button puts the
// whole file on the clipboard as JSON, under the file's path in the repo.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import type { Grass3d } from './grass3d.sim.ts'

// Each number a program's node may hold: its least, its most and its step; any other number 0 to 10.
const NODE: Record<string, [number, number, number]> = {
  freq: [0.001, 1, 0.001], seed: [0, 100, 1], octaves: [1, 8, 1], lacunarity: [1, 4, 0.05], gain: [0, 1, 0.01],
  inLo: [0, 1, 0.01], inHi: [0, 1, 0.01], outLo: [0, 3, 0.01], outHi: [0, 3, 0.01], value: [0, 3, 0.01], by: [0, 3, 0.01],
}

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let shown: Plugins | undefined
  return (plugins: Plugins | undefined): GUI | undefined => {
    if (!plugins || plugins === shown) return
    const world = plugins.wire.scene.world
    if (!world) return
    const name = world.grass3d?.grasses as string | undefined
    const g = name && (plugins.loader?.get(name) as Grass3d | undefined)
    if (!g) return
    shown = plugins
    folder?.destroy()
    folder = gui.addFolder('grass')
    const top = folder.addFolder('wind and trampling')
    top.add(g.wind, 'toward', 0, 360, 1).name('wind toward (°)')
    top.add(g.wind, 'speed', 0, 20, 0.1).name('wind speed (m/s)')
    top.add(g.gust, 'scale', 1, 100, 0.5).name('gust size (m)')
    top.add(g.gust, 'strength', 0, 1, 0.01).name('gust strength')
    top.add(g.gust, 'flutter', 0, 0.5, 0.005).name('flutter')
    top.add(g.gust, 'rate', 0, 10, 0.05).name('flutter rate (rad/s)')
    top.add(g, 'bend', 0, 0.85, 0.005).name('bend per m/s')
    top.add(g.trample, 'recover', 0.1, 120, 0.5).name('trample recover (s)')
    top.add(g.trample, 'reach', 0, 3, 0.01).name('trample reach (m)')
    top.add(g, 'budget', 0.5, 16, 0.5).name('fill budget (ms)')
    top.close()
    for (const [grassName, x] of Object.entries(g.grasses)) {
      const f = folder.addFolder(grassName)
      const where = f.addFolder('where it grows')
      for (const r of x.rules) {
        where.add(r, 'lo', 0, 1, 0.01).name(`${r.q} lo`)
        where.add(r, 'hi', 0, 1, 0.01).name(`${r.q} hi`)
      }
      const many = f.addFolder('how many, how far')
      many.add(x, 'density', 1, 1000, 1).name('blades a m² near')
      many.add(x, 'full', 1, 40, 0.5).name('full density within (m)')
      many.add(x, 'reach', 5, 400, 1).name('reach past full (m)')
      many.add(x, 'fade', 0, 100, 1).name('fade (m)')
      many.add(x, 'tile', 0.5, 10, 0.5).name('tile (m)')
      many.add(x, 'widen', 0, 2, 0.01).name('widen far')
      many.add(x, 'widest', 1, 20, 0.1).name('widest (×)')
      x.segments.forEach((_, i) => many.add(x.segments, i, 1, 8, 1).name(`segments, level ${i}`))
      many.add(x, 'chunks', 1, 16, 1).name('chunks a side')
      many.add(x, 'shadow', 0, 100, 1).name('casts shadows within (m)')
      const blade = f.addFolder('blade')
      blade.add(x.height, 0, 0.02, 3, 0.01).name('height (m)')
      blade.add(x.height, 1, 0, 1, 0.01).name('height spread')
      blade.add(x.width, 0, 0.005, 0.3, 0.001).name('width (m)')
      blade.add(x.width, 1, 0, 1, 0.01).name('width spread')
      blade.add(x, 'lean', 0, 1, 0.01)
      blade.addColor(x.colours, 'root').name('root colour')
      blade.addColor(x.colours, 'tip').name('tip colour')
      blade.addColor(x.colours, 'dry').name('dry colour')
      blade.add(x.dry, 'amount', 0, 1, 0.01).name('dry amount')
      blade.add(x.dry, 'scale', 0.5, 100, 0.5).name('dry patch size (m)')
      blade.add(x, 'vary', 0, 1, 0.01).name('brightness vary')
      blade.add(x, 'translucency', 0, 1, 0.01)
      blade.add(x, 'roughness', 0, 1, 0.01)
      blade.add(x, 'ao', 0, 1, 0.01).name('root darkening')
      if (x.program) {
        const p = f.addFolder('program')
        for (const node of x.program.nodes as Record<string, unknown>[]) {
          const nf = p.addFolder(`${node.id} (${node.op}${node.kind ? ' ' + node.kind : ''})`)
          for (const [k, v] of Object.entries(node)) if (typeof v === 'number') nf.add(node, k, ...(NODE[k] ?? [0, 10, 0.01]))
        }
      }
    }
    const path = (world.loader as { assets: Record<string, { url: string }> }).assets[name].url.slice(1)
    folder.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify({ [path]: g }, null, 2)) }, 'copy').name('copy grass JSON')
    return folder
  }
}
