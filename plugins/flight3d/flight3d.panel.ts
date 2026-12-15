// flight3d's panel: parts of a plane lost and given back on a game's dev page. A dev page hands it its
// lil-gui panel once, and every frame the scene's truth and the id of the plane to break:
//
//   import { panel as damagePanel } from '#plugins/flight3d/flight3d.panel.ts'
//   const damage = damagePanel(gui)
//   // each frame
//   damage(window.__scenes?.get(page.name), heldPlaneId)
//
// The `damage` folder has one box per part of the truth's `world.flight3d.parts`, then one per engine of the held
// plane (`world.flight3d.planes.<type>.engines`: two boxes for a twin, four for a four-engined plane), ticked while that
// part's name is in the plane row's `broken`. A tick adds the name, and the next step flies the plane with
// the part's changes laid on (`damaged` in flight3d.sim.ts). Untick it and the name comes out, and the
// plane flies on its own numbers again. The boxes are written on the truth's row, and a page running ahead
// takes them from the truth. Each box finds the plane's row in the truth it is handed that frame. The folder
// is built again when the parts or the held plane's engines change, and taken away while there is no plane to break.
import type GUI from 'lil-gui'
import type { Flight } from './flight3d.sim.ts'

type Truth = { world: { flight3d?: Flight }; rows: { id: number; data: Record<string, any> }[] }

export function panel(gui: GUI) {
  let folder: GUI | undefined
  let built: unknown[] | undefined
  // the truth and plane of this frame: every box reads and writes the row found in them now, never one
  // kept from when the folder was built
  let now: { truth?: Truth; id?: number | null } = {}
  const row = () => (now.truth && now.id != null ? now.truth.rows.find(r => r.id === now.id) : undefined)
  return (truth: Truth | undefined, id: number | null | undefined): void => {
    now = { truth, id }
    const r0 = row(), f = truth?.world.flight3d
    const parts = r0 ? f?.parts : undefined
    const engines = r0 ? f?.planes[r0.data.type]?.engines : undefined
    if (parts === built?.[0] && engines === built?.[1]) return
    folder?.destroy()
    folder = undefined
    built = [parts, engines]
    if (!parts) return
    folder = gui.addFolder('damage')
    for (const name of [...Object.keys(parts), ...(engines ?? []).map(e => e.name)]) {
      const box = {
        get [name]() { return ((row()?.data.broken ?? []) as string[]).includes(name) },
        set [name](on: boolean) {
          const r = row()
          if (!r) return
          const rest = (r.data.broken as string[]).filter(n => n !== name)
          r.data.broken = on ? [...rest, name] : rest
        },
      }
      folder.add(box, name).listen()
    }
  }
}
