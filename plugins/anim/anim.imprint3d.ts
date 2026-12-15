// anim's mod for imprint3d (`addons/scenemanager`'s mods). A scene with
// `world.imprint3d.mods: { behaviors: ['anim'] }` has the soft ground pressed by every `capsule` gpgpu3d holds
// for it, which are the capsules and balls of the bodies anim, motion3d and puppet3d hand it
// (`anim.gpgpu3d.ts`, `motion3d.gpgpu3d.ts`, `puppet3d.gpgpu3d.ts`), so a foot leaves its print.
//
// `behaviors()` delivers `capsule` (imprint3d's Press). A capsule's underside over a ground point is the lowest
// point of it on the upright line through the point: along its bone from `a` to `b`, the lowest of its
// middle's height less how far its ball reaches down there, over every place on the bone whose ball the line
// passes through. A point stands for the cell round it, so the line is taken half a cell nearer the bone.
import type { Press } from '#plugins/imprint3d/imprint3d.sim.ts'
import type { Held } from './anim.gpgpu3d.ts'

const capsule: Press = {
  span: (c: Held) => ({ at: [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2, (c.a[2] + c.b[2]) / 2], reach: Math.hypot(c.b[0] - c.a[0], c.b[2] - c.a[2]) / 2 + c.radius }),
  under(c: Held, x, z, { cell }) {
    // across the ground from the line to the bone at u: e + u·f, and how far it is once half a cell nearer
    const ex = c.a[0] - x, ez = c.a[2] - z, fx = c.b[0] - c.a[0], fz = c.b[2] - c.a[2]
    const away = (u: number) => Math.max(0, Math.hypot(ex + u * fx, ez + u * fz) - cell / 2)
    // the places on the bone [lo, hi] whose ball the line passes through, where `away` is within the radius
    const A = fx * fx + fz * fz, B = 2 * (ex * fx + ez * fz), r = c.radius + cell / 2, C = ex * ex + ez * ez - r * r
    let lo = 0, hi = 1
    if (A < 1e-12) { if (C > 0) return undefined }
    else {
      const disc = B * B - 4 * A * C
      if (disc < 0) return undefined
      const s = Math.sqrt(disc)
      lo = Math.max(0, (-B - s) / (2 * A)); hi = Math.min(1, (-B + s) / (2 * A))
      if (lo > hi) return undefined
    }
    // the underside along the bone, a convex function of u: its least found by thirds
    const at = (u: number) => c.a[1] + u * (c.b[1] - c.a[1]) - Math.sqrt(Math.max(0, c.radius * c.radius - away(u) ** 2))
    for (let k = 0; k < 60; k++) {
      const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3
      if (at(m1) < at(m2)) hi = m2
      else lo = m1
    }
    return at((lo + hi) / 2)
  },
}

export const behaviors = () => ({ capsule })
