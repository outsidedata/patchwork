// mlsmpm3d: dirt, mud and snow, and any other material a word gives, moved by the moving least squares
// material point method (Hu et al. 2018, MLS-MPM) on the GPU. Its material is particles, each a texel of
// float textures. Each substep they are scattered onto a grid of cells, the grid is moved, and they read
// the grid back. Nothing is read back to the CPU and nothing is on a row: the material is the page's alone,
// as fabric3d's cloth is. It has no row, no prefab and no rule.
//
// This file is the half with no page in it: the checks, the table of words, the packing of the materials'
// numbers and the GLSL written from the table. `mlsmpm3d.plugin.ts` holds the GPU.
//
// `world.mlsmpm3d`:
//   area       { at, size }: the box that is simulated, `at` [x, y, z] metres the middle of its floor,
//              `size` [x, y, z] metres across, tall and long. Material is kept inside it.
//   cell       metres between grid nodes. The grid is `size / cell` cells along each axis, rounded up.
//   max        the most particles there can be.
//   spacing    metres between particles where a block or a pour is filled.
//   gravity    [x, y, z] metres a second a second.
//   substep    the longest one substep is, seconds. A frame's time is cut into equal substeps no longer.
//   most       the most seconds the material is moved in one frame.
//   friction   0 or more, how much of a node's slide across a thing it meets, or the area's floor and
//              sides, is held back for each metre a second it is pressed into it (Coulomb).
//   size       metres across each particle is drawn.
//   materials  { <name>: { colour, density, <word>: { numbers } } }: `colour` "#rrggbb", `density`
//              kilograms a cubic metre, and one word, its model, under which its numbers sit.
//   blocks     [{ material, at, size }]: boxes filled with material at the start, `at` the middle of the
//              block's floor and `size` its size, metres.
//   mods       behaviors  plugins whose `behaviors()` deliver words, `{ <word>: Behavior }`, laid over the
//                         last. mlsmpm3d delivers `snow`, `sand` and `mud` (`mlsmpm3d.mlsmpm3d.ts`).
//              solids     one plugin whose `solids(plugins)` hands what the material meets, as the GPU
//                         meets it (`Solids`, `mlsmpm3d.plugin.ts`); gpgpu3d's (`gpgpu3d.mlsmpm3d.ts`).
//                         With none, the material meets only the area's sides.
//              pours      plugins whose `pours(plugins)` hand back, each frame, more blocks to fill, each
//                         `{ id, material, at, size }`; each id is filled once.
//
// A Behavior, what a word's owner writes:
//   check(data, what)   throws a sentence naming `what` for numbers it cannot use
//   size                how many numbers `pack` hands back
//   pack(data)          the word's numbers, in the order its GLSL reads them
//   glsl                GLSL ES 3.00 that defines
//                         void <word>Plastic(inout vec3 S, inout float p, int m)
//                       which brings the singular values `S` of the deformation F = U·diag(S)·Vᵀ back inside
//                       what the material can bear, keeping in `p` whatever the word remembers (0 when the
//                       particle is made), and
//                         mat3 <word>Stress(mat3 U, vec3 S, mat3 V, float p, int m)
//                       the Kirchhoff stress of the deformation U·diag(S)·Vᵀ. mlsmpm3d decomposes each
//                       particle's deformation once a substep and hands both the same U, S and V. It reads its numbers with `mpParam(m, k)`, number `k` of
//                       those `pack` handed back, and may call mlsmpm3d's `mpLame` and `mpHencky`
//                       (`glsl.ts`). Every name it defines begins with its word.
//
// A material whose word nothing delivers throws, naming the material, the word and
// `world.mlsmpm3d.mods.behaviors`.
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'

export type Behavior = {
  check(data: Record<string, unknown>, what: string): void
  size: number
  pack(data: Record<string, any>): number[]
  glsl: string
}
export type Material = { colour: string; density: number; [word: string]: unknown }
export type Block = { material: string; at: number[]; size: number[] }
export type Pour = Block & { id: string }
export type Settings = {
  area: { at: number[]; size: number[] }
  cell: number; max: number; spacing: number; gravity: number[]
  substep: number; most: number; friction: number; size: number
  materials: Record<string, Material>
  blocks: Block[]
  mods?: Record<string, unknown>
}
export type Table = { words: string[]; behaviors: Record<string, Behavior> }

const KNOWN = ['area', 'cell', 'max', 'spacing', 'gravity', 'substep', 'most', 'friction', 'size', 'materials', 'blocks', 'mods']
const OWN = ['colour', 'density']

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const vec = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(isNum)

export function tableOf(world: Record<string, any>): Table {
  const behaviors: Record<string, Behavior> = {}
  for (const f of modsOf<() => Record<string, Behavior>>(world, 'mlsmpm3d', 'behaviors')) Object.assign(behaviors, f())
  return { words: Object.keys(behaviors), behaviors }
}

// The one word a material gives.
export function wordOf(name: string, m: Material): string {
  const words = Object.keys(m).filter(k => !OWN.includes(k))
  if (words.length !== 1) throw new Error(`world.mlsmpm3d.materials.${name} gives ${words.length ? words.join(', ') : 'no word'}, and a material gives one word, its model`)
  return words[0]
}

export function blockCheck(b: any, what: string, materials: Record<string, Material>) {
  if (!b || typeof b !== 'object') throw new Error(`${what} is ${JSON.stringify(b)}, and it is { material, at, size }`)
  if (!(b.material in materials)) throw new Error(`${what}.material is ${JSON.stringify(b.material)}, which world.mlsmpm3d.materials has none of: it has ${Object.keys(materials).join(', ')}`)
  if (!vec(b.at, 3)) throw new Error(`${what}.at is ${JSON.stringify(b.at)}, and it is [x, y, z] metres, the middle of the block's floor`)
  if (!vec(b.size, 3) || b.size.some((v: number) => v <= 0)) throw new Error(`${what}.size is ${JSON.stringify(b.size)}, and it is [x, y, z] metres, each above 0`)
}

export function check(world: Record<string, any>, table: Table): Settings {
  const s = world.mlsmpm3d
  if (!s) throw new Error('mlsmpm3d is listed, and the scene has no world.mlsmpm3d')
  for (const k of Object.keys(s)) if (!KNOWN.includes(k)) throw new Error(`world.mlsmpm3d has ${k}, which mlsmpm3d does not know: it knows ${KNOWN.join(', ')}`)
  const a = s.area
  if (!a || !vec(a.at, 3) || !vec(a.size, 3) || a.size.some((v: number) => v <= 0)) throw new Error(`world.mlsmpm3d.area is ${JSON.stringify(a)}, and it is { at: [x, y, z], size: [x, y, z] } metres, the middle of its floor and its size`)
  const positive: [string, string][] = [['cell', 'metres between grid nodes'], ['max', 'the most particles'], ['spacing', 'metres between particles where a block is filled'], ['substep', 'the longest substep, seconds'], ['most', 'the most seconds moved in one frame'], ['size', 'metres across each particle is drawn']]
  for (const [k, says] of positive) if (!isNum(s[k]) || s[k] <= 0) throw new Error(`world.mlsmpm3d.${k} is ${JSON.stringify(s[k])}, and it is ${says}, above 0`)
  if (!Number.isInteger(s.max)) throw new Error(`world.mlsmpm3d.max is ${s.max}, and it is a whole number of particles`)
  if (!isNum(s.friction) || s.friction < 0) throw new Error(`world.mlsmpm3d.friction is ${JSON.stringify(s.friction)}, and it is 0 or more`)
  if (!vec(s.gravity, 3)) throw new Error(`world.mlsmpm3d.gravity is ${JSON.stringify(s.gravity)}, and it is [x, y, z] metres a second a second`)
  const cells = a.size.map((v: number) => Math.ceil(v / s.cell))
  if (cells.some((n: number) => n < 6)) throw new Error(`world.mlsmpm3d.area is ${cells.join(' by ')} cells of world.mlsmpm3d.cell ${s.cell}, and it needs at least 6 along each`)
  if (!s.materials || typeof s.materials !== 'object' || !Object.keys(s.materials).length) throw new Error(`world.mlsmpm3d.materials is ${JSON.stringify(s.materials)}, and it is { <name>: { colour, density, <word>: { … } } }`)
  for (const [name, m] of Object.entries<any>(s.materials)) {
    const what = `world.mlsmpm3d.materials.${name}`
    if (typeof m.colour !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(m.colour)) throw new Error(`${what}.colour is ${JSON.stringify(m.colour)}, and it is "#rrggbb"`)
    if (!isNum(m.density) || m.density <= 0) throw new Error(`${what}.density is ${JSON.stringify(m.density)}, and it is kilograms a cubic metre, above 0`)
    const word = wordOf(name, m)
    const b = table.behaviors[word]
    if (!b) throw new Error(`mlsmpm3d has no behavior for the material ${name}, of the word ${word}: no plugin world.mlsmpm3d.mods.behaviors names delivers it`)
    b.check(m[word] ?? {}, `${what}.${word}`)
  }
  if (!Array.isArray(s.blocks)) throw new Error(`world.mlsmpm3d.blocks is ${JSON.stringify(s.blocks)}, and it is a list of { material, at, size }`)
  s.blocks.forEach((b: any, i: number) => blockCheck(b, `world.mlsmpm3d.blocks[${i}]`, s.materials))
  return s as Settings
}

// The grid: cells along each axis, and the corner it starts at, two cells outside the area's on every side,
// so the area's floor and sides are nodes the quadratic weights reach from both sides.
export function gridOf(s: Settings) {
  const cells = s.area.size.map(v => Math.ceil(v / s.cell) + 4)
  const origin = [s.area.at[0] - s.area.size[0] / 2 - 2 * s.cell, s.area.at[1] - 2 * s.cell, s.area.at[2] - s.area.size[2] / 2 - 2 * s.cell]
  return { cells, origin }
}

// The points of a block, filled every `spacing` metres from its corner, the half spacing in.
export function fill(b: Block, spacing: number): number[] {
  const out: number[] = []
  const n = b.size.map(v => Math.max(1, Math.round(v / spacing)))
  const corner = [b.at[0] - b.size[0] / 2, b.at[1], b.at[2] - b.size[2] / 2]
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    out.push(corner[0] + (i + 0.5) * b.size[0] / n[0], corner[1] + (j + 0.5) * b.size[1] / n[1], corner[2] + (k + 0.5) * b.size[2] / n[2])
  }
  return out
}

// An sRGB channel, 0 to 255, as linear light.
const linear = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }

// Each material a row of the parameters texture: its linear colour and its word's place, then its density, then
// its word's numbers. `width` texels across, enough for the longest word.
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
    data[o + 4] = m.density
    const numbers = b.pack((m[word] ?? {}) as Record<string, any>)
    if (numbers.length !== b.size) throw new Error(`mlsmpm3d's word ${word} packed ${numbers.length} numbers for ${name}, and its size is ${b.size}`)
    data.set(numbers, o + 8)
  })
  return { names, width, data }
}

// The GLSL of the words: each word's own, then mpPlastic and mpStress, which call the word of a material's
// place in the table.
export function wordsGlsl(table: Table): string {
  const call = (f: (w: string) => string, none: string) => table.words.map((w, i) => `  ${i ? 'else ' : ''}if (word == ${i}) ${f(w)}`).join('\n') + `\n  ${none}`
  return `${table.words.map(w => table.behaviors[w].glsl).join('\n')}
void mpPlastic(int word, inout vec3 S, inout float p, int m) {
${call(w => `{ ${w}Plastic(S, p, m); return; }`, '')}
}
mat3 mpStress(int word, mat3 U, vec3 S, mat3 V, float p, int m) {
${call(w => `return ${w}Stress(U, S, V, p, m);`, 'return mat3(0.0);')}
}
`
}
