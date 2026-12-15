// bugs3d's panel, on a game's dev page. A dev page lays `blind` into every scene before the boot, hands the panel its
// lil-gui panel once, and the page's plugins every frame:
//
//   import { panel as bugs3dPanel, blind as bugs3dBlind } from '#plugins/bugs3d/bugs3d.panel.ts'
//   bugs3dBlind(scene)              // each scene, before the boot
//   const bugs = bugs3dPanel(gui)
//   // each frame
//   bugs(page.client?.plugins)
//
// The `bugs3d` folder holds:
//   walk shapes  the walk shapes the world3d build delivered: the `shapes` of every file the scene's
//                `world.shapes3d.mods.shapes` hands shapes3d (world3d's `shapes`, `world3d.shapes3d.ts`), 0 with none
//   blind        the scene's `world.bugs3d.blind`: ticked, the bugs evaluate no shapes3d shapes (`bugs3d.sim.ts`).
//                Flipping it sets `?blind=1` or `?blind=0` on the page's address and loads the page again, since a
//                swarm asks its `solids` once, when its passes are made.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'

// The page's address key `blind` reloads the page with.
export const BLIND = 'blind'

// `?blind=1` or `?blind=0` laid into `scene` as its `world.bugs3d.blind`, before the page boots it. A scene with no
// `world.bugs3d`, or an address with neither, is left as it is.
export function blind(scene: { world?: Record<string, any> }) {
  const v = new URLSearchParams(location.search).get(BLIND)
  if (v === null || !scene.world?.bugs3d) return
  scene.world.bugs3d = { ...scene.world.bugs3d, blind: v === '1' }
}

export function panel(gui: GUI) {
  const folder = gui.addFolder('bugs3d')
  const shown = { shapes: 0, blind: false }
  folder.add(shown, 'shapes').name('walk shapes').listen().disable()
  const box = folder.add(shown, 'blind').onChange((v: boolean) => {
    const url = new URL(location.href)
    url.searchParams.set(BLIND, v ? '1' : '0')
    location.href = url.href
  })
  let world: Record<string, any> | undefined

  return (plugins: Plugins | undefined) => {
    const w = plugins?.wire.scene.world
    if (!w?.bugs3d || w === world) return
    const files = modsOf<(world: Record<string, any>) => string[]>(w, 'shapes3d', 'shapes').flatMap(f => f(w))
    shown.shapes = files.reduce((n, name) => n + (json(plugins!.wire, name) as { shapes: unknown[] }).shapes.length, 0)
    world = w
    shown.blind = w.bugs3d.blind
    box.updateDisplay()
  }
}
