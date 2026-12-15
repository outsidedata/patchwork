// particle3d's mod for guns3d (`addons/scenemanager`'s mods), the page's. Named in `world.guns3d.mods.behaviors`,
// `behaviors()` delivers a gun's look words, each throwing an effect of the scene's effects file through particle3d's
// `emit` for each round, once guns3d has the gun standing where it is drawn:
//   flash    `{ effect }`: thrown at the gun's `muzzle` point along the way the muzzle points (the item's own −z, the
//            kit's toward-the-muzzle): the flash and its lamp. A lamp shines as long as its effect's particles fly,
//            so the flash effect holds only what lasts as long as the flash.
//   smoke    `{ effect }`: thrown as the flash is: the smoke that leaves the barrel and hangs.
//   tracer   `{ effect, every }`: every `every`th round (its id a whole multiple of it), the effect carried from the
//            muzzle to where the round's line ends at the speed of the gun's flight word (its `speed`, m/s), so its
//            particles draw the round's path. A flight word with no `speed` throws, naming it.
//   impact   `{ <what>: effect }`: thrown where the round's line ends, along the face it met's normal, by what it met
//            (hitscan3d's `what`: `ground`, `solid`, `body`); a round that met nothing throws none, and one that met
//            a thing the word names no effect for throws, naming what it met.
// A spent case, a magazine let go and anything else a gun throws at a moment of a move is the move's (`throws` and
// `parts` of `guns3d.moves.ts`), thrown by guns3d itself. Each word throws nothing until particle3d has read its
// effects file, and an effect the file has not throws, naming the word and the effect.
import type { Look, Drawn } from '#plugins/guns3d/guns3d.plugin.ts'
import type { Fired } from '#plugins/guns3d/guns3d.sim.ts'
import type { Spawn } from './particle3d.sim.ts'

// An effect thrown, once the effects file has been read; one it has not throws, naming the word.
function emit(l: Drawn, word: string, effect: string, at: number[], spawn: Spawn) {
  const p = l.plugins.particle3d
  if (!p) throw new Error(`particle3d: the gun ${l.name}'s look word ${word} throws through particle3d, which this scene does not list`)
  if (typeof effect !== 'string') throw new Error(`particle3d: the gun ${l.name}'s look word ${word} names no effect`)
  if (!p.ready()) return
  if (!p.has(effect)) throw new Error(`particle3d: the gun ${l.name}'s look word ${word} throws the effect ${effect}, which the effects file has not`)
  p.emit(effect, at, spawn)
}

// The muzzle: where it is and the way it points, in the world.
function muzzle(l: Drawn) {
  const T = l.THREE
  const m = l.point('muzzle')
  m.updateWorldMatrix(true, false)
  const at = new T.Vector3().setFromMatrixPosition(m.matrixWorld)
  const dir = new T.Vector3(0, 0, -1).transformDirection(l.object.matrixWorld)
  return { at: at.toArray(), dir: dir.toArray() }
}

export const behaviors = () => {
  const flash: Look = {
    shot(l) {
      const m = muzzle(l)
      emit(l, 'flash', l.numbers.effect, m.at, { dir: m.dir })
    },
  }

  const smoke: Look = {
    shot(l) {
      const m = muzzle(l)
      emit(l, 'smoke', l.numbers.effect, m.at, { dir: m.dir })
    },
  }

  const tracer: Look = {
    shot(l, f: Fired) {
      if (f.id % l.numbers.every !== 0) return
      const [word] = Object.entries(l.entry.words.flight ?? {})
      const speed = word?.[1]?.speed
      if (typeof speed !== 'number' || !(speed > 0)) throw new Error(`particle3d: the gun ${l.name}'s tracer flies at its flight word's speed, and ${word?.[0]} gives none`)
      const m = muzzle(l)
      emit(l, 'tracer', l.numbers.effect, m.at, { to: f.to, dir: m.dir, fly: speed })
    },
  }

  const impact: Look = {
    shot(l, f: Fired) {
      if (!f.what || !f.normal) return
      const effect = l.numbers[f.what]
      if (effect === undefined) throw new Error(`particle3d: the gun ${l.name}'s impact word names no effect for ${f.what}, which its round met: give it one`)
      emit(l, 'impact', effect, f.to, { dir: f.normal })
    },
  }

  return { flash, smoke, tracer, impact }
}
