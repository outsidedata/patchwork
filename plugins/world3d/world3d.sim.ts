// world3d: a place, as the library's pro-ng builds it, in a scene. A scene names its place and world3d hands every
// file pro-ng wrote for it to the plugin that uses it: the place is drawn and its moving things played by world3d's
// browser half (`world3d.plugin.ts`), and what is walked on, the ways, the looks, the course table and the hollows go
// to shapes3d, nav3d, supershader3d and lod3d through world3d's mods. The game adds its player and the things with
// rules of their own; nothing of the place is wired by hand. It has no row and no rule.
//
// `world.world3d` holds `place`, which the bake writes, and the game's kinds the place's living things are rows of:
// `people`, in a scene whose place has people, `animals`, `{ <animal>: <kind> }`, the kind each animal of the place is
// a row of, in one whose place has animals, and `bugs`, in one whose place has bugs. Every other setting of the place is its world file (`WORLD`, below), the root
// solver's `w3d_world` (the library's stronghold/src/lib/util/world.mjs), and every line of the scene that follows
// from the place the bake writes too (`world3d.bake.ts`). What a scene must hold is `world3d.standard.ts`, checked as
// the page starts; a scene missing any of it is older than its bake's files, and is baked again.
//   place  the place's name, pro-ng's for it (`smallville.town`): every file of it is an entry of the scene's loader
//          catalogue named the place, a dot and the part (`entry(world, part)`), each as pro-ng's build names the
//          file, `<place>.<part>.json` for the json ones and `<place>.glb` for the glb.
//
// The world file, `<place>.world` (`World`), each key one thing, which a game sets by an override `w3d_world.<key>` in
// its place's overrides file:
//   outdoor, indoor  the look in no room, and in a room whose solver gives it no look of its own (`Look`,
//          `world3d.rooms.ts`)
//   rooms  `{ distance, hops }`: the camera's room is the deepest shape holding it, and only it and the rooms `hops`
//          steps or fewer from it over `connected` (1: the rooms it is connected to), and the outdoors where one of them
//          fewer than `hops` steps out is `outside`, are drawn (`world3d.drawn.ts`); no room whose box stands further
//          than `distance` metres from the camera is.
//   lamps  `{ distance, hops, casters }`: the lamps of the rooms `hops` steps or fewer from the camera's room shine,
//          none of a room past `distance`; of each room's lamps that cast a shadow the brightest `casters` cast.
//   areas  `{ reach }`: an area further than `reach` metres from the camera is not drawn, nor anything under it
//          (`world3d.areas.ts`).
//   sunbeam  `{ reach }`: how far back toward the sky, metres, shadow3d's room part reaches from a room with a way out
//          (`letIn`, `world3d.plugin.ts`).
//   sky, time  the sky plugin, its settings and its clock: the bake writes them as the scene's `world.<plugin>`,
//          `prefabs.<plugin>` and `world.world3d.mods.sky`.
//   lights3d  lights3d's settings: the bake writes them as `world.lights3d` and lists lights3d; with none, neither.
//   lightmap  each room's lamps baked into a light map of its own (`world3d.lightbake.ts`); with none, no light map. Its
//          `kept` is how many rooms' light maps the page holds on the GPU at once (`world3d.lightmap.ts`).
// The player starts at the nav place the place's overrides file marks `world3d_playerStart` (`playerStart`).

// The parts, `PARTS`, each an entry of its type, `preload`ed:
//   glb      `binary`: the place's geometry, every mesh of it in one glb, and its moving things' skin, animations and
//            morph targets (`world3d.place.ts`, the glb), drawn by the browser half.
//   looks    `json`: supershader3d's looks file of every material the place draws, handed to it by the `looks` mod
//            (`world3d.supershader3d.ts`). Its pictures are entries of their own, each named as the file names it.
//   clips    `json`: each moving thing's clips, `{ things: [{ thing, kind, clips: { <clip>: { about, how, start, loop,
//            seconds, animation? | poses? } } }] }` (`world3d.place.ts`, the clips), played by the browser half.
//   shapes3d `json`: shapes3d's shapes file, `{ kinds, shapes }`, what a body walks on and bumps into, handed to it by
//            the `shapes` mod (`world3d.shapes3d.ts`).
//   nav      `json`: nav3d's graph of the place's ways, handed to it as the graph `place` by the `graphs` mod
//            (`world3d.nav3d.ts`).
//   hollows  `json`: `[{ at, half }]`, a box round each building standing at elevation 0, handed to lod3d by the
//            `hollows` mod (`world3d.lod3d.ts`), so no grass, tree or stone is drawn inside one.
//   effects  `json`: `{ spawns: [{ effect, at, dir, node? }] }`, particle3d effects that burn for as long as the place
//            is drawn, each emitted by the browser half once particle3d holds every effect they name; one with a
//            `node` (a joint of the glb's skin) goes with that joint as the clips and poses move it.
//   crowd    `json`: the people the place's solvers made (stronghold's NAV.md, written by pro-ng's `town_nav.py`):
//            `verbs`, `[{ id, clips, type }]`, each verb's clips by the names the game's bodies play them by and its
//            type, `loiter`, done parked at a landmark, or `transfer`, done on a course between landmarks;
//            `activities`, `[{ id, verbs }]`; `landmarks`, `{ <whole name>: { at, yaw, activities } }`, where a
//            person's feet stand there, [x, y, z] metres, the way it faces, crowd3d's yaw, and the ids of the
//            activities done starting there; and `people`, `[{ person, model, chains, activities? }]`, each a
//            model a game draws by that name, its chains, each a list of landmarks by their whole names, and the
//            verbs it does in place of an activity's own, by the activity's id. The `world3d` row spawns them
//            (People, below).
//   hairs    `json`: the hair its kit things grow, `{ hairs, grows: [{ hair, thing, row, part, number }] }` (pro-ng's
//            `<place>.hairs.json`): each part that grows hair by its thing's row among the kit things and its number
//            in it, which the glb's kit vertices carry (their `lookInfo`'s second and third). A place that grows hair
//            has hair3d grow it on world3d's wearers through world3d's `skins` mod (`world3d.hair3d.ts`).
//   interactions `json`: the kit things a player can use (pro-ng's `<place>.interactions.json`, Interactions, below).
//            A place with no usable thing has an empty one.
// and, of a stronghold place, its rooms (`ROOMS`) and its world (`WORLD`); and, each exactly where the place holds some
// (`LIVES`), catalogued as `<place>.animals` and `<place>.bugs`:
//   animals  `json`: the animals the place's solvers made (pro-ng's `town_nav.py`), their own list beside the people's,
//            never in it: `verbs`, `[{ id, type }]`, the animals' own verbs (the library's animals.mjs), never
//            the people's; `activities`, `[{ id, verbs }]`; `landmarks`, `{ <whole name>: { at, yaw, activities } }`, where
//            an animal stands, as a landmark is where a person stands; and `animals`, `[{ animal, model, clips, chains,
//            activities? }]`, each its body and its own clips for each verb, `{ <verb>: [clip] }`, by the game's animals
//            table (every animal is its own: no two share a skeleton or a clip's name), its chains of dens. The `world3d` row spawns
//            them (Animals, below).
//   bugs     `json`: the bugs the place's solvers made: `landmarks`, `{ <whole name>: { at } }`, and `bugs`, `[{ bug, home,
//            kinds }]`, each the bugs of the game's bug sheet it may be, by the game's bugs table. No verbs, no
//            activities, no chains. The `world3d` row spawns them (Bugs, below).
// A scene whose catalogue lacks any of them stops as the page starts (`world3d.standard.ts`).
//
// People. A scene whose place has people has `world.world3d.people`, the kind each person is a row of, and one
// `world3d` actor: world3d gives both, the kind `person` on npc3d's `npc` (`world3d.scene.json`), and a scene names its
// own kind over it. A game that wants some people to be another kind names a plugin `world.world3d.mods.people`, whose
// export `people(w, person)` gives the kind of each person of the crowd file (`Person`, the solver's record as it is):
// a kind or undefined, `world.world3d.people` for undefined. With no such mod every person is `world.world3d.people`.
// A kind the scene's sim has not got is a warning, and no person of it is made. On its first step the `world3d` row
// spawns, over its kind's prefab, a row for each person,
// standing still at the first landmark of its first chain: `pos` and `to` the landmark's `at`, `yaw` its yaw, `body`
// its model, `clip` a clip of the first loiter verb the landmark has for it, any of the verb's at random (the
// prefab's with none),
// `chains`, `activities` its own verbs, `at` the landmark it is at, `going` the one it is at or going to, and
// `transfer` the transfer activity it does on a course ('' before one). It marks itself `peopled`, so it spawns them
// once. What a person then does is its kind's: an npc3d kind on world3d's behaviours (`world3d.npc3d.ts`), `loiter`
// and `transfer`.
//
// Animals. A scene whose place has animals has `world.world3d.animals`, `{ <animal>: <kind> }`, the kind each animal is
// a row of, which world3d gives and a scene names its own over; an animal with no kind, or a kind the sim has not got,
// is a warning, and that animal is not made. On its first
// step the `world3d` row spawns, over that kind's prefab, a row for each animal, as it spawns a person: standing still
// at the first den of its first chain, `pos` and `to` the den's `at`, `yaw` its yaw, `body` its model, `clip` one of its
// own clips of the first loiter verb the den has for it, at random (the prefab's with none), `chains`,
// `activities` its own verbs, `clips` its own clips of each verb, `at`, `going` and `transfer`. What an animal then does is its kind's: an npc3d kind on
// world3d's animal behaviours (`world3d.npc3d.ts`), `den` and `prowl`, which read the animals file and never the crowd
// file.
//
// Bugs. A scene whose place has bugs has `world.world3d.bugs`, the kind each bug is a row of (bugs3d's,
// `world.bugs3d.kinds`), which world3d gives and a scene names its own over; a kind the sim has not got is a warning. On its first step the `world3d` row spawns, over that kind's prefab, a row for each bug:
// `bug` one of its `kinds` at random, `home` and `pos` its home's `at`. What it does then is bugs3d's: nothing
// controls it.
//
// Interactions. A kit thing whose kind says it can be used (its `<kind>.interactions.json`, the library's pro-ng
// KIT.md "Interactions") is in the place's interactions file, by its whole name (`world3d.interactions.ts` holds the
// file's shape and the sums). The `world3d` row holds each one as `things: { <whole name>: { state, t } }`, its state
// and the seconds into that state's clip, set to its start state at the clip's end on the row's first step; every
// step after, a thing whose `t` is short of its clip's seconds goes on by the step's `dt`, and `stirred` counts the
// steps on which one did. `offered(w, by)` is the thing a row standing at its `pos` and facing its `yaw` may use, the
// one within its `reach` most square in front of it; `interact(w, by)` uses it: the thing goes to its `next` state, its
// clip started at the moment whose pose is nearest the pose it stands in, so a door used as it swings turns back and
// never jumps. A link (a place of the nav file whose data names a `world3d_trigger` and a `world3d_target`, two things' whole names,
// which the solver that placed both wrote) makes the target the trigger's: `interact` on the trigger uses each of its
// targets with it, and a target is never offered. A game's player calls `interact` from an act of its own (demo_world3d's `use`, on E). The bones that
// move a thing's walk shapes carry them: shapes3d's `carry` mod is world3d's (`world3d.shapes3d.ts`), which turns each
// file shape the place's shapes file ties to a bone (its `bone`) by the pose the row's `{ state, t }` gives, as the
// page turns the bone. The page holds each thing's clip at the row's `t` (`world3d.plugin.ts`), and world3d's ui mod shows the
// word of the thing offered (`world3d.ui.ts`).
//
// The scene's side: every line `world3d.standard.ts` lists.
import type { Kind, Row, W } from '#engine/engine.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { warn } from '#addons/warnings/warnings.addon.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { linksOf, offered as offeredOf, placed, used, type Interactions, type Links } from './world3d.interactions.ts'
import type { Look } from './world3d.rooms.ts'

export const PARTS = ['glb', 'looks', 'clips', 'shapes3d', 'nav', 'hollows', 'effects', 'crowd', 'hairs', 'interactions'] as const
// the parts catalogued exactly where the place holds some
export const LIVES = ['animals', 'bugs'] as const
export type Part = (typeof PARTS)[number]

// The crowd file (People, above).
export type Verb = { id: string; clips: string[]; type: 'loiter' | 'transfer' }
export type Activity = { id: string; verbs: string[] }
// a point a person stands at, the way it faces there, and the activities done starting there
export type Landmark = { at: number[]; yaw: number; activities: string[] }
export type Person = { person: string; model: string | string[]; chains: string[][]; activities?: Record<string, string[]> }
export type Crowd = { verbs: Verb[]; activities: Activity[]; landmarks: Record<string, Landmark>; people: Person[] }

export const crowdOf = (w: W): Crowd => json(w, entry(w.world, 'crowd'))

// The animals file (Animals, above): the people's shapes under the animals' own names.
export type Den = Landmark
export type Animal = { animal: string; model: string; clips: Record<string, string[]>; chains: string[][]; activities?: Record<string, string[]> }
export type AnimalVerb = { id: string; type: Verb['type'] }
export type Animals = { verbs: AnimalVerb[]; activities: Activity[]; landmarks: Record<string, Den>; animals: Animal[] }
export const animalsOf = (w: W): Animals => json(w, entry(w.world, 'animals'))

// The bugs file (Bugs, above).
export type Bug = { bug: string; home: string; kinds: string[] }
export type Bugs = { landmarks: Record<string, { at: number[] }>; bugs: Bug[] }
export const bugsOf = (w: W): Bugs => json(w, entry(w.world, 'bugs'))

// The verbs of `type` a person does for an activity: its own for it (`own`, by the activity's id), else the activity's.
// An animal's the same, of the animals file.
export function verbsOf<V extends { id: string; type: Verb['type'] }>(crowd: { verbs: V[]; activities: Activity[] }, activity: string, own: Record<string, string[]>, type: Verb['type']): V[] {
  const ids = own[activity] ?? crowd.activities.find(a => a.id === activity)!.verbs
  return ids.map(id => crowd.verbs.find(v => v.id === id)!).filter(v => v.type === type)
}

// The activities of a landmark a person has verbs of `type` for.
export const activitiesAt = (crowd: Crowd, landmark: string, own: Record<string, string[]>, type: Verb['type']): string[] =>
  crowd.landmarks[landmark].activities.filter(a => verbsOf(crowd, a, own, type).length)

// The activities of a den an animal has verbs of `type` for.
export const activitiesOfDen = (animals: Animals, den: string, own: Record<string, string[]>, type: Verb['type']): string[] =>
  animals.landmarks[den].activities.filter(a => verbsOf(animals, a, own, type).length)

// The name of the nav3d graph of the place's ways.
export const GRAPH = 'place'

// The part of a stronghold place that holds its rooms (`world3d.rooms.ts`).
export const ROOMS = 'rooms'

// The part that holds the place's areas, pro-ng's `<place>.areas.json` (`world3d.areas.ts`).
export const AREAS = 'areas'

// The part of a stronghold place that holds its world, the root solver's `w3d_world` (the header's world file).
export const WORLD = 'world'

// The light map's settings (`world3d.lightbake.ts`).
export type Lightmap = {
  texels: number
  meshes: Record<string, { texels: number }>
  padding: number
  charts: { maxCost: number }
  pack: { bruteForce: boolean }
  zstd: number
  facing: number
  bias: number
  lamp: { radius: number; rays: number }
  ao: { rays: number; reach: number }
  // the rooms whose light maps the page holds at once, a whole number of 1 or more
  kept: number
}

// The world file (the header's).
export type World = {
  outdoor: Look
  indoor: Look
  rooms: { distance: number; hops: number }
  lamps: { distance: number; hops: number; casters: number }
  areas: { reach: number }
  sunbeam: { reach: number }
  sky: { plugin: string; settings: Record<string, unknown> }
  time: Record<string, unknown>
  lights3d?: Record<string, unknown>
  lightmap?: Lightmap
}

// The catalogue entry of the scene's place's part.
export const entry = (world: Record<string, any>, part: Part | (typeof LIVES)[number] | typeof ROOMS | typeof AREAS | typeof WORLD) => `${world.world3d.place}.${part}`

// The place's world file.
export const worldOf = (w: W): World => json(w, entry(w.world, WORLD))

// The player's start: the place of the nav graph whose data says `world3d_playerStart`, which the place's overrides
// file sets (`"<its whole name, dots for slashes>.world3d_playerStart": true`), for any kind to read.
type NavPlace = { point: { at: number[] }; data?: Record<string, any> }
// A place that marks none starts the player at the place's (0, 0, 0), with a warning.
export function playerStart(w: W): { at: number[] } {
  const nav: { places: NavPlace[] } = json(w, entry(w.world, 'nav'))
  const p = nav.places.find(q => q.data?.world3d_playerStart === true)
  if (!p) {
    warn({ from: 'world3d', at: `world3d's place ${w.world.world3d.place}`, what: `no place of ${entry(w.world, 'nav')} says world3d_playerStart, so the player starts at the place's 0, 0, 0`, fix: 'mark the start in the place\'s overrides file ("<its whole name, dots for slashes>.world3d_playerStart": true) and bake the place again' })
    return { at: [0, 0, 0] }
  }
  return { at: [...p.point.at] }
}

// whether the scene's sim has `kind` (`world.scenemanager.known`, `addons/scenemanager`): one it has not is a warning,
// naming what world3d would have made of it, and none is made
function made(w: W, kind: string, what: string): boolean {
  const known: string[] | undefined = w.world.scenemanager?.known
  if (!known || known.includes(kind)) return true
  warn({ from: 'world3d', at: `world3d's place ${w.world.world3d.place}`, what: `the scene names the kind ${kind} for its ${what}, which the scene's sim has not, so none is made`, fix: `name a kind the sim has in the scene, or take the line out so world3d gives its own` })
  return false
}

// The place's interactions file (Interactions, above).
export const interactionsOf = (w: W): Interactions => json(w, entry(w.world, 'interactions'))

// The `world3d` row of the truth, which holds every interactive thing's state.
const rowOf = (w: W): Row | undefined => w.all('world3d')[0]

// The place's links, from its nav file (Interactions, above): each trigger's targets.
export const linksIn = (w: W): Links => linksOf((json(w, entry(w.world, 'nav')) as { places: NavPlace[] }).places)

// The interactive thing `by` is offered, standing at its `pos` and facing its `yaw`: its whole name, or undefined. A
// link's target is never offered.
export function offered(w: W, by: Row): string | undefined {
  const file = interactionsOf(w)
  if (!rowOf(w)?.data.things) return undefined
  return offeredOf(file.things, linksIn(w), by.data.pos as number[], (by.data.yaw as number | undefined) ?? 0)
}

// `by` uses the thing it is offered, if any: the thing goes to its next state, from where it stands now, and so does
// each target it is the trigger of. Its whole name, or undefined where it was offered none.
export function interact(w: W, by: Row): string | undefined {
  const name = offered(w, by)
  if (!name) return undefined
  const file = interactionsOf(w)
  const row = rowOf(w)!
  const things = { ...row.data.things, [name]: used(file.things[name], row.data.things[name]) }
  for (const target of linksIn(w)[name] ?? []) things[target] = used(file.things[target], row.data.things[target])
  row.data.things = things
  return name
}

// The `world3d` row: the place's people spawned on its first step (People, above), and its interactive things held
// (Interactions, above).
export const world3d: Kind = {
  tick(me, dt, w) {
    things(me, dt, w)
    if (me.data.peopled) return
    me.data.peopled = true
    if (w.world.world3d.animals) spawnAnimals(w)
    if (w.world.world3d.bugs) spawnBugs(w)
    if (!w.world.world3d.people) return
    const crowd = crowdOf(w)
    const pick = mod<(w: W, person: Person) => string | undefined>(w.world, 'world3d', 'people')
    const ok = new Map<string, boolean>()
    for (const p of crowd.people) {
      const kind = pick?.(w, p) ?? w.world.world3d.people
      if (!ok.has(kind)) ok.set(kind, made(w, kind, 'people'))
      if (!ok.get(kind)) continue
      const at = p.chains[0][0]
      const l = crowd.landmarks[at]
      const own = p.activities ?? {}
      // standing on a clip of the first loiter verb its landmark has for it, any of the verb's at random, until it
      // first thinks
      const verb = activitiesAt(crowd, at, own, 'loiter').flatMap(a => verbsOf(crowd, a, own, 'loiter'))[0]
      // its body: the one the game gives the person, or one of the game's list for it at random
      const body = typeof p.model === 'string' ? p.model : p.model[Math.floor(w.die() * p.model.length)]
      w.spawn(kind, {
        pos: [...l.at], to: [...l.at], yaw: l.yaw, body, ...(verb ? { clip: verb.clips[Math.floor(w.die() * verb.clips.length)] } : {}),
        chains: p.chains.map(c => [...c]), activities: { ...own }, at, going: at, transfer: '',
      })
    }
  },
}

// Each animal standing at the first den of its first chain (Animals, above).
function spawnAnimals(w: W) {
  const animals = animalsOf(w)
  for (const a of animals.animals) {
    const kind = w.world.world3d.animals[a.animal]
    if (kind === undefined) {
      warn({ from: 'world3d', at: `world3d's place ${w.world.world3d.place}`, what: `the place has the animal ${a.animal}, and world.world3d.animals gives it no kind, so it is not made`, fix: `give world.world3d.animals.${a.animal} a kind` })
      continue
    }
    if (!made(w, kind, `animal ${a.animal}`)) continue
    const at = a.chains[0][0]
    const d = animals.landmarks[at]
    const own = a.activities ?? {}
    const verb = activitiesOfDen(animals, at, own, 'loiter').flatMap(x => verbsOf(animals, x, own, 'loiter'))[0]
    const clips = verb ? a.clips[verb.id] : []
    w.spawn(kind, {
      pos: [...d.at], to: [...d.at], yaw: d.yaw, body: a.model, ...(clips.length ? { clip: clips[Math.floor(w.die() * clips.length)] } : {}),
      chains: a.chains.map(c => [...c]), activities: { ...own }, clips: structuredClone(a.clips), at, going: at, transfer: '',
    })
  }
}

// Each bug at its home, one of its kinds at random (Bugs, above).
function spawnBugs(w: W) {
  if (!made(w, w.world.world3d.bugs, 'bugs')) return
  const bugs = bugsOf(w)
  for (const b of bugs.bugs) {
    const at = bugs.landmarks[b.home].at
    w.spawn(w.world.world3d.bugs, { bug: b.kinds[Math.floor(w.die() * b.kinds.length)], home: [...at], pos: [...at] })
  }
}

// Each interactive thing held: on the row's first step each stands in its start state, its clip run to the end; each
// step after, each thing's clip runs on by dt to its end, and `stirred` goes up on each step one of them moved, so shapes3d reads the walk shapes their bones carry again.
function things(me: Row, dt: number, w: W) {
  const file = interactionsOf(w)
  if (!me.data.things) {
    me.data.things = Object.fromEntries(Object.entries(file.things).map(([name, thing]) => [name, placed(thing)]))
    me.data.stirred = 0
    return
  }
  let stirred = false
  let next: Record<string, { state: string; t: number }> | undefined
  for (const [name, held] of Object.entries(me.data.things as Record<string, { state: string; t: number }>)) {
    const thing = file.things[name]
    const seconds = thing.clips[thing.states[held.state].clip].seconds
    if (held.t >= seconds) continue
    next ??= { ...(me.data.things as Record<string, { state: string; t: number }>) }
    next![name] = { state: held.state, t: Math.min(seconds, held.t + dt) }
    stirred = true
  }
  if (next) me.data.things = next
  if (stirred) me.data.stirred = (me.data.stirred as number) + 1
}

