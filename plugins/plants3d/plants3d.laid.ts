// What plants3d's browser half (`plants3d.plugin.ts`, Workers) and its workers (`plants3d.worker.ts`) say to each
// other, and what a worker does with it: a plant grown and drawn (`laid`, `plants3d.sim.ts`) and laid into the arrays
// the page's meshes are written from. Kept apart from the worker's own listener so it reads as one piece.
//
// What the page sends:
//   { type: 'hold', version, sheet, atlas, sides, solids, urls, words }   the sheet, the atlas,
//                       `world.plants3d.stems.sides`, the shapes the plants meet (`plants3d.sim.ts`, mods: each `seen`
//                       mod's solids, and the modules whose `behaviors()` meet them) and the modules whose `words()`
//                       the plants are put together with besides plants3d's (`plants3d.words.ts`) of `version`, held
//                       until the next hold. The page sends one each time its sheet changes in place (`again()`) and
//                       each time the shapes change.
//   { type: 'lay', id, version, row, steps, grown }  a plant row's data to grow and draw from the sheet of `version`,
//                       its stem pieces `world.plants3d.stems.steps` points, from the grown file its row names, if any
// What comes back, for each lay: { id, version, laid } with the arrays handed over, not copied, or { id, version,
// error } with the error's message and stack, which the page throws. A lay of a version the worker does not hold
// comes back with neither.
//
// A plant laid (`Laid`):
//   tube     its stems as one tube: `sides` points round each point of each stem, at its radius, with its normal and
//            its colour (three's, from the sheet's '#rrggbb'), and the triangles joining each ring to the next
//   shapes   its cards, by the set's `fold`, `curl` and `rough` (one instanced mesh each on the page): for each card,
//            each of a `crossed` set's turns round its length, its matrix (across, along and out of its face, scaled
//            by its width, its length and its length, at its foot), its picture's rect and page on the pages, and its
//            width over its length
//   tube's ids, each shape's ids   the module each point of the tube is (its stem piece's, or its card's for a stalk,
//            −1 for a stem's root point), and each card instance's, so the page can say which part is pointed at
//   str      the plant's string as it was grown, which the page tries a job on (`affects`, `plants3d.plugin.ts`)
//   parts    each module drawn that can take a job as the plant stands (`jobsOf`, `plants3d.rules.ts`): its id, its
//            symbol, where it is, the top of its stem piece or the middle of its card, and the jobs it takes
//   stems, cards   how many of each it drew
//   counts, states  its counts and the states it is in at its age (`plants3d.rules.ts`, States)
import { Color } from 'three'
import { asking, laid, type Atlas, type Behaviors, type Sheet, type Solid } from './plants3d.sim.ts'
import { jobsOf, type Counts, type Grown, type Str } from './plants3d.rules.ts'
import { joined, plantOf, type Plant, type Words } from './plants3d.words.ts'
import { add, cross, rotate, scale, square, sub, unit, type Card, type Stem, type Vec } from './plants3d.turtle.ts'

export type Asked =
  | { type: 'hold'; version: number; sheet: Sheet; atlas: Atlas; sides: number; ground: number; solids: Solid[]; urls: string[]; words: string[] }
  | { type: 'lay'; id: number; version: number; row: Record<string, any>; steps: number; grown?: Grown }
export type Tube = { position: Float32Array; normal: Float32Array; colour: Float32Array; index: Uint32Array; ids: Float64Array }
export type Shape = { fold: number; curl: number; rough: number; count: number; matrix: Float32Array; rect: Float32Array; page: Float32Array; aspect: Float32Array; ids: Float64Array }
export type Part = { id: number; symbol: string; at: Vec; jobs: string[] }
export type Laid = { tube: Tube; shapes: Record<string, Shape>; str: Str; parts: Part[]; stems: number; cards: number; counts: Counts; states: string[] }
export type Answer = { id: number; version: number; laid?: Laid; error?: { message: string; stack: string } }

// What a worker holds: the sheet of one version, and the behaviors its shapes are met by and the words its plants are
// put together with once their modules load.
type Held = { version: number; sheet: Sheet; atlas: Atlas; sides: number; ground: number; solids: Solid[]; behaviors: Promise<Behaviors>; words: Promise<Words> }
export type Holder = { holding?: Held; load: (url: string) => Promise<Record<string, any>> }
export const holder = (load: (url: string) => Promise<Record<string, any>> = url => import(/* @vite-ignore */ url)): Holder => ({ load })

// One message to a worker: a sheet held, or a plant laid and `send` handed the answer and the buffers to hand over.
export async function serve(h: Holder, a: Asked, send: (answer: Answer, transfer: ArrayBuffer[]) => void) {
  if (a.type === 'hold') {
    const behaviors = Promise.all(a.urls.map(h.load)).then(ms => Object.assign({}, ...ms.map(m => m.behaviors())) as Behaviors)
    const words = Promise.all(a.words.map(h.load)).then(ms => joined(ms.map(m => m.words())))
    h.holding = { version: a.version, sheet: a.sheet, atlas: a.atlas, sides: a.sides, ground: a.ground, solids: a.solids, behaviors, words }
    return
  }
  const held = h.holding
  if (!held || held.version !== a.version) { send({ id: a.id, version: a.version }, []); return }
  let out: Laid
  try {
    out = lay(held.sheet, held.atlas, a.row, held.sides, held.ground, a.steps, held.solids, await held.behaviors, await held.words, a.grown)
  } catch (e) {
    send({ id: a.id, version: a.version, error: { message: String((e as Error)?.message ?? e), stack: String((e as Error)?.stack ?? e) } }, [])
    return
  }
  send({ id: a.id, version: a.version, laid: out }, buffers(out))
}

export const buffers = (l: Laid): ArrayBuffer[] => [
  l.tube.position.buffer, l.tube.normal.buffer, l.tube.colour.buffer, l.tube.index.buffer, l.tube.ids.buffer,
  ...Object.values(l.shapes).flatMap(s => [s.matrix.buffer, s.rect.buffer, s.page.buffer, s.aspect.buffer, s.ids.buffer]),
] as ArrayBuffer[]

// A plant row grown, drawn and laid into its arrays.
export function lay(sheet: Sheet, atlas: Atlas, row: Record<string, any>, sides: number, ground: number, steps: number, solids: Solid[], behaviors: Behaviors, words: Words, grown?: Grown): Laid {
  const plant = plantOf(sheet, 'the page sent', row.plant, words)
  const { str, stems, cards, counts, states } = laid(plant, row, asking(atlas, row.plant, () => ground, solids, behaviors), steps, grown)
  return { tube: tube(stems, sides), ...shapes(sheet, atlas, row.plant, cards), str, parts: parts(str, plant, stems, cards), stems: stems.length, counts, states }
}

// Each module drawn that can take a job, where it is: the last point of a stem drawn for it (the top of its piece, or
// its stalk's end), or the middle of its card.
export function parts(str: Str, plant: Plant, stems: Stem[], cards: Card[]): Part[] {
  const takes = jobsOf(str, plant)
  const place = new Map<number, Vec>()
  for (const s of stems) s.ids.forEach((id, i) => { if (id >= 0) place.set(id, s.points[i]) })
  for (const c of cards) place.set(c.id, add(c.at, scale(c.up, c.height / 2)))
  return str.filter(m => takes[m.id] && place.has(m.id)).map(m => ({ id: m.id, symbol: m.s, at: place.get(m.id)!, jobs: takes[m.id] }))
}

// Every stem a tube of `sides` sides round its line, as thick as its radius and in its colour at each point.
export function tube(stems: Stem[], sides: number): Tube {
  const pos: number[] = [], normal: number[] = [], colour: number[] = [], index: number[] = [], ids: number[] = []
  const c = new Color()
  const n = sides
  for (const s of stems) {
    if (s.points.length < 2) continue
    const first = pos.length / 3
    let ring = square(unit(sub(s.points[1], s.points[0])))
    s.points.forEach((p, i) => {
      c.set(s.colour[i])
      const d = sub(s.points[Math.min(s.points.length - 1, i + 1)], s.points[Math.max(0, i - 1)])
      const way: Vec = Math.hypot(...d) > 1e-9 ? unit(d) : [0, 1, 0]
      const along = ring[0] * way[0] + ring[1] * way[1] + ring[2] * way[2]
      const r0: Vec = [ring[0] - way[0] * along, ring[1] - way[1] * along, ring[2] - way[2] * along]
      ring = Math.hypot(...r0) > 1e-9 ? unit(r0) : square(way)
      const other = cross(way, ring)
      for (let k = 0; k < n; k++) {
        const t = (k / n) * 2 * Math.PI, cs = Math.cos(t), sn = Math.sin(t)
        const o: Vec = [ring[0] * cs + other[0] * sn, ring[1] * cs + other[1] * sn, ring[2] * cs + other[2] * sn]
        pos.push(p[0] + o[0] * s.radius[i], p[1] + o[1] * s.radius[i], p[2] + o[2] * s.radius[i])
        normal.push(...o)
        colour.push(c.r, c.g, c.b)
        ids.push(s.ids[i])
      }
    })
    for (let i = 0; i < s.points.length - 1; i++) for (let k = 0; k < n; k++) {
      const a = first + i * n + k, b = first + i * n + ((k + 1) % n), d = a + n, e = b + n
      index.push(a, d, b, b, d, e)
    }
  }
  return { position: new Float32Array(pos), normal: new Float32Array(normal), colour: new Float32Array(colour), index: new Uint32Array(index), ids: new Float64Array(ids) }
}

// Every card's instance, by its set's shape. A set `crossed` n times is drawn n times, each turned a further π/n
// round its length; a card drawn once is turned so its face points up.
export function shapes(sheet: Sheet, atlas: Atlas, name: string, cards: Card[]): { shapes: Record<string, Shape>; cards: number } {
  const pictures = sheet.plants[name].pictures
  const by = new Map<string, { fold: number; curl: number; rough: number; list: { card: Card; turn: number; crossed: boolean }[] }>()
  for (const card of cards) {
    const set = pictures[card.set]
    if (!set) throw new Error(`plants3d: ${name} has no pictures ${card.set}`)
    const key = JSON.stringify([set.fold, set.curl ?? 0, set.rough])
    if (!by.has(key)) by.set(key, { fold: set.fold, curl: set.curl ?? 0, rough: set.rough, list: [] })
    const n = set.crossed ?? 1
    for (let c = 0; c < n; c++) by.get(key)!.list.push({ card, turn: (c * Math.PI) / n, crossed: n > 1 })
  }
  const out: Record<string, Shape> = {}
  let drawn = 0
  for (const [key, { fold, curl, rough, list }] of by) {
    const count = list.length
    const matrix = new Float32Array(count * 16), rect = new Float32Array(count * 4), page = new Float32Array(count), aspect = new Float32Array(count), ids = new Float64Array(count)
    list.forEach(({ card, turn, crossed }, i) => {
      const pic = atlas.plants[name][card.set][card.which]
      const up = card.up
      let side = rotate(card.side, up, turn)
      let face = cross(side, up)
      if (!crossed && face[1] < 0) { side = scale(side, -1); face = scale(face, -1) }
      side = scale(side, card.width)
      const along = scale(up, card.height)
      face = scale(face, card.height)
      matrix.set([...side, 0, ...along, 0, ...face, 0, ...card.at, 1], i * 16)
      rect.set(pic.rect, i * 4)
      page[i] = pic.page
      aspect[i] = card.width / card.height
      ids[i] = card.id
    })
    out[key] = { fold, curl, rough, count, matrix, rect, page, aspect, ids }
    drawn += count
  }
  return { shapes: out, cards: drawn }
}
