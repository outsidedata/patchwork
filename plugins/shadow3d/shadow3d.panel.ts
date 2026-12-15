// shadow3d's panel: the sun's shadows tuned live on a game's dev page. A dev page hands it its lil-gui panel once, and
// the page's plugins every frame:
//
//   import { panel as shadowPanel } from '#plugins/shadow3d/shadow3d.panel.ts'
//   const shadow = shadowPanel(gui)
//   // each frame
//   const folder = shadow(page.client?.plugins)
//
// The `shadow3d` folder holds `shadows`, a checkbox for shadow3d's own debug switch (`plugins.shadow3d.on`), ticked at
// the start; `show boxes`, every part's box drawn as a yellow wire (`plugins.shadow3d.box`); a folder for each part the
// scene gives, holding `drawn`, how many times the part has been drawn (`plugins.shadow3d.parts()`), read each frame,
// and each of its numbers but its square, written straight into the page's copy of the scene's `world.shadow3d`, which
// shadow3d reads every frame; and `copy shadow3d JSON`, which puts the block on the clipboard as JSON. The folder is
// built again for each new client whose scene has `world.shadow3d`, and the folder of the client before it taken away;
// the frame it is built, it is handed back, so the page may place it, and every other frame nothing is. A scene with no
// shadow3d builds nothing.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import { PARTS, type Settings } from './shadow3d.plugin.ts'

// each number's slider: least, most, step
const RANGES: Record<string, [number, number, number]> = {
  half: [0.5, 500, 0.1], near: [0, 50, 0.1], far: [1, 2000, 1], bias: [-0.001, 0.001, 0.000001], normalBias: [0, 0.5, 0.001],
  blend: [0, 50, 0.1], step: [1, 500, 1], turn: [0.001, 0.5, 0.001],
}

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let shown: Plugins | undefined
  const drawn: Record<string, number> = {}
  return (plugins: Plugins | undefined): GUI | undefined => {
    if (!plugins) return
    // each part's count, read each frame into what its `drawn` shows
    const parts = shown === plugins ? plugins.shadow3d?.parts() : undefined
    for (const [name, p] of Object.entries(parts ?? {})) drawn[name] = (p as { times: number }).times
    if (plugins === shown) return
    const b = plugins.wire.scene.world?.shadow3d as Settings | undefined
    if (!b || !plugins.shadow3d) return
    shown = plugins
    folder?.destroy()
    folder = gui.addFolder('shadow3d')
    const switches = { shadows: true, 'show boxes': false }
    plugins.shadow3d.on(true)
    plugins.shadow3d.box(false)
    folder.add(switches, 'shadows').onChange((v: boolean) => plugins.shadow3d.on(v))
    folder.add(switches, 'show boxes').onChange((v: boolean) => plugins.shadow3d.box(v))
    for (const name of PARTS) {
      const part = b.parts[name] as Record<string, number> | undefined
      if (!part) continue
      const sub = folder.addFolder(name)
      drawn[name] = 0
      sub.add(drawn, name).name('drawn').disable().listen()
      for (const key of Object.keys(part)) {
        if (key === 'at' || key === 'texels') continue
        const [lo, hi, step] = RANGES[key]
        sub.add(part, key, lo, hi, step).name(key)
      }
    }
    folder.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify({ shadow3d: b }, null, 2)) }, 'copy').name('copy shadow3d JSON')
    return folder
  }
}
