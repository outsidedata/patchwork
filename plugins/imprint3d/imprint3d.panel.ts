// imprint3d's panel: every number of `world.imprint3d`, tuned live on a game's dev page. A dev page hands it its
// lil-gui panel once, and the page's plugins every frame:
//
//   import { panel as imprintPanel } from '#plugins/imprint3d/imprint3d.panel.ts'
//   const imprint = imprintPanel(gui)
//   // each frame
//   imprint(page.client?.plugins)
//
// It edits the page's copy of `world.imprint3d`, which imprint3d compares each frame, making its maps and its list again
// whenever it differs. How soft each ground is, how deep and how fast it fills in, is the land's (terrain3d's layers).
// The `imprint` folder is built again for each new client whose scene has imprint3d, and the folder of the client before
// it taken away; the frame it is built it is handed back, so the page may place it, and every other frame nothing is.
// Its copy button puts the numbers on the clipboard as JSON.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import type { Numbers } from './imprint3d.sim.ts'

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let shown: Plugins | undefined
  return (plugins: Plugins | undefined): GUI | undefined => {
    if (!plugins || plugins === shown) return
    const n = plugins.wire.scene.world?.imprint3d as Numbers | undefined
    if (!n) return
    shown = plugins
    folder?.destroy()
    folder = gui.addFolder('imprint')
    n.maps.forEach((m, k) => {
      const f = folder!.addFolder(`map ${k}`)
      f.add(m, 'reach', 2, 128, 1).name('reach (m)')
      f.add(m, 'cell', 0.005, 0.2, 0.0025).name('texel (m)')
      f.add(m, 'fade', 0.5, 32, 0.5).name('fade (m)')
    })
    folder.add(n, 'moves', 1, 64, 1).name('ground moved to (m)')
    folder.add(n, 'most', 100, 50000, 100).name('prints kept')
    folder.add(n, 'still', 0.05, 3, 0.05).name('planted under (m/s)')
    folder.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify({ imprint3d: n }, null, 2)) }, 'copy').name('copy JSON')
    return folder
  }
}
