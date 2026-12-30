// postprocess3d's panel: a scene's effects turned on and off and tuned live on a game's dev page. A dev
// page hands it its lil-gui panel once, and the page's plugins every frame:
//
//   import { panel as effectsPanel } from '#plugins/postprocess3d/postprocess3d.panel.ts'
//   const effects = effectsPanel(gui)
//   // each frame
//   effects(page.client?.plugins)
//
// The `postprocess3d` folder has a folder for each effect of the scene's list: `on`, and a slider for each
// number its word gives one, but a number the scene leaves out. `copy effects JSON` puts the list as it now
// stands on the clipboard. The folder is built again for each new client whose scene lists effects, and the
// folder of the client before it taken away.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let shown: Plugins | undefined
  return (plugins: Plugins | undefined) => {
    const post = plugins?.postprocess3d
    if (!post || plugins === shown || !post.words().length) return
    shown = plugins
    folder?.destroy()
    folder = gui.addFolder('postprocess3d')
    for (const word of post.words()) {
      const effect = post.effect(word)
      const f = folder.addFolder(word)
      f.add(effect, 'on').listen()
      for (const [k, [least, most, step]] of Object.entries(post.slides(word) as Record<string, [number, number, number]>)) {
        if (effect[k] !== undefined) f.add(effect, k, least, most, step).listen()
      }
    }
    const list = () => post.words().map((word: string) => {
      const { on, ...numbers } = post.effect(word)
      return { on, [word]: numbers }
    })
    folder.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify(list(), null, 2)) }, 'copy').name('copy effects JSON')
  }
}
