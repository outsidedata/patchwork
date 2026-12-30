// render3d's panel: the pixel ratio and the tone mapping, on a game's dev page. A dev page hands it its lil-gui panel once, and the page's
// plugins every frame:
//
//   import { panel as render3dPanel } from '#plugins/render3d/render3d.panel.ts'
//   const render3d = render3dPanel(gui)
//   // each frame, after page.frame
//   const folder = render3d(page.client?.plugins)
//
// The `render3d` folder holds one slider, `pixel ratio`, from 0.5 to 4: the pixels drawn per canvas pixel, read back
// from the renderer every frame and set through render3d's `ratio`, so the scene draws that many from the next frame
// on, and a dropdown, `tone mapping`: `none`, `aces` or `neutral`, drawn from the next frame on. Under them, `slots`: a button, `count`, that reads render3d's `slots()` and writes, for each dressed material that
// has compiled, its name, how many of the card's texture slots its fragment shader takes, and each plugin's samplers
// (`lights3d 2: uLights3dTables, uLights3dAtlas`), the fullest material first. The folder is built again for each new client whose scene has render3d, and the folder of the client before it
// taken away; the frame it is built, it is handed back, so the page may place it, and every other frame nothing is.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let last: Plugins | undefined
  return (plugins: Plugins | undefined): GUI | undefined => {
    const r3 = plugins?.render3d
    if (!r3?.renderer || plugins === last) return
    last = plugins
    folder?.destroy()
    folder = gui.addFolder('render3d')
    folder.add({ get ratio() { return r3.renderer.getPixelRatio() }, set ratio(v: number) { r3.ratio(v) } }, 'ratio', 0.5, 4, 0.25).name('pixel ratio').listen()
    const { NoToneMapping, ACESFilmicToneMapping, NeutralToneMapping } = r3.THREE
    folder.add(r3.renderer, 'toneMapping', { none: NoToneMapping, aces: ACESFilmicToneMapping, neutral: NeutralToneMapping }).name('tone mapping')
    const slots = folder.addFolder('slots')
    const shown: { destroy(): void }[] = []
    slots.add({ count() {
      for (const c of shown.splice(0)) c.destroy()
      const { limit, materials } = r3.slots()
      for (const m of [...materials].sort((a: { total: number }, b: { total: number }) => b.total - a.total)) {
        const text = Object.entries(m.by as Record<string, string[]>).map(([key, names]) => `${key} ${names.length}: ${names.join(', ')}`).join(' | ')
        shown.push(slots.add({ text }, 'text').name(`${m.name} ${m.total}/${limit}`).disable())
      }
    } }, 'count')
    return folder
  }
}
