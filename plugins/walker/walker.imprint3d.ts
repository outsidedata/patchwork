// walker's mod for imprint3d (`addons/scenemanager`'s mods). A scene with
// `world.imprint3d.mods: { behaviors: ['walker'] }` has the soft ground pressed by every `cylinder` gpgpu3d
// holds for it, which are every walking body (`walker.gpgpu3d.ts`).
//
// `behaviors()` delivers `cylinder` (imprint3d's Press). An upright cylinder's underside is its foot, `pos`, over
// every ground point within its radius, or half a cell where that is more.
import type { Press } from '#plugins/imprint3d/imprint3d.sim.ts'

type Cylinder = { pos: number[]; radius: number; height: number }

const cylinder: Press = {
  span: (c: Cylinder) => ({ at: c.pos, reach: c.radius }),
  under: (c: Cylinder, x, z, { cell }) => (Math.hypot(x - c.pos[0], z - c.pos[2]) <= Math.max(c.radius, cell / 2) ? c.pos[1] : undefined),
}

export const behaviors = () => ({ cylinder })
