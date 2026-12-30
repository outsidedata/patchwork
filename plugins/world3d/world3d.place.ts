// A place's clips made into what three plays, for world3d's browser half (`world3d.plugin.ts`). Nothing here draws,
// loads or keeps anything: each function is handed what it works on. The place's glb is read and assembled in
// supershader3d's calls by `unpack` and `assemble` (`plugins/supershader3d/supershader3d.glb.ts`), which say how a
// moving thing is skinned and its morph targets laid.
//
// The clips. `played(T, mixer, mesh, unpacked, clips)` makes each clip of the clips file an action on `mixer`, on
// that mesh: a clip of bones made from the glb's animation it names (each channel's keys, linear, onto its bone's
// quaternion or position), a clip of poses made as the morph targets' weights, at each pose's time its target's
// weight 1 and every other 0, so between two poses the two targets blend in a straight line. In a place in pieces it is
// called once for each piece, with that piece's mesh, glb and clips (each thing's `piece`, its glb's number), on the one
// mixer of the group that holds them all.
//
// A clips file of the wrong shape throws, naming what is wrong: a clip naming an animation the glb has not (a glb
// with no skin has none: an animation moves a joint), posing a target the mesh has not, or with neither an animation
// nor poses.
import { warn } from '#addons/warnings/warnings.addon.ts'
import type * as THREE from 'three'
import type { Unpacked } from '#plugins/supershader3d/supershader3d.glb.ts'

// The clips file: each moving thing's clips, as its kind wrote them.
export type Clip = {
  about: string; how: string; start: 'on' | 'off'; loop: boolean; seconds: number
  animation?: string; poses?: { time: number; target: number | null }[]
}
export type Clips = { things: { thing: string; kind: string; piece?: number; clips: Record<string, Clip> }[]; joints?: Joint[] }

// A joint a game may pose with no clip, as the clips file has it: its thing, its bone, `joint` its bone's number among
// the skin's joints, `axis` the way it turns in its bone's own space (three's axes), `range` the degrees from rest it
// may turn, and `couple` (where it has one) the joint whose turn drives it, `ratio` times over. A joint that slides
// (a forklift's carriage up its mast) has `slide`, the way it slides in its bone's parent's space, in place of `axis`,
// and its `range` is metres from rest.
export type Joint = { thing: string; bone: string; joint: number; axis?: number[]; slide?: number[]; range: [number, number]; couple?: { joint: number; ratio: number } }

// A part that grows hair, as the hairs file has it: the hair, its thing, the thing's row among the kit things, the
// part's name and its number in the thing.
export type Grow = { hair: string; thing: string; row: number; part: string; number: number }

// The effects file's spawns: the effect, and its point and way in the world as the place stands at rest; `node`, where
// a bone carries it, the name of the skin's joint node it goes with (`<thing> <bone>`, or the bone of a compound that
// carries the thing).
// `area`, the area its thing stands in (`world3d.areas.ts`), in a place baked with areas.
export type Spawn = { effect: string; at: number[]; dir: number[]; node?: string; area?: number }

// a clip made: its thing's name, its own, whether it plays from the start, whether it loops, its action
export type Played = { thing: string; clip: string; start: boolean; loop: boolean; action: THREE.AnimationAction }

// Each clip of the clips file on `mixer`, its AnimationClip made from the glb's animation it names or from its poses.
// A clip whose animation the glb has not, whose poses name a target the mesh has not, or which has neither, is a
// warning (`addons/warnings`), and is left out.
const skip = (what: string) => warn({ from: 'world3d', what: `${what}, so it is not played`, fix: 'bake the place again' })
export function played(T: typeof THREE, mixer: THREE.AnimationMixer, mesh: THREE.Mesh, { animations }: Unpacked, clips: Clips): Played[] {
  const bones = (mesh as THREE.SkinnedMesh).skeleton?.bones ?? []
  const targets = mesh.morphTargetInfluences?.length ?? 0
  // the mesh as the mixer finds it: its root, or by its id under its root
  const node = mixer.getRoot() === mesh ? '' : mesh.uuid
  const out: Played[] = []
  for (const { thing, clips: own } of clips.things) {
    for (const [name, c] of Object.entries(own)) {
      const where = `the clip ${name} of ${thing}`
      const tracks: THREE.KeyframeTrack[] = []
      if (c.animation !== undefined) {
        const a = animations.find(a => a.name === c.animation)
        if (!a) { skip(`${where} plays the animation ${c.animation}, which the place's glb has not`); continue }
        for (const t of a.tracks) {
          const bone = bones[t.joint].uuid
          if (t.path === 'rotation') tracks.push(new T.QuaternionKeyframeTrack(`${bone}.quaternion`, t.times, t.values))
          else tracks.push(new T.VectorKeyframeTrack(`${bone}.${t.path === 'scale' ? 'scale' : 'position'}`, t.times, t.values))
        }
      } else if (c.poses) {
        // each target the poses name: weight 1 at its poses, 0 at every other, a straight line between
        const times = Float32Array.from(c.poses, p => p.time)
        const used = new Set(c.poses.flatMap(p => (p.target === null ? [] : [p.target])))
        const wrong = [...used].find(i => i < 0 || i >= targets)
        if (wrong !== undefined) { skip(`${where} poses the target ${wrong}, and the place's mesh has ${targets}`); continue }
        for (const i of used) {
          tracks.push(new T.NumberKeyframeTrack(`${node}.morphTargetInfluences[${i}]`, times, Float32Array.from(c.poses, p => (p.target === i ? 1 : 0))))
        }
      } else {
        skip(`${where} has neither an animation nor poses`)
        continue
      }
      const clip = new T.AnimationClip(`${thing} ${name}`, c.seconds, tracks)
      out.push({ thing, clip: name, start: c.start === 'on', loop: c.loop, action: mixer.clipAction(clip) })
    }
  }
  return out
}
