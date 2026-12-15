// box3dvehicle's mod for imprint3d (`addons/scenemanager`'s mods). A scene with
// `world.imprint3d.mods: { behaviors: ['box3dvehicle'] }` has the soft ground pressed by every `hyperbox`
// gpgpu3d holds for it, which are every car's body and wheels (`box3dvehicle.gpgpu3d.ts`), so a car's wheels
// leave ruts behind it.
//
// `behaviors()` delivers `hyperbox` (imprint3d's Press). A box turned any way: its underside over a ground
// point is where the upright line through the point first enters it from below, the box taken half a cell
// wider across and along, since a point stands for the cell round it.
import type { Press } from '#plugins/imprint3d/imprint3d.sim.ts'
import type { Hyperbox } from './box3dvehicle.gpgpu3d.ts'
import { turn } from './box3dvehicle.sim.ts'

const hyperbox: Press = {
  span: (h: Hyperbox) => ({ at: h.at, reach: Math.hypot(h.half[0], h.half[1], h.half[2]) }),
  under(h: Hyperbox, x, z, { cell }) {
    // the line (x, t, z) in the box's own frame: o + t·d
    const back: [number, number, number, number] = [-h.rot[0], -h.rot[1], -h.rot[2], h.rot[3]]
    const o = turn(back, [x - h.at[0], -h.at[1], z - h.at[2]]), d = turn(back, [0, 1, 0])
    const half = [h.half[0] + cell / 2, h.half[1], h.half[2] + cell / 2]
    let tin = -Infinity, tout = Infinity
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-12) { if (Math.abs(o[k]) > half[k]) return undefined; continue }
      const t1 = (-half[k] - o[k]) / d[k], t2 = (half[k] - o[k]) / d[k]
      tin = Math.max(tin, Math.min(t1, t2))
      tout = Math.min(tout, Math.max(t1, t2))
      if (tin > tout) return undefined
    }
    return tin
  },
}

export const behaviors = () => ({ hyperbox })
