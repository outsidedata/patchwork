// How bad the flown drone's signal is, worked out here from where the drone is, and handed each frame to postprocess3d, which
// draws the effect `signal` (`drone3d.postprocess3d.ts`) as it is told and knows of no drone. `drone3d.plugin.ts` runs it.
//
// The scene's `world.drone3d.signal`. With none there is no bad signal:
//   on      whether it is drawn.
//   reach   m from the pilot at which the signal is gone.
//   snow    how much of the picture static covers at its worst, 0 to 1.
//   tear    how far a line of the picture slides sideways at its worst, a share of the picture's width.
//   bleed   how far the colour smears off what it is the colour of at its worst, a share of the picture's width.
//   chop    the seconds a picture is held in a break-up at its worst before the next one is let through, give or take half.
//   every   the seconds from one break-up to the next, about: each comes somewhere in its own `every` seconds.
//   spell   the seconds a break-up lasts.
//
// `far` is how far off the pilot the drone is, 0 beside the pilot and 1 from `reach` on. The signal lost is `far` times itself, and in
// the middle of a break-up it is `far`: none beside the pilot, more all the way out, and all of it at `reach`.
//
// The scene lists `postprocess3d` before `drone3d`, and its effect as `{ "on": false, "signal": {} }`, where in the list it is drawn.
import type { Plugins } from '#engine/browser.ts'

export type Signal = { on: boolean; reach: number; snow: number; tear: number; bleed: number; chop: number; every: number; spell: number }

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }

/** How far into a break-up the link is at `t` seconds, 0 outside one and 1 at its middle. */
export function spellAt({ every, spell }: Signal, t: number) {
  const turn = Math.floor(t / every), into = t - turn * every - hash(turn) * Math.max(0, every - spell)
  return into > 0 && into < spell ? Math.sin((Math.PI * into) / spell) : 0
}

/** What the effect is to draw at `t` seconds with the drone `away` metres from its pilot: the signal lost, 0 to 1, and the
 *  seconds a picture is held. */
export function lost(s: Signal, away: number, t: number) {
  const far = Math.min(1, away / s.reach), into = spellAt(s, t)
  return { loss: far * far + (far - far * far) * into, chop: into ? s.chop * far : 0 }
}

/** The effect told what to draw for the drone at `pos`, or, with none, to draw nothing. */
export function send({ postprocess3d, wire }: Plugins, pilot: number[], pos?: number[]) {
  const s = wire.scene.world!.drone3d.signal as Signal | undefined
  if (!s) return
  const effect = postprocess3d.effect('signal')
  if (pos) Object.assign(effect, { snow: s.snow, tear: s.tear, bleed: s.bleed }, lost(s, Math.hypot(...pos.map((v, i) => v - pilot[i])), performance.now() / 1000))
  effect.on = s.on && !!pos
}
