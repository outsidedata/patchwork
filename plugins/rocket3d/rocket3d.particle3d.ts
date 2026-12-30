// rocket3d's mod for particle3d (`addons/scenemanager`'s mods), the page's: every engine's exhaust. A scene with
// `world.particle3d.mods: { sources: ['rocket3d'] }` throws one from every engine in every rocket's list, with nothing more
// written for it. Its effects file lists `/plugins/rocket3d/rocket3d.effects.json` under `files`.
//
// `sources(plugins)` is asked once a frame, and hands back for each engine of each rocket the effect `rocket3d/exhaust`, a long
// flame and smoke that spreads along the ground and trails behind, at the mouth of its nozzle and the way the nozzle points
// (`nozzleOf`). Its drivers:
//   throttle  how open the engine is (`burning`), 0 until the rocket is launched and once its fuel is gone: at 0 nothing is
//             thrown
//   speed     m/s, the rocket's
//   bell      m, how wide the engine's mouth is: the flame and the smoke are as big as it
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import type { Source } from '#plugins/particle3d/particle3d.plugin.ts'
import { burning, derivedOf, nozzleOf, rotate, type Flying, type Rockets } from './rocket3d.sim.ts'

export function sources(plugins: Plugins): Source[] {
  const R = plugins.wire.scene.world!.rocket3d as Rockets, out: Source[] = []
  for (const row of plugins.wire.rows as Row[]) {
    if (!R.kinds.includes(row.kind)) continue
    const p = row.data as Flying, speed = Math.hypot(...p.vel)
    for (const e of derivedOf(R, p.type).engines) {
      const { dir } = nozzleOf(e, p.steer), [x, y, z] = e.at
      const mouth = dir.map((v, i) => [x, y, z + e.pivot][i] + v * (e.rear - e.pivot))
      out.push({
        key: `${row.id}:${e.index}`, on: 'engine', of: p.type, effect: 'rocket3d/exhaust', floor: p.ground,
        at: rotate(p.rot, mouth).map((v, i) => v + p.pos[i]), dir: rotate(p.rot, dir), drivers: { throttle: burning(p, e), speed, bell: e.bell },
      })
    }
  }
  return out
}
