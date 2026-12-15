// chasecamera3d's mod for guns3d (`addons/scenemanager`'s mods), the server's. chasecamera3d's camera sits on the
// holder's own fields, `pos`, `lift` and `look { yaw, pitch, dist, side? }` (`chasecamera3d.plugin.ts`), so what the
// player sees through it is worked out here from the same fields. Named in `world.guns3d.mods.behaviors`,
// `behaviors()` delivers:
//   eye   aim: `{}`: the round goes from where chasecamera3d puts the eye, along the way it looks: through the
//         middle of the screen, where a reticle there stands. The pivot is `pos` raised by `lift` and moved `side`
//         metres right of the way `yaw` looks, (−cos yaw, 0, sin yaw); the eye is the pivot plus `dist` times
//         (−sin yaw·cos pitch, sin pitch, −cos yaw·cos pitch); the way is from the eye to the pivot.
//   kick  after: `{ up, across, back }`, radians: each round lifts the view `up` (the look's pitch less it, so it
//         looks higher) and turns it a roll of ±`across`, one of the scene's die; the lift is kept on the gun's
//         `kick`, 0 as the gun is armed, and `back` radians a second of it are given back, to the pitch the round took
//         it from and no further, so a burst climbs and the view settles once it stops.
import * as math from '#plugins/math/math.sim.ts'
import type { Behavior, Ctx, Line } from '#plugins/guns3d/guns3d.sim.ts'

const eye: Behavior = {
  line(c: Ctx): Line {
    const d = c.me.data
    const { yaw, pitch, dist } = d.look
    const side = d.look.side ?? 0
    const sy = math.sin(yaw), cy = math.cos(yaw), sp = math.sin(pitch), cp = math.cos(pitch)
    const pivot = [d.pos[0] - cy * side, d.pos[1] + d.lift, d.pos[2] + sy * side]
    const from = [pivot[0] - sy * cp * dist, pivot[1] + sp * dist, pivot[2] - cy * cp * dist]
    return { from, dir: [sy * cp, -sp, cy * cp] }
  },
}

const kick: Behavior = {
  arm(c: Ctx) {
    c.set({ kick: 0 })
  },
  shot(c: Ctx) {
    const d = c.me.data
    const across = (c.w.die() * 2 - 1) * c.numbers.across
    d.look = { ...d.look, pitch: d.look.pitch - c.numbers.up, yaw: d.look.yaw + across }
    c.set({ kick: c.gun.kick + c.numbers.up })
  },
  settle(c: Ctx, dt: number) {
    const kicked = c.gun.kick
    if (!(kicked > 0)) return
    const back = Math.min(kicked, c.numbers.back * dt)
    const d = c.me.data
    d.look = { ...d.look, pitch: d.look.pitch + back }
    c.set({ kick: kicked - back })
  },
}

export const behaviors = () => ({ eye, kick })
