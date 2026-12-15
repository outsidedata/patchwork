// decal3d's mod for guns3d (`addons/scenemanager`'s mods), the page's. Named in
// `world.guns3d.mods.behaviors`, `behaviors()` delivers a gun's look word:
//   mark   `{ <what>: look }`: a mark of decal3d's look pressed where each round's line ends, into the face it
//          met, by what it met (hitscan3d's `what`: `ground`, `solid`, `body`). A round that met nothing
//          presses none; one that met a thing the word names no look for presses none either, so a gun marks
//          the walls and not the bodies by naming only `solid` and `ground`.
// It presses nothing until decal3d has read its looks file. A scene that gives a gun the word and lists no
// decal3d throws, naming the gun.
import type { Look as GunLook, Drawn } from '#plugins/guns3d/guns3d.plugin.ts'
import type { Fired } from '#plugins/guns3d/guns3d.sim.ts'

export const behaviors = () => {
  const mark: GunLook = {
    shot(l: Drawn, f: Fired) {
      const d = l.plugins.decal3d
      if (!d) throw new Error(`decal3d: the gun ${l.name}'s look word mark presses through decal3d, which this scene does not list`)
      if (!f.what || !f.normal) return
      const look = l.numbers[f.what]
      if (look === undefined) return
      if (typeof look !== 'string') throw new Error(`decal3d: the gun ${l.name}'s mark word names ${JSON.stringify(look)} for ${f.what}, and it names a look of decal3d's looks file`)
      if (!d.ready()) return
      d.stamp(look, f.to, f.normal)
    },
  }
  return { mark }
}
