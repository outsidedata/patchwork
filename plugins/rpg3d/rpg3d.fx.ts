// The particle3d effects a body of the game throws from its look (`<kind>.client.ts`), which every kind that throws
// one shares: where on the body an effect goes, the way it faces, and whether a row was born while the page played.
//   feet(row)                 the point under the body, its `pos`
//   facing(yaw)               the way a body of that yaw faces, along the ground: [sin yaw, 0, cos yaw]
//   toward(from, to)          the way along the ground from one point to another, or [0, 0, 1] when they are one
//   burst(plugins, effect, at, dir)  the effect thrown once at `at` along `dir`, its particles resting at `at`'s height
//   held(plugins, effect, at, dir)   the effect thrown to run until it is stopped, its point moved by whoever holds it
//   stop(fx)                  a held effect's life ended at its age now, its particles living out their lives
//   late(plugins)             called from a look's `setup`: whether the row was born after the first packet any look
//                             of this page's client was set up in, so a body that rises while the page plays is told
//                             from one standing when the page opened. Every look that throws calls it, the seat's own
//                             `player` too, which is born in the scene's first packet.
//   mob()                     the look of a mob that rises and dies (`zombie.client.ts`, `zombie_man.client.ts`), a
//                             fresh one for each row, by its definition's `fx`:
//     rise     the effect thrown at its feet when it is born while the page plays (`late`)
//     risen    `{ by, phase, range, effect }`: thrown in place of `rise` while a row of the kind `by` whose script
//              (`rpg3d.smartai.ts`) is in `phase` stands within `range` metres of it: a servant the Barrow King raised
//     death    the effect thrown at its feet the frame it is `dead`
// Every effect is thrown at the body's feet unless its kind says otherwise; the effects file lays each layer at its
// height off them.
import type { Row } from '#engine/engine.ts'
import type { Actor, Plugins, Wire } from '#engine/browser.ts'
import type { Effect } from '#plugins/particle3d/particle3d.plugin.ts'
import { def } from '#plugins/loader/loader.sim.ts'

export const feet = (row: Row): number[] => [row.data.pos[0], row.data.pos[1], row.data.pos[2]]

export const facing = (yaw: number): number[] => [Math.sin(yaw), 0, Math.cos(yaw)]

export function toward(from: number[], to: number[]): number[] {
  const dx = to[0] - from[0], dz = to[2] - from[2]
  const far = Math.hypot(dx, dz)
  return far > 0 ? [dx / far, 0, dz / far] : [0, 0, 1]
}

export const burst = (plugins: Plugins, effect: string, at: number[], dir: number[]): Effect =>
  plugins.particle3d.emit(effect, at, { dir, floor: at[1] }) as Effect

export const held = (plugins: Plugins, effect: string, at: number[], dir: number[]): Effect =>
  plugins.particle3d.emit(effect, at, { life: Infinity, dir, floor: at[1] }) as Effect

export function stop(fx: Effect | undefined) {
  if (fx) fx.life = fx.age
}

// The packet number of the first row each client's looks saw, by the client's wire.
const firsts = new WeakMap<Wire, number>()

export function late(plugins: Plugins): boolean {
  const first = firsts.get(plugins.wire)
  if (first === undefined) {
    firsts.set(plugins.wire, plugins.wire.n)
    return false
  }
  return plugins.wire.n > first
}

type MobFx = { rise: string; risen: { by: string; phase: number; range: number; effect: string }; death: string }

export function mob(): Actor {
  // whether it was dead the frame before
  let dead = false
  return {
    setup(row, plugins) {
      const fresh = late(plugins)
      dead = row.data.dead
      if (!plugins.particle3d || !fresh || dead) return
      const k: MobFx = def(plugins.wire, row.kind).fx
      const at = feet(row)
      const raised = plugins.wire.rows.some(b =>
        b.kind === k.risen.by && b.data.script?.phase === k.risen.phase && Math.hypot(b.data.pos[0] - at[0], b.data.pos[2] - at[2]) <= k.risen.range)
      burst(plugins, raised ? k.risen.effect : k.rise, at, facing(row.data.yaw))
    },
    tick(row, plugins) {
      if (!plugins.particle3d) return
      if (row.data.dead && !dead) burst(plugins, (def(plugins.wire, row.kind).fx as MobFx).death, feet(row), facing(row.data.yaw))
      dead = row.data.dead
    },
    remove() {},
  }
}
