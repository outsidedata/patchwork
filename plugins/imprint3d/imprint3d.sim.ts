// imprint3d: soft ground on the land round the camera, snow, sand or mud, that the things standing on it press
// into, and that fills back in, drawn by terrain3d as its own surface, bent by imprint3d (`imprint3d.plugin.ts`,
// The bend). It has no row: no rule reads a print, and every seat draws its own,
// the same ground from the same land. This half is what the browser half (`imprint3d.plugin.ts`) reads: the
// scene's numbers and their check, the window of ground held round the camera, and the arithmetic that reads
// a block of that ground off the land.
//
// `world.imprint3d`:
//   grounds    the name in the scene's `loader` catalogue of the grounds file, a `json` entry with `preload`:
//              every number of the soft ground a scene lays (The grounds file, below), as grass3d's
//              `grasses` names its grasses file
//   mods       land      the page's: `land(plugins)` → `{ ground, version, cell, shown?, prepared?, worker? }`, or
//                         undefined while it has none (`terrain3d.imprint3d.ts`). `ground` answers `height(x, z)`,
//                         `cover(x, z)`, `ramp(rule, x, z)` and `rules(list, what)` (which throws a sentence naming
//                         `what` and a rule it cannot answer); `version` moves when the land does; `cell` is the
//                         metres between the lattice points the land is drawn through, which the soft ground is
//                         laid on and pressed on exactly; `shown` whether the land is on the scene; `prepared`
//                         `[x, z]`, a place the camera is about to jump to; `worker` `{ url, held }`, the module
//                         whose `worker(held)` makes the same ground in a worker. With none named it throws.
//              pressed   the page's, optional, one plugin: `pressed(plugins)` → `{ things() }`, the things that
//                         may press the ground as they were last filled (gpgpu3d's, `gpgpu3d.imprint3d.ts`, the
//                         things `world.gpgpu3d.meets.imprint3d` names; gpgpu3d is listed before imprint3d). With
//                         none named nothing presses the ground.
//              behaviors the page's, optional, any number: `behaviors()` → `{ <word>: Press }`, how a thing of a
//                         word presses the ground (Pressing, below), each laid over the last
//                         (`walker.imprint3d.ts`: `cylinder`, every walking body; `box3dvehicle.imprint3d.ts`:
//                         `hyperbox`, every car's body and wheels; `anim.imprint3d.ts`: `capsule`, every body's
//                         capsules). A thing of a word none delivers presses nothing: the land is a thing too.
//
// Pressing. A thing presses the soft ground wherever its underside is below the ground's top: the ground there
// is pressed down to its underside, never below the land. A Press is what a word's owner writes:
//   span(data)   `{ at, reach }`: the thing's middle [x, y, z] and the metres round it, across the ground,
//             within which it may press
//   under(data, x, z, { cell })   the height of the thing's underside over the ground point (x, z), or
//             undefined where it is not over it: `cell` the metres between the points of the ground, each of
//             which stands for the cell round it, so a thing reaches a point within half a cell of it
// A pressed point fills back in: what is pressed out of it rises back as exp(−age/recover).
//
// The grounds file:
//   budget     milliseconds a frame the page fills ground in; at least one block
//   reach      metres from the camera the soft ground is held to; `fade` the metres inside it over which a print
//              fades out
//   share      metres between the points each ground's share is read off the land record at, blended between
//              them; the land's height is read at every lattice point
//   grounds    name to a Ground, each laid over the same land
// A Ground:
//   rules      `[{ q, lo, hi }]` over the land's record (terrain3d's `layer:<name>`, `slope`, `water`...): each
//              ramp multiplies the share of the land the ground covers there, times the land's `cover` (a
//              painted road's 0)
//   depth      metres the ground lies over the land where it covers all of it
//   soft       lattice points round a print its edge is spread over, 0 a sharp edge
//   recover    seconds a print takes to fill most of the way back in (it fills as exp(−age/recover))
// How a ground looks is terrain3d's: a ground layer of the land's by the same rules, which the land's surface,
// bent by imprint3d (`imprint3d.plugin.ts`, The bend), is drawn with.
//
// The window. The ground is held in a square of lattice points `cell` apart round the camera, in blocks of
// BLOCK points a side, the square snapped to whole blocks and `blocks` across, wide enough that every point
// within `reach` of a camera anywhere in its middle block is in it. A block is filled once and held while it
// stays in the window. `fill` reads one block off the land: each point's height and, for each ground, the
// share of it covered.
import type { Plugins } from '#engine/browser.ts'

export type Rule = { q: string; lo: number; hi: number }
export type Ground = { rules: Rule[]; depth: number; soft: number; recover: number }
// `world.imprint3d`: the grounds file's entry and the mods.
export type Numbers = { grounds: string; mods?: { land?: string; pressed?: string; behaviors?: string | string[] } }
// The grounds file.
export type Imprint3d = { budget: number; reach: number; fade: number; share: number; grounds: Record<string, Ground> }
// The land a `land` mod answers.
export type Answers = {
  height(x: number, z: number): number
  cover(x: number, z: number): number
  ramp(rule: Rule, x: number, z: number): number
  rules(list: Rule[], what: string): Rule[]
}
export type Land = { ground: Answers; version: string; cell: number; shown?: boolean; prepared?: number[]; worker?: { url: string; held: unknown } }
export type LandMod = (plugins: Plugins) => Land | undefined
// What the `pressed` mod hands back, and how a word presses the ground (Pressing).
export type Pressed = (plugins: Plugins) => { things(): Record<string, any>[] }
export type Press = {
  span(data: any): { at: number[]; reach: number }
  under(data: any, x: number, z: number, slack: { cell: number }): number | undefined
}
export type Presses = () => Record<string, Press>

// Lattice points a side of a block of the window.
export const BLOCK = 32
// Heights at or below this are no ground: terrain3d's erased ground answers −1e9.
export const NOWHERE = -1e8

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

// Throws a sentence naming the first number of the grounds file that is wrong, and, handed the land's
// answers, the first rule of a ground it cannot answer.
export function check(s: Imprint3d, land?: Answers) {
  const no = (what: string, v: unknown, is: string) => { throw new Error(`imprint3d ${what} ${JSON.stringify(v)} is not ${is}`) }
  if (!finite(s.budget) || s.budget <= 0) no('budget', s.budget, 'a number of milliseconds above 0')
  if (!finite(s.reach) || s.reach <= 0) no('reach', s.reach, 'a number of metres above 0')
  if (!finite(s.fade) || s.fade <= 0 || s.fade > s.reach) no('fade', s.fade, `a number of metres above 0, at most its reach ${s.reach}`)
  if (!finite(s.share) || s.share <= 0) no('share', s.share, 'a number of metres above 0')
  if (!s.grounds || typeof s.grounds !== 'object' || !Object.keys(s.grounds).length) no('grounds', s.grounds, 'a table of at least one ground')
  for (const [name, g] of Object.entries(s.grounds)) {
    const what = (k: string) => `ground ${name} ${k}`
    if (!Array.isArray(g.rules)) no(what('rules'), g.rules, 'a list of rules')
    g.rules.forEach((r, k) => { if (!r || typeof r.q !== 'string' || !finite(r.lo) || !finite(r.hi)) no(what(`rule ${k}`), r, '{ q, lo, hi }') })
    if (land) land.rules(g.rules, `imprint3d ground ${name}`)
    if (!finite(g.depth) || g.depth <= 0) no(what('depth'), g.depth, 'a number of metres above 0')
    if (!Number.isInteger(g.soft) || g.soft < 0) no(what('soft'), g.soft, 'a whole number of lattice points at or above 0')
    if (!finite(g.recover) || g.recover <= 0) no(what('recover'), g.recover, 'a number of seconds above 0')
  }
}

// The window (The window): `blocks` blocks a side, enough that a point `reach` metres from a camera anywhere
// in the middle block lies inside it.
export function windowOf(cell: number, reach: number) {
  const half = Math.ceil(reach / cell / BLOCK) + 1
  return { blocks: 2 * half + 1, half }
}

// The block the lattice point nearest under x lies in, along one axis.
export const blockOf = (x: number, cell: number) => Math.floor(Math.floor(x / cell) / BLOCK)

// The lattice points apart that a block reads each ground's share at: `share` metres, a whole number of points,
// one at least.
export const shareStep = (share: number, cell: number) => Math.max(1, Math.round(share / cell))

// One block of the ground: the heights of its BLOCK² lattice points, row by row along x, each `cell` apart from
// (bx·BLOCK·cell, bz·BLOCK·cell), and each ground's share covered there, ground by ground for each point. The
// shares are read every `step` points, from the block's first on past its last, and blended between them; the
// height at every point. A point with no land (erased) has no soft ground.
export type Filled = { bx: number; bz: number; heights: Float32Array; keeps: Float32Array }

export function fill(land: Answers, bx: number, bz: number, cell: number, rules: Rule[][], step: number): Filled {
  const G = rules.length
  const heights = new Float32Array(BLOCK * BLOCK), keeps = new Float32Array(BLOCK * BLOCK * G)
  // the shares at every `step` points: K + 1 a side, reaching the block's last point or past it
  const K = Math.ceil((BLOCK - 1) / step), read = new Float32Array((K + 1) * (K + 1) * G)
  for (let b = 0; b <= K; b++) {
    for (let a = 0; a <= K; a++) {
      const x = (bx * BLOCK + a * step) * cell, z = (bz * BLOCK + b * step) * cell
      const cover = land.cover(x, z)
      for (let k = 0; k < G; k++) {
        let keep = cover
        for (const r of rules[k]) { if (keep <= 0) break; keep *= land.ramp(r, x, z) }
        read[((b * (K + 1)) + a) * G + k] = Math.max(0, Math.min(1, keep))
      }
    }
  }
  for (let j = 0; j < BLOCK; j++) {
    const b = Math.min(Math.floor(j / step), K - 1), v = j / step - b
    for (let i = 0; i < BLOCK; i++) {
      const x = (bx * BLOCK + i) * cell, z = (bz * BLOCK + j) * cell
      const h = land.height(x, z), n = j * BLOCK + i
      heights[n] = h
      if (h <= NOWHERE) continue
      const a = Math.min(Math.floor(i / step), K - 1), u = i / step - a
      for (let k = 0; k < G; k++) {
        const at = (p: number, q: number) => read[((q * (K + 1)) + p) * G + k]
        keeps[n * G + k] = (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v
      }
    }
  }
  return { bx, bz, heights, keeps }
}

// How far a point is pressed: `under` the underside of what presses it, `top` the ground's top there, `thick`
// the metres of soft ground over the land, `now` what is pressed out of it already. The deeper of the two, never
// more than the ground is thick.
export const pressedTo = (under: number, top: number, thick: number, now: number) => Math.max(now, Math.min(thick, top - under))
