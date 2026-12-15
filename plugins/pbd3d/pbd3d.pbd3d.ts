// pbd3d's own mod for itself: the word `grain`, a loose material's contacts (Macklin et al. 2014, section 6).
// A scene that names `pbd3d` in `world.pbd3d.mods.behaviors` has it.
//
//   grain  `{ still, sliding, cohesion, reach }`: `still` the static friction, the most slide held back
//          entirely, as a share of how far the two overlap; `sliding` the kinetic friction, the slide
//          held back once it passes that; `cohesion` 0 to 1, the share of a gap within `reach` metres
//          closed each round, which makes mud and snow stick; dry dirt is 0. Two grains of two materials
//          meet with the mean of their numbers.
import type { Behavior } from './pbd3d.sim.ts'

const fields: [string, string, (v: number) => boolean][] = [
  ['still', 'the static friction, 0 or more', v => v >= 0],
  ['sliding', 'the kinetic friction, 0 or more', v => v >= 0],
  ['cohesion', 'the share of a gap closed each round, from 0 to 1', v => v >= 0 && v <= 1],
  ['reach', 'metres apart within which grains stick, 0 or more', v => v >= 0],
]

const grain: Behavior = {
  check(data, what) {
    for (const [k, says, ok] of fields) {
      const v = data[k]
      if (typeof v !== 'number' || !Number.isFinite(v) || !ok(v)) throw new Error(`${what}.${k} is ${JSON.stringify(v)}, and it is ${says}`)
    }
    for (const k of Object.keys(data)) if (!fields.some(f => f[0] === k)) throw new Error(`${what} has ${k}, which it does not know: it knows ${fields.map(f => f[0]).join(', ')}`)
  },
  size: 4,
  pack: d => [d.still, d.sliding, d.cohesion, d.reach],
  glsl: /* glsl */ `
vec3 grainContact(int m, int o, vec3 n, float gap, vec3 slip, float share) {
  float still = 0.5 * (pdParam(m, 0) + pdParam(o, 0)), sliding = 0.5 * (pdParam(m, 1) + pdParam(o, 1));
  float cohesion = 0.5 * (pdParam(m, 2) + pdParam(o, 2)), reach = 0.5 * (pdParam(m, 3) + pdParam(o, 3));
  if (gap >= 0.0) return gap < reach ? -n * gap * cohesion * share : vec3(0.0);
  float d = -gap;
  vec3 move = n * d * share;
  vec3 t = slip - dot(slip, n) * n;
  float tl = length(t);
  if (tl > 1e-9) move -= (tl < still * d ? t : t * min(sliding * d / tl, 1.0)) * share;
  return move;
}
`,
}

export const behaviors = () => ({ grain })
