// plants3d: plants grown by their words. A plant is a row; what it is is its entry in the game's plant sheet: its
// pictures and its words, each word with plain numbers (`plants3d.words.ts`), its weaknesses and its states. Its growth
// words make a parametric L-system (`plants3d.rules.ts`) that says what each part of it becomes as it ages, by the
// states it is in (its seasons among them, and whatever the conditions the game gives it put it in) and after it is
// cut, and how each part is drawn (`plants3d.turtle.ts`): its stems as tubes, its leaves, flowers and fruit
// as cards of the library's generated pictures. Its job words are what can be done to its parts. Nothing in it is
// random. This is its server half: the sheet, the row and the calls a game makes. The browser half draws, growing each plant in its workers
// (`plants3d.plugin.ts`); the bake packs the pictures (`scripts/plants.ts`).
//
// There is no data about real plants to be had, and none will ever be found: every number in a plant's sheet is made
// up by whoever writes it, and changed until the plant drawn looks like that plant. Never search for one, ask for one,
// or write that one came from a real plant (`.claude/skills/using-plants3d`).
//
// The sheet, a `json` entry of the scene's catalogue, `preload`ed, named by `world.plants3d.sheet` (`Sheet`):
//   { "jobs": { "<job>": { <numbers> } }, "weaknesses": { "<weakness>": <Weakness> },
//     "plants": { "<plant>": { "pictures": { "<set>": <Pictures> }, "words": { "<word>": { <numbers> } },
//                              "weaknesses": ["<weakness>"], "states": { "<state>": <Trigger> | [<Trigger>] } } } }
// `jobs`: every job word every plant takes, by its name, with its numbers: each plant takes each at every part of the
// kind the job is given at (`plants3d.words.ts`).
// `weaknesses`: every weakness the plants have, by its name, shared by every plant that names it (`Weakness`,
// `plants3d.rules.ts`): a condition, the range a plant is fine in, and how its count moves outside it and in it.
// `pictures`: each set of pictures its cards carry, `{ file, letters, pixels, rough, fold, curl?, crossed? }`: the
// library's generated `<file>_<letter>.png` in the shared cache (`scripts/plants.ts`), a letter of `letters` each; their long side on the pages,
// pixels; their roughness; how far each half of a card is turned up off flat about its middle, radians; how far a
// card bends back over its length, radians; how many cards each is drawn as, turned evenly round its length, for a
// thing that is round (a bunch of grapes).
// `words`: each growth word it is made of, by its name, with its numbers, in the order its rules are taken in. Each
// word's file in `words/` says its numbers and the states it answers to.
// `weaknesses`: the names of the sheet's weaknesses it has; a plant that names none grows the same whatever it is given.
// `states`: its own states, each a trigger or a list of them (`plants3d.rules.ts`, States), besides its words' seasons,
// one of the same name taking a word's place.
//
// A plant's row, of any kind `world.plants3d.kinds` names:
//   plant   the sheet's name for it
//   pos     [x, y, z] metres: where it is rooted: on the ground, or above it in a pot or a basket
//   rot     [x, y, z, w], a unit quaternion: how it stands, the way it grows from its root turned by it ([0, 0, 0, 1]
//           upright), so a cutting can lie on its side
//   age     how many days old it is
//   tends   `[{ job, id, age }]`: each job given it, by its name in the sheet's `jobs`, the module it was given at and
//           how old the plant was
//   grown   left out, or the catalogue's name of a `json` entry, `preload`ed, holding the plant grown already
//           (`Grown`, `plants3d.rules.ts`), which `scripts/grow-plant.ts` writes: the plant is grown on from it
//           instead of from its seed, so at the age it was grown to nothing is grown at all
//   met     `[{ id, age, solid }]`: the shapes this plant has met change, each the shape `id` (a `Solid`'s) as it
//           stood from the plant's `age` on, `solid` its `{ word, shape }` or null where it was not there. A plant
//           is grown among each shape as it stood at each age, so a stake put in at 60 days does not reach back into
//           the 30 days before it. A shape `met` does not name stands as it is now, for the whole of the plant's life.
//           A game writes it with `stood` whenever it puts in, moves or takes away a shape
//   got     `[{ name, age, value }]`: each condition the game gave it (`give`), from the age it holds
//   taken   left out, or `{ from, job, id }`: the plant is a cutting, the piece the job `job` given at module `id`
//           takes away from the plant `from` (that plant's row's data as it was when the cut was made, its age the
//           cutting's age then): it is grown on from that piece instead of from a seed. A cutting names no `grown`;
//           the plant it came from may (`origin`). `taken` and `grown` are the row's whole history, so a cutting is the
//           same piece wherever it is put, however often it is drawn.
// The row is the whole plant: it is grown from its seed, or its grown file, to its `age` with its tends, so a plant set
// straight to an age is the plant that would have grown there.
//
// `world.plants3d`:
//   sheet   the catalogue's name of the plant sheet
//   atlas   the catalogue's name of the atlas the bake wrote (`Atlas`), a `json` entry, `preload`ed
//   ground  metres: the height of the flat ground, which no stem, stalk or card goes below; a plant rooted above it, in
//           a pot or a basket, hangs down to it
//   pages   the catalogue's name of its pages, a `.ktx2` texture entry
//   kinds   the kinds whose rows are plants
//   cut     the alpha, 0 to 1, under which a card's picture is cut away
//   stems   `{ sides, rough, steps }`: the sides of a stem's tube, its roughness, and the points a piece of stem is
//           drawn as (`plants3d.turtle.ts`)
//   workers how many workers the browser half grows and draws the plants in (`plants3d.plugin.ts`, Workers)
//   bake    `{ page, gutter }`: the pages' pixels square and the clear pixels round each picture, for the bake
//   mods    the shapes plants grow on (`addons/scenemanager`'s mods):
//             solids     many, the server's: `(w) → Solid[]`, the shapes standing in the truth, each `{ id, word, shape }`
//             seen       many, the page's: `(plugins) → { solids, url }`, the same as this page's rows have them, and the
//                        module plants3d's workers load to meet them, whose `behaviors()` they take
//             behaviors  many: `() → { <word>: Behavior }`, how a point meets a solid of each word, `near(shape, p)` →
//                        `Near` (`plants3d.turtle.ts`), the nearest point of its surface, its way out there and how far,
//                        below 0 inside it, and `shift(shape, by)`, the shape moved by `by` metres; a later one's word
//                        takes the place of an earlier one's
//           shapes3d delivers all three (`shapes3d.plants3d.ts`). With none named, a plant meets nothing but the ground.
//           A solid of a word no behavior is delivered for throws, naming the word.
//             words      many: `() → { url, grows, jobs, reckon? }`, growth and job words besides plants3d's own,
//                        and how a plant's counts move each step in place of plants3d's (`plants3d.words.ts`)
//
// plants3d grows nothing by itself: it has no kind and no rule. A game's rule changes a plant with these:
//   grow(me, w, days)    the plant `days` older
//   give(me, name, value)   the condition `name` is `value` from the plant's age on: kept on `got`, one given twice at
//                        one age keeping only the last
//   tend(me, w, job, id)  gives it the sheet's job `job` at the module `id` (a stem piece's or a card's, from
//                        `layout`, or from the page's `parts`): kept on `tends` with its age. One the plant as it is
//                        cannot take throws, saying why.
//   stood(me, id, was, now)   the shape `id` stood as `was` until now and stands as `now` from the plant's age on,
//                        each `{ word, shape }` or null where it is not there: kept on `met`, where a shape moved twice
//                        at one age keeps only its last place
//   moved(me, w, to)     the plant moved to `to`, its `pos`, with its past: every shape it met, and every one standing
//                        now, is kept on `met` where it stood to the plant until now, and as it stands from now on
//   refusal(w, me, job, id)   why it cannot take that job there, or undefined when it can, for a game asked by a
//                        seat, which refuses what a seat asks for wrongly instead of throwing
//   layout(w, me)        the plant as it is now, `{ str, stems, cards, counts, states }`: its string, each stem's
//                        line, radius and colour, and the module each piece of it is, each card's module, set and
//                        place, its counts and the states it is in
import type { Row, W } from '#engine/engine.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { gotAt, growing as grownOn, piece, refusal as refused, timeOf, type Counts, type Grown, type Str, type Time, type Weakness } from './plants3d.rules.ts'
import { compileDraw, draw, type Ask, type Card, type Near, type Stem, type Vec } from './plants3d.turtle.ts'
import { joined, plantOf, type Delivered, type Numbers, type Plant, type States, type Words } from './plants3d.words.ts'

export type Pictures = { file: string; letters: string; pixels: number; rough: number; fold: number; curl?: number; crossed?: number }
export type Entry = { pictures: Record<string, Pictures>; words: Record<string, Numbers>; weaknesses: string[]; states: States }
export type Sheet = { jobs: Record<string, Numbers>; weaknesses: Record<string, Weakness>; plants: Record<string, Entry> }

// A shape a plant meets, `{ id, word, shape }`: the row it is (a shapes file's count down from −1), its word and its
// numbers; and how a point meets one of a word.
export type Solid = { id: number; word: string; shape: any }
// A shape a plant met, as it stood then: `{ id, age, solid }`, `solid` null when it was taken away.
export type Met = { id: number; age: number; solid: { word: string; shape: any } | null }
export type Behavior = { near: (shape: any, p: Vec) => Near; shift: (shape: any, by: Vec) => any }
export type Behaviors = Record<string, Behavior>
export type Seen = { solids: Solid[]; url: string }

// The nearest of the solids to a point, by each one's word's behavior.
export function nearest(solids: Solid[], behaviors: Behaviors): (p: Vec) => Near | undefined {
  const met = solids.map(s => {
    const b = behaviors[s.word]
    if (!b) throw new Error(`plants3d has no behavior for a solid of the word ${s.word}: no plugin world.plants3d.mods.behaviors names delivers it`)
    return { b, shape: s.shape }
  })
  return p => {
    let best: Near | undefined
    for (const { b, shape } of met) {
      const n = b.near(shape, p)
      if (!best || n.gap < best.gap) best = n
    }
    return best
  }
}

// Where one picture lies on the pages: its layer, `[x0, y0, x1, y1]` as shares of the page from its top left, its
// width over its height, the height of the thing in it as a share of its height, and the share it fills.
export type Picture = { page: number; rect: [number, number, number, number]; aspect: number; extent: number; fill: number }
export type Atlas = { page: number; pages: number; file: string; plants: Record<string, Record<string, Picture[]>> }

// plants3d's words and those of every words mod the scene names, on the server.
export const wordsOf = (w: W): Words => joined(modsOf<() => Delivered>(w.world, 'plants3d', 'words').map(f => f()))

// What a plant is asked as it is grown and drawn, and `then(age, met)`, the shapes near it as they stood when it was
// `age` days old: each shape its `met` names as it last met it at or before that age, gone before it first met it,
// and every shape it never met as it stands now.
export type Asking = Ask & { then: (age: number, met: Met[]) => Ask['near'] }

export function asking(atlas: Atlas, plant: string, ground: Ask['ground'], solids: Solid[], behaviors: Behaviors): Asking {
  const placed = atlas.plants[plant]
  if (!placed) throw new Error(`plants3d: the atlas has no pictures of ${plant}: bake the game with it in the sheet`)
  return {
    ground,
    near: nearest(solids, behaviors),
    then: (age, met) => {
      const named = new Set(met.map(m => m.id))
      const stood = new Map<number, Solid | null>()
      for (const m of met) if (m.age <= age) stood.set(m.id, m.solid && { id: m.id, ...m.solid })
      return nearest([...solids.filter(s => !named.has(s.id)), ...[...stood.values()].filter((s): s is Solid => s !== null)], behaviors)
    },
    count: set => {
      const list = placed[set]
      if (!list) throw new Error(`plants3d: ${plant} has no pictures ${set}`)
      return list.length
    },
    shape: (set, which) => placed[set][which],
  }
}

// The catalogue's name of the grown file a plant's history starts from: its row's `grown`, or, for a cutting, the
// grown file of the plant it was taken from; undefined when it starts from a seed.
export const origin = (row: Record<string, any>): string | undefined => (row.taken ? origin(row.taken.from) : row.grown)

// The plant grown, from `from` when given (the grown file `origin` names), the `id` its next new module takes and its
// counts: a plant with a `sense` entry drawn before each step, so its rules read what it senses. A cutting is grown on
// from the piece taken from the plant it came from, grown where that plant stood, with that plant's counts then.
export function growingOn(plant: Plant, row: Record<string, any>, ask: Asking, steps: number, from?: Grown): { str: Str; next: number; counts: Counts } {
  let start = from
  if (row.taken) {
    const t = row.taken
    if (t.from.plant !== row.plant) throw new Error(`plants3d: the row is the plant ${row.plant}, and it was taken from ${t.from.plant}`)
    const parent = growingOn(plant, t.from, ask, steps, from)
    start = { plant: row.plant, age: t.from.age, next: parent.next, str: piece(parent.str, plant, t.job, t.id), counts: parent.counts }
  } else if (from && from.plant !== row.plant) throw new Error(`plants3d: the row is the plant ${row.plant}, and its grown file ${row.grown} is ${from.plant}`)
  const compiled = compileDraw(plant.draw, plant.jobs)
  const senses = Object.values(plant.draw).some(e => 'sense' in e)
  const root: Vec = [row.pos[0], row.pos[1], row.pos[2]]
  // sensing before a step, among the shapes as they stood then
  const sense = (str: Str, time: Time) => { draw(str, compiled(time), root, row.rot, { ...ask, near: ask.then(time.year * plant.year + time.day, row.met) }, steps) }
  return grownOn(plant, row.age, row.tends, row.got, senses ? sense : undefined, start)
}

export const growing = (plant: Plant, row: Record<string, any>, ask: Asking, steps: number, from?: Grown): Str => growingOn(plant, row, ask, steps, from).str

// The plant grown and drawn, with its counts and the states it is in at its age.
export function laid(plant: Plant, row: Record<string, any>, ask: Asking, steps: number, from?: Grown): { str: Str; stems: Stem[]; cards: Card[]; counts: Counts; states: string[] } {
  const { str, counts } = growingOn(plant, row, ask, steps, from)
  const time = timeOf(plant, row.age, gotAt(row.got, row.age), counts)
  const { stems, cards } = draw(str, compileDraw(plant.draw, plant.jobs)(time), [row.pos[0], row.pos[1], row.pos[2]], row.rot, ask, steps)
  return { str, stems, cards, counts, states: [...time.states] }
}

// What a plant of the truth is asked as it is drawn: its ground, the shapes the scene's mods hand, its pictures.
function askOf(w: W, me: Row): Asking {
  const { solids, behaviors } = shapesOf(w)
  const ground: number = w.world.plants3d.ground
  return asking(json(w, w.world.plants3d.atlas) as Atlas, me.data.plant, () => ground, solids, behaviors)
}

// The shapes the scene's mods hand, and how a point meets each word.
function shapesOf(w: W): { solids: Solid[]; behaviors: Behaviors } {
  return {
    solids: modsOf<(w: W) => Solid[]>(w.world, 'plants3d', 'solids').flatMap(f => f(w)),
    behaviors: Object.assign({}, ...modsOf<() => Behaviors>(w.world, 'plants3d', 'behaviors').map(f => f())),
  }
}

// The grown file a plant's history starts from (`origin`), or nothing when it starts from a seed.
const grownOf = (w: W, me: Row): Grown | undefined => {
  const name = origin(me.data)
  return name === undefined ? undefined : json(w, name)
}

// The row's plant, put together from its words.
const plantFor = (w: W, me: Row): Plant => plantOf(json(w, w.world.plants3d.sheet), w.world.plants3d.sheet, me.data.plant, wordsOf(w))

export function layout(w: W, me: Row) {
  return laid(plantFor(w, me), me.data, askOf(w, me), w.world.plants3d.stems.steps, grownOf(w, me))
}

export function grow(me: Row, _w: W, days: number) {
  me.data.age = me.data.age + days
}

export function give(me: Row, name: string, value: number) {
  const got: { name: string; age: number; value: number }[] = me.data.got
  me.data.got = [...got.filter(g => g.name !== name || g.age !== me.data.age), { name, age: me.data.age, value }]
}

// The plant as its row has it now, grown.
const now = (w: W, me: Row): { plant: Plant; str: Str } => {
  const plant = plantFor(w, me)
  return { plant, str: growing(plant, me.data, askOf(w, me), w.world.plants3d.stems.steps, grownOf(w, me)) }
}

export function refusal(w: W, me: Row, job: string, id: number): string | undefined {
  const { plant, str } = now(w, me)
  return refused(str, plant, job, id)
}

export function tend(me: Row, w: W, job: string, id: number) {
  const why = refusal(w, me, job, id)
  if (why) throw new Error(`plants3d: ${me.data.plant} row ${me.id} cannot take a ${job} at module ${id}: ${why}`)
  me.data.tends = [...me.data.tends, { job, id, age: me.data.age }]
}

export function stood(me: Row, id: number, was: Met['solid'], now: Met['solid']) {
  const met: Met[] = me.data.met
  const first = met.some(m => m.id === id) ? [] : [{ id, age: 0, solid: was }]
  // a shape moved again at the same age keeps only where it was moved last
  me.data.met = [...met.filter(m => m.id !== id || m.age !== me.data.age), ...first, { id, age: me.data.age, solid: now }]
}

export function moved(me: Row, w: W, to: Vec) {
  const { solids, behaviors } = shapesOf(w)
  const age: number = me.data.age, from: Vec = me.data.pos
  const by: Vec = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  // where a shape stood to the plant before, now that the plant stands at `to`
  const back = (s: Met['solid']) => {
    if (!s) return null
    const b = behaviors[s.word]
    if (!b) throw new Error(`plants3d has no behavior for a solid of the word ${s.word}: no plugin world.plants3d.mods.behaviors names delivers it`)
    return { word: s.word, shape: b.shift(s.shape, by) }
  }
  const met: Met[] = me.data.met
  const named = new Set(met.map(m => m.id))
  const ids = new Set([...named, ...solids.map(s => s.id)])
  const standing = (id: number) => {
    const s = solids.find(s => s.id === id)
    return s ? { word: s.word, shape: s.shape } : null
  }
  me.data.met = [
    ...met.filter(m => m.age < age).map(m => ({ ...m, solid: back(m.solid) })),
    ...solids.filter(s => !named.has(s.id)).map(s => ({ id: s.id, age: 0, solid: back({ word: s.word, shape: s.shape }) })),
    ...[...ids].map(id => ({ id, age, solid: standing(id) })),
  ]
  me.data.pos = [...to]
}
