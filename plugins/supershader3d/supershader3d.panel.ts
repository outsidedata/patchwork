// supershader3d's panel: its debug look, on a game's dev page. A dev page hands it its lil-gui panel once, and the
// page's plugins every frame:
//
//   import { panel as supershaderPanel } from '#plugins/supershader3d/supershader3d.panel.ts'
//   const supershader = supershaderPanel(gui)
//   // each frame, before page.frame
//   const folder = supershader(page.client?.plugins)
//
// The `supershader3d` folder holds one checkbox, `lookDebug`, written to `uniforms.lookDebug` every frame, so a scene
// entered later is drawn the same: ticked, every surface supershader3d made is drawn in the scene's
// `world.supershader3d.debug` (The debug look, in the README). The folder is built again for each new client whose
// scene has supershader3d's looks, and the folder of the client before it taken away; the frame it is built, it is
// handed back, so the page may place it, and every other frame nothing is.
//
// Beside it, a checkbox for each of the three calls, `solid`, `relief` and `seeThrough`: unticked, every material of
// that call in render3d's scene (each named `supershader3d <call>` when it is built, a lightmapped place's copies too)
// has its `visible` set false every frame, so three skips it, in the camera's draw and in the shadows', and what that
// call costs is seen by the frame rate.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'

export function panel(gui: GUI) {
  const debug = { lookDebug: false }
  const calls = { solid: true, relief: true, seeThrough: true }
  let folder: GUI | undefined
  let shown: Plugins | undefined
  return (plugins: Plugins | undefined): GUI | undefined => {
    const u = plugins?.supershader3d?.uniforms
    if (!u?.lookDebug) return
    u.lookDebug.value = debug.lookDebug ? 1 : 0
    plugins!.render3d?.scene?.traverse((o: any) => {
      for (const m of [o.material ?? []].flat()) {
        const call = typeof m.name === 'string' && m.name.startsWith('supershader3d ') ? m.name.slice(14) : undefined
        if (call && call in calls) m.visible = calls[call as keyof typeof calls]
      }
    })
    if (plugins === shown) return
    shown = plugins
    folder?.destroy()
    folder = gui.addFolder('supershader3d')
    folder.add(debug, 'lookDebug')
    for (const call of Object.keys(calls) as (keyof typeof calls)[]) folder.add(calls, call).name(`draw ${call}`)
    return folder
  }
}
