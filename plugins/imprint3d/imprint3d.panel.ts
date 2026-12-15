// imprint3d's panel: every number of the grounds file, tuned live on a game's dev page. A dev page hands it its
// lil-gui panel once, and the page's plugins every frame:
//
//   import { panel as imprintPanel } from '#plugins/imprint3d/imprint3d.panel.ts'
//   const imprint = imprintPanel(gui)
//   // each frame
//   const folder = imprint(page.client?.plugins)
//
// It edits the loader's one copy of the grounds file `world.imprint3d.grounds` names, which imprint3d compares
// each frame and makes again whenever it differs: the reach, its fade, how far apart the shares are read and the
// fill's budget, and for each ground where it lies (its rules), how deep, how soft and how fast it fills back in.
// The `imprint` folder is built again for each new client whose scene has imprint3d, and the folder of the
// client before it taken away; the frame it is built, it is handed back, so the page may place it, and every
// other frame nothing is. Its copy button puts the whole file on the clipboard as JSON, under the file's path in
// the repo.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import type { Imprint3d } from './imprint3d.sim.ts'

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let shown: Plugins | undefined
  return (plugins: Plugins | undefined): GUI | undefined => {
    if (!plugins || plugins === shown) return
    const world = plugins.wire.scene.world
    if (!world) return
    const name = world.imprint3d?.grounds as string | undefined
    const g = name && (plugins.loader?.get(name) as Imprint3d | undefined)
    if (!g) return
    shown = plugins
    folder?.destroy()
    folder = gui.addFolder('imprint')
    const top = folder.addFolder('window')
    top.add(g, 'reach', 2, 64, 0.5).name('reach (m)')
    top.add(g, 'fade', 0.5, 32, 0.5).name('fade (m)')
    top.add(g, 'share', 0.0625, 4, 0.0625).name('share read every (m)')
    top.add(g, 'budget', 0.5, 16, 0.5).name('fill budget (ms)')
    for (const [groundName, x] of Object.entries(g.grounds)) {
      const f = folder.addFolder(groundName)
      for (const r of x.rules) {
        f.add(r, 'lo', -100, 100, 0.01).name(`${r.q} lo`)
        f.add(r, 'hi', -100, 100, 0.01).name(`${r.q} hi`)
      }
      f.add(x, 'depth', 0.005, 1, 0.005).name('depth (m)')
      f.add(x, 'soft', 0, 6, 1).name('soft (points)')
      f.add(x, 'recover', 1, 1200, 1).name('recover (s)')
    }
    const path = (world.loader as { assets: Record<string, { url: string }> }).assets[name].url.slice(1)
    folder.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify({ [path]: g }, null, 2)) }, 'copy').name('copy grounds JSON')
    return folder
  }
}
