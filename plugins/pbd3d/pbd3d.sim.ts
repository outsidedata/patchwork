// pbd3d: dirt, mud, snow and any other loose material a word gives, moved as grains by position based
// dynamics (Macklin et al. 2014, Unified Particle Physics for Real-Time Applications, its granular
// contacts) on the GPU. Each grain is a ball of its own size, a texel of float textures. Each substep every
// grain is moved by its velocity and gravity, put into a grid of cells, and pushed out of the grains and
// things it overlaps, held by friction and drawn together by cohesion, over a few rounds; what it moved is its
// new velocity. Nothing is read back to the CPU and nothing is on a row: the material is the page's alone.
// It has no row, no prefab and no rule.
//
// This file is the half with no page in it: the checks, the table of words, the fill, the grid, the packing
// of the materials' numbers and the GLSL written from the table. `pbd3d.plugin.ts` holds the GPU.
//
// `world.pbd3d`:
//   area        { at, size }: the box grains are kept in, `at` [x, y, z] metres the middle of its floor,
//               `size` [x, y, z] metres across, tall and long.
//   max         the most grains there can be.
//   gravity     [x, y, z] metres a second a second.
//   substep     the longest one substep is, seconds. A frame's time is cut into equal substeps no longer.
//   iterations  rounds of pushing apart each substep.
//   most        the most seconds the material is moved in one frame.
//   friction    0 or more, the Coulomb friction of a grain sliding on a thing it meets, or on the area's
//               floor and sides: the most slide held back, as a share of how far it was pushed out.
//   seed        the whole number every fill's random places and sizes come from.
//   materials   { <name>: { colour, vary, rough, density, size, <word>: { numbers } } }: `colour`
//               "#rrggbb"; `vary` 0 to 1, how far each grain's shade is from it; `rough` 0 to 1, its
//               finish; `density` kilograms a cubic metre; `size` [least, most] metres across a grain;
//               and one word under which its contact numbers sit.
//   blocks      [{ material, at, size }]: boxes filled with grains at the start, `at` the middle of the
//               block's floor and `size` its size, metres.
//   mods        behaviors  plugins whose `behaviors()` deliver words, `{ <word>: Behavior }`, laid over
//                          the last. pbd3d delivers `grain` (`pbd3d.pbd3d.ts`).
//               solids     one plugin whose `solids(plugins)` hands what the grains meet, as the GPU meets it
//                          (`Solids`, `pbd3d.plugin.ts`); gpgpu3d's (`gpgpu3d.pbd3d.ts`). With none, grains
//                          meet only the area's floor and sides.
//               pours      plugins whose `pours(plugins)` hand back, each frame, more blocks to fill, each
//                          `{ id, material, at, size }`; each id is filled once.
//
// The grid's cell is the largest grain's diameter, so every grain a grain touches is in the 27 cells round
// it, and each cell holds the first 8 grains in it: a cell is never asked to hold more when no grain is
// smaller than a third of the largest.
//
// A Behavior, what a word's owner writes:
//   check(data, what)   throws a sentence naming `what` for numbers it cannot use
//   size                how many numbers `pack` hands back
//   pack(data)          the word's numbers, in the order its GLSL reads them
//   glsl                GLSL ES 3.00 that defines
//                         vec3 <word>Contact(int m, int o, vec3 n, float gap, vec3 slip, float share)
//                       how far a grain of material `m` is moved by a grain of material `o` it touches: `n`
//                       the way from the other to it, `gap` metres between their surfaces (below 0 they
//                       overlap), `slip` how far it slid along the other this substep, and `share` its part
//                       of any move the two make, by their masses. It reads its numbers with
//                       `pdParam(m, k)`, number `k` of those `pack` handed back. Every name it defines
//                       begins with its word. It hands back vec3(0.0) for no contact.
//
// A material whose word nothing delivers throws, naming the material, the word and
// `world.pbd3d.mods.behaviors`.
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'

export type Behavior = {
  check(data: Record<string, unknown>, what: string): void
  size: number
  pack(data: Record<string, any>): number[]
  glsl: string
}
export type Material = { colour: string; vary: number; rough: number; density: number; size: number[]; [word: string]: unknown }
export type Block = { material: string; at: number[]; size: number[] }
export type Pour = Block & { id: string }
export type Settings = {
  area: { at: number[]; size: number[] }
  max: number; gravity: number[]; substep: number; iterations: number; most: number; friction: number; seed: number
  materials: Record<string, Material>
  blocks: Block[]
  mods?: Record<string, unknown>
}
export type Table = { words: string[]; behaviors: Record<string, Behavior> }

const KNOWN = ['area', 'max', 'gravity', 'substep', 'iterations', 'most', 'friction', 'seed', 'materials', 'blocks', 'mods']
const OWN = ['colour', 'vary', 'rough', 'density', 'size']
export const SLOTS = 8

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const vec = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(isNum)

export function tableOf(world: Record<string, any>): Table {
  const behaviors: Record<string, Behavior> = {}
  for (const f of modsOf<() => Record<string, Behavior>>(world, 'pbd3d', 'behaviors')) Object.assign(behaviors, f())
  return { words: Object.keys(behaviors), behaviors }
}

export function wordOf(name: string, m: Material): string {
  const words = Object.keys(m).filter(k => !OWN.includes(k))
  if (words.length !== 1) throw new Error(`world.pbd3d.materials.${name} gives ${words.length ? words.join(', ') : 'no word'}, and a material gives one word, its contacts`)
  return words[0]
}

export function blockCheck(b: any, what: string, materials: Record<string, Material>) {
  if (!b || typeof b !== 'object') throw new Error(`${what} is ${JSON.stringify(b)}, and it is { material, at, size }`)
  if (!(b.material in materials)) throw new Error(`${what}.material is ${JSON.stringify(b.material)}, which world.pbd3d.materials has none of: it has ${Object.keys(materials).join(', ')}`)
  if (!vec(b.at, 3)) throw new Error(`${what}.at is ${JSON.stringify(b.at)}, and it is [x, y, z] metres, the middle of the block's floor`)
  if (!vec(b.size, 3) || b.size.some((v: number) => v <= 0)) throw new Error(`${what}.size is ${JSON.stringify(b.size)}, and it is [x, y, z] metres, each above 0`)
}

export function check(world: Record<string, any>, table: Table): Settings {
  const s = world.pbd3d
  if (!s) throw new Error('pbd3d is listed, and the scene has no world.pbd3d')
  for (const k of Object.keys(s)) if (!KNOWN.includes(k)) throw new Error(`world.pbd3d has ${k}, which pbd3d does not know: it knows ${KNOWN.join(', ')}`)
  const a = s.area
  if (!a || !vec(a.at, 3) || !vec(a.size, 3) || a.size.some((v: number) => v <= 0)) throw new Error(`world.pbd3d.area is ${JSON.stringify(a)}, and it is { at: [x, y, z], size: [x, y, z] } metres, the middle of its floor and its size`)
  const positive: [string, string][] = [['max', 'the most grains'], ['substep', 'the longest substep, seconds'], ['iterations', 'rounds of pushing apart each substep'], ['most', 'the most seconds moved in one frame']]
  for (const [k, says] of positive) if (!isNum(s[k]) || s[k] <= 0) throw new Error(`world.pbd3d.${k} is ${JSON.stringify(s[k])}, and it is ${says}, above 0`)
  for (const k of ['max', 'iterations', 'seed']) if (!Number.isInteger(s[k])) throw new Error(`world.pbd3d.${k} is ${JSON.stringify(s[k])}, and it is a whole number`)
  if (!isNum(s.friction) || s.friction < 0) throw new Error(`world.pbd3d.friction is ${JSON.stringify(s.friction)}, and it is 0 or more`)
  if (!vec(s.gravity, 3)) throw new Error(`world.pbd3d.gravity is ${JSON.stringify(s.gravity)}, and it is [x, y, z] metres a second a second`)
  if (!s.materials || typeof s.materials !== 'object' || !Object.keys(s.materials).length) throw new Error(`world.pbd3d.materials is ${JSON.stringify(s.materials)}, and it is { <name>: { colour, vary, rough, density, size, <word>: { … } } }`)
  for (const [name, m] of Object.entries<any>(s.materials)) {
    const what = `world.pbd3d.materials.${name}`
    if (typeof m.colour !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(m.colour)) throw new Error(`${what}.colour is ${JSON.stringify(m.colour)}, and it is "#rrggbb"`)
    for (const k of ['vary', 'rough']) if (!isNum(m[k]) || m[k] < 0 || m[k] > 1) throw new Error(`${what}.${k} is ${JSON.stringify(m[k])}, and it is from 0 to 1`)
    if (!isNum(m.density) || m.density <= 0) throw new Error(`${what}.density is ${JSON.stringify(m.density)}, and it is kilograms a cubic metre, above 0`)
    if (!vec(m.size, 2) || m.size[0] <= 0 || m.size[1] < m.size[0]) throw new Error(`${what}.size is ${JSON.stringify(m.size)}, and it is [least, most] metres across a grain, the least above 0`)
    const word = wordOf(name, m)
    const b = table.behaviors[word]
    if (!b) throw new Error(`pbd3d has no behavior for the material ${name}, of the word ${word}: no plugin world.pbd3d.mods.behaviors names delivers it`)
    b.check(m[word] ?? {}, `${what}.${word}`)
  }
  const sizes = Object.values<any>(s.materials).flatMap(m => m.size)
  const least = Math.min(...sizes), most = Math.max(...sizes)
  if (least * 3 < most) throw new Error(`world.pbd3d's grains run from ${least} to ${most} metres across, and the smallest is at least a third of the largest, so a cell of the largest's size never holds more than ${SLOTS}`)
  if (!Array.isArray(s.blocks)) throw new Error(`world.pbd3d.blocks is ${JSON.stringify(s.blocks)}, and it is a list of { material, at, size }`)
  s.blocks.forEach((b: any, i: number) => blockCheck(b, `world.pbd3d.blocks[${i}]`, s.materials))
  return s as Settings
}

// The grid: its cell the largest grain's diameter, cells along each axis covering the area and one more
// each side, and the corner it starts at.
export function gridOf(s: Settings) {
  const cell = Math.max(...Object.values(s.materials).flatMap(m => m.size))
  const cells = s.area.size.map(v => Math.ceil(v / cell) + 2)
  const origin = [s.area.at[0] - s.area.size[0] / 2 - cell, s.area.at[1] - cell, s.area.at[2] - s.area.size[2] / 2 - cell]
  return { cell, cells, origin }
}

// A random number from 0 to 1, the same run of them for the same seed (mulberry32).
export function rolls(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// The grains of a block: one in each cube of the material's largest size, of a size between its least and
// most, put anywhere in its cube it stays inside: [x, y, z, radius, …]. No two overlap, and none is in a row.
export function fill(b: Block, m: Material, roll: () => number): number[] {
  const out: number[] = []
  const d = m.size[1]
  const n = b.size.map(v => Math.max(1, Math.floor(v / d + 1e-9)))
  const corner = [b.at[0] - n[0] * d / 2, b.at[1], b.at[2] - n[2] * d / 2]
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const r = (m.size[0] + roll() * (m.size[1] - m.size[0])) / 2
    const room = d / 2 - r
    out.push(corner[0] + (i + 0.5) * d + (roll() * 2 - 1) * room, corner[1] + (j + 0.5) * d + (roll() * 2 - 1) * room, corner[2] + (k + 0.5) * d + (roll() * 2 - 1) * room, r)
  }
  return out
}

const linear = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }

// Each material a row of the parameters texture: its linear colour and its word's place; its density, vary
// and rough; then its word's numbers.
export function packMaterials(s: Settings, table: Table) {
  const names = Object.keys(s.materials)
  const longest = Math.max(0, ...names.map(n => table.behaviors[wordOf(n, s.materials[n])].size))
  const width = 2 + Math.ceil(longest / 4)
  const data = new Float32Array(width * 4 * names.length)
  names.forEach((name, row) => {
    const m = s.materials[name], word = wordOf(name, m), b = table.behaviors[word]
    const c = parseInt(m.colour.slice(1), 16)
    const o = row * width * 4
    data.set([linear((c >> 16) & 255), linear((c >> 8) & 255), linear(c & 255), table.words.indexOf(word)], o)
    data.set([m.density, m.vary, m.rough], o + 4)
    const numbers = b.pack((m[word] ?? {}) as Record<string, any>)
    if (numbers.length !== b.size) throw new Error(`pbd3d's word ${word} packed ${numbers.length} numbers for ${name}, and its size is ${b.size}`)
    data.set(numbers, o + 8)
  })
  return { names, width, data }
}

// The GLSL of the words: each word's own, then pdContact, which calls the word of a material's place.
export function wordsGlsl(table: Table): string {
  return `${table.words.map(w => table.behaviors[w].glsl).join('\n')}
vec3 pdContact(int word, int m, int o, vec3 n, float gap, vec3 slip, float share) {
${table.words.map((w, i) => `  ${i ? 'else ' : ''}if (word == ${i}) return ${w}Contact(m, o, n, gap, slip, share);`).join('\n')}
  return vec3(0.0);
}
`
}
