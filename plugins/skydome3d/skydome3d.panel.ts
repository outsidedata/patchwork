// skydome3d's panel: the sky tuned live on a game's dev page. A dev page hands it its lil-gui panel once,
// and every frame the page's plugins and, when the truth is in the tab, the scene's truth:
//
//   import { panel as skyPanel } from '#plugins/skydome3d/skydome3d.panel.ts'
//   const sky = skyPanel(gui)
//   // each frame
//   const folder = sky(page.client?.plugins, window.__scenes?.get(page.name))
//
// The `sky` folder holds, when a truth is handed in, `clock`: the skydome3d row's `t` (as the hour of the
// day), `rate`, `doy`, `lat` and `phase`, set on the truth's row and followed as the clock runs. Then
// `sky look`, every colour and number of `world.skydome3d.look`, and `shadow`, `map` and every number of
// `world.skydome3d.shadow`, each kept in a copy of its own and laid into the page's copy of the scene's
// world as a new object on each change, which skydome3d draws from every frame. `copy skydome3d JSON`
// puts the look and the shadow on the clipboard as JSON. The folder is built again for each new client
// whose scene has `world.skydome3d`, and the folder of the client before it taken away; the frame it is
// built, it is handed back, so the page may place it, and every other frame nothing is. A scene with no
// skydome3d builds nothing.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import type { Look, Shadow } from './skydome3d.plugin.ts'

// Each number of the look, its range and step.
export const LOOK: Partial<Record<keyof Look, [number, number, number]>> = {
  exposure: [0, 4, 0.01], nightOpen: [0, 2, 0.01], sunIntensity: [0, 10, 0.05], moonIntensity: [0, 3, 0.01],
  hemiDay: [0, 3, 0.01], hemiNight: [0, 1, 0.005], stars: [0, 4, 0.01], haze: [0, 0.01, 0.00005], mist: [0, 0.1, 0.0005],
  starSize: [0.01, 0.5, 0.005], twinkle: [0, 1, 0.01], twinkles: [0, 3000, 10], twinkleSpread: [1, 12, 1],
  sunEdge: [0, 1, 0.01], moonEdge: [0, 1, 0.01], moonSize: [0.001, 0.05, 0.0005], radius: [1000, 9000, 50],
  overcast: [0, 1, 0.01], envSun: [0.001, 0.5, 0.001], envMix: [0.001, 0.5, 0.001], envIntensity: [0, 2, 0.01],
}
export const COLOURS: (keyof Look)[] = ['dayZenith', 'dayHorizon', 'nightZenith', 'nightHorizon', 'setZenith', 'setHorizon', 'sunHigh', 'sunLow', 'moon', 'ground']
export const SHADOW: Partial<Record<keyof Shadow, [number, number, number]>> = {
  half: [5, 400, 1], near: [0.1, 50, 0.1], far: [100, 6000, 10], bias: [-0.001, 0.001, 0.000005], normalBias: [0, 0.5, 0.005],
}
export const MAPS = [512, 1024, 2048, 4096]

type Truth = { rows: { kind: string; data: Record<string, number> }[] }

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let shown: Plugins | undefined
  return (plugins: Plugins | undefined, truth?: Truth): GUI | undefined => {
    if (!plugins || plugins === shown) return
    const world = plugins.wire.scene.world as { skydome3d?: { day: number; look: Look; shadow: Shadow } } | undefined
    if (!world?.skydome3d || !plugins.skydome3d) return
    shown = plugins
    folder?.destroy()
    folder = gui.addFolder('sky')
    const block = world.skydome3d

    const row = truth?.rows.find(r => r.kind === 'skydome3d')
    if (row) {
      const day = block.day
      const sky = row.data
      const at = {
        get hour() { return (sky.t / day) * 24 }, set hour(h: number) { sky.t = (h / 24) * day },
        get rate() { return sky.rate }, set rate(v: number) { sky.rate = v },
        get doy() { return sky.doy }, set doy(v: number) { sky.doy = v },
        get lat() { return sky.lat }, set lat(v: number) { sky.lat = v },
        get phase() { return sky.phase }, set phase(v: number) { sky.phase = v },
      }
      const clock = folder.addFolder('clock')
      clock.add(at, 'hour', 0, 24, 0.01).name('hour of the day').listen()
      clock.add(at, 'rate', 0, 1, 0.01).name('clock rate').listen()
      clock.add(at, 'doy', 1, 365, 1).name('day of the year').listen()
      clock.add(at, 'lat', -90, 90, 0.5).name('latitude').listen()
      clock.add(at, 'phase', 0, 0.999, 0.001).name('moon phase').listen()
    }

    const look = structuredClone(block.look)
    const setLook = () => { block.look = structuredClone(look) }
    const lf = folder.addFolder('sky look')
    lf.close()
    for (const key of COLOURS) if (key in look) lf.addColor(look, key).onChange(setLook)
    for (const [key, [lo, hi, step]] of Object.entries(LOOK)) if (key in look) lf.add(look, key as keyof Look, lo, hi, step).onChange(setLook)
    if (look.sunShrink) {
      lf.add(look.sunShrink, 0, -0.5, 1, 0.01).name('sunShrink lo').onChange(setLook)
      lf.add(look.sunShrink, 1, -0.5, 1, 0.01).name('sunShrink hi').onChange(setLook)
    }

    const shadow = structuredClone(block.shadow)
    const setShadow = () => { block.shadow = structuredClone(shadow) }
    const sf = folder.addFolder('shadow')
    sf.close()
    sf.add(shadow, 'map', MAPS).name('map (texels)').onChange(setShadow)
    for (const [key, [lo, hi, step]] of Object.entries(SHADOW)) if (key in shadow) sf.add(shadow, key as keyof Shadow, lo, hi, step).onChange(setShadow)

    folder.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify({ skydome3d: { look, shadow } }, null, 2)) }, 'copy').name('copy skydome3d JSON')
    return folder
  }
}
