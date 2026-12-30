// world3d's bake, run on node by a game's bake file (`games/<game>/assets/<game>.bake.ts`, core's `yarn bake <game>`)
// and never loaded by a page: a place made into every file world3d draws it from. A game's bake holds its places,
// one entry each, and one call, as it holds one call to anim's `bakeRig`; world3d does the rest:
//
//   const PLACES: Place[] = [
//     { stronghold: 'diner', folder: 'diner', scene: 'diner.scene.json', field: 'diner/diner.field.json' },
//   ]
//   export default async (tools: Tools) => {
//     await bakePlaces(tools, GAME, PLACES, process.argv[3])
//   }
//
//   bakePlaces(tools, game, places, scene?)
//       every place of `places`, in order, by `bakePlace`; with `scene` (`yarn bake <game> <scene>`), the places whose
//       `scene` or one of whose `scenes` is `<scene>.scene.json` alone, and a scene no place names throws, naming the
//       scenes that have one.
//       Hands back the places it baked.
//   bakePlace(place, tools, game)
//       the place `place` (`Place`): a scene of the library's pro-ng/scenes (`pro`, without its `.json`) built by
//       pro-ng's build, or a stronghold solver's run (`stronghold`, the solver's key) built by stronghold's
//       (`stronghold/build.mjs`: the run, compiled into a pro-ng scene, then pro-ng's steps), exactly one of the two;
//       its files (`files`) written into `folder` (under the game's `assets`), its pictures into `folder/looks/`, listed
//       in the catalogue of the game's scene file `scene` (beside `assets`) and of each scene file of `scenes`, the other
//       scenes that draw the same place (mech's beats scene, the outpost's world), and its flatten laid into the field `field`
//       (under `assets`; a place with no `field` stands on no land, gameruntime's). What the place holds is written into its
//       world file as `holds` (`held`), and no scene line of world3d's is written: world3d gives a scene of the place
//       its lines as it loads (`world3d.scenemanager.ts`). A stronghold
//       place with `at` is laid on the land of its field: its solver is handed the field,
//       its own earlier layers taken out, and the point [x, z] on it its (0, 0) stands at (its asks' `ground`, the
//       library's stronghold/src/lib/util/ground.mjs, which makes the land with core's own terrain3d,
//       `PATCHWORK_CORE`), and the layer it hands back is the place's painted layer. A stronghold place's `overrides`
//       (under `assets`) is its override strings, `{ "<key chain>": value }`, handed to its solver in its asks: among them
//       the one marking where the player starts (`"<nav place's whole name, dots for slashes>.world3d_playerStart":
//       true`), and any of its world's keys (`"w3d_world.<key>": value`). The bake reads nothing of its own from a
//       scene file.
//       Its looks file is supershader3d's (`bakeLooks`). A place giving `materials`, materials of the game's own drawn
//       in the place's one looks file (a thing the game places in it), has its looks file composed by the bake's `looks`
//       tool instead: the place's materials as the library's sheets give them (`pro-ng/materials.mjs`), in the order
//       pro-ng wrote them so every vertex keeps its number, then the game's.
//       The bake's `--skip` (`tools.skip`, `SKIPS` of scripts/bake.ts) leaves parts of the place as they are in the game:
//       each file's word is `SKIP`'s; the build is handed `model`, `nav` and `rooms` and is not run with all three; `crowd`
//       leaves out the crowd step (with `nav` skipped and `crowd` not, it fills the game's own crowd file again), `model`
//       the looks and stack, `lightmap` the light bake. A skipped part's file the game has not got throws before any
//       file of the place is written (`lacking`).
//       A place whose world file gives `lightmap` has its lamps baked into its light maps (`world3d.lightbake.ts`), after
//       its files are copied in, and its two light map files catalogued (`<place>.lightmap`, `<place>.lightmapbin`).
//   held(content, lights3d)
//       the words of what a place holds, `holds` of its world file: `people`, `animals`, `bugs`, `things` (usable
//       things), `hair`, `lights3d`, `physics` (its root solver gave `w3d_physics`) and `terrain3d` (a stronghold place standing on its solver's own terrain3d field,
//       `<solver>/<name>.terrain3d.json` of the library's stronghold/solvers, handed in as a game's `field` at [0, 0] and
//       written, cut, as `<place>.terrain3d.json` beside the place's other files) and `ocean3d` (that field gives the sea's
//       numbers, its `ocean3d`, which are written into the world file; it comes before `terrain3d`, so its block's
//       `seabed` stands) and `lod3d` (a stronghold place whose solver has LOD3D settings, below), each a block of
//       `world3d.scene.json`.
//   the solver's LOD3D settings
//       a stronghold solver's own, `<solver>/<name>.lod3d.json` of the library's stronghold/solvers: `world.lod3d`'s
//       fields, and `items`, the kit item each row of its `item` layers is, as an items sheet gives it
//       (`scripts/items.ts`). It is copied as `<place>.lod3d.json` beside the place's other files, its items built into
//       `lod3d/` there with their materials in the place's looks file, and each model a layer's `mesh.asset` names
//       copied there from the solver's folder, `<asset>.glb`. world3d's scene mod lays it under the scene. The
//       solver's own file is never written, and a place whose solver has none is baked with none.
//   scattered(assets, url, name, settings?)
//       the scene's catalogue `assets` with those settings, their items and their models in it, an earlier bake's taken
//       out first. A model's entry has the name its layer gives it, and one the scene has under that name stands.
//   animals and bugs
//       a place's animals given bodies and clips, and its bugs their bugs of the sheet, from the game's tables
//       (`animaled`, `bugged`); an animal or a bug the game gives none of is a warning (`addons/warnings`) and is left
//       out of the baked file, and the bake goes on.
//   files(place)
//       every file of the place, `{ part?, file }`, from world3d's own parts (`world3d.sim.ts`): each of `PARTS`, the
//       rooms (`ROOMS`) and the world (`WORLD`) of a stronghold place, and the areas (`AREAS`), each catalogued as
//       `<place>.<part>`; and, not
//       catalogued, its terrain layer and a stronghold place's refusals. A part added to world3d's is copied and
//       catalogued by every game's bake with no line of the game's changed.
//       In a place in pieces (its root solver's `w3d_pieces`; `pieces`, `world3d.areas.ts`, handed in as `files(place,
//       pieces)`) the glb is one file a piece, `<place>.<n>.glb`, catalogued as `<place>.glb.<n>`, and the glbs of an
//       earlier bake are taken out of the folder and the catalogue.
//   catalogue(assets, url, name, place, pieces?)
//       the scene's catalogue `assets` with each catalogued file of the place an entry named as world3d reads it,
//       standing where the entry of its file stood, or after the rest, in the order of `files`.
//   `game` (`Game`): the game's `assets` folder (absolute), the `url` its catalogue names it by (`/games/<game>/assets/`),
//       and for a place with people its verbs table `verbs` (absolute: each verb's clips and each person's body, by
//       the names the rig `rig` gives them). With no `verbs`, the crowd file is left as the solver wrote it. The crowd
//       file is given its clips and bodies in the bake's scratch folder, before any file of the place is copied in.
//       Its decals table `decals` (absolute, `<game>.decals.json`, `scripts/decals.ts`) maps each word a picture the
//       place's kit things hang is named by (a poster's `Picture`) to a file of the game's own: the `decals` step writes
//       the place's `pictures` part as decal3d's marks and its `decals` part as decal3d's looks, and the scene files'
//       catalogues name each word's file `picture-<word>`, a `texture` at the game's own url. The library holds no
//       picture. A word the table does not map throws; a place that hangs pictures and a game with no table is a
//       warning, and none is baked in.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import type { Looks, Material, Skip, Tools } from '#scripts/bake.ts'
import type { Layer, Lod3d } from '#plugins/lod3d/lod3d.sim.ts'
import { AREAS, LIVES, PARTS, PHYSICS, ROOMS, WORLD, type World } from './world3d.sim.ts'
import { bakeLooks, listStack } from '#plugins/supershader3d/supershader3d.bake.ts'
import { bakeLight } from './world3d.lightbake.ts'
import { pieces as piecesOf } from './world3d.areas.ts'
import { section } from '#scripts/section.ts'
import { look, lookOf, mapped, pictureOf } from '#scripts/decals.ts'
import { warn } from '#addons/warnings/warnings.addon.ts'
import defaults from './world3d.scene.json' with { type: 'json' }

const root = path.join(import.meta.dirname, '..', '..')
export type Place = { pro?: string; stronghold?: string; folder: string; scene: string; scenes?: string[]; field?: string; at?: [number, number]; overrides?: string; materials?: Record<string, Material> }
export type Game = { assets: string; url: string; verbs?: string; rig?: string; animals?: string; bugs?: string; decals?: string }
type Entry = { type: string; url: string; preload: boolean }
// a solver's LOD3D settings (the header's): `world.lod3d`'s fields, and the kit items its layers draw
export type Scatter = Partial<Lod3d> & { items?: Record<string, { kind: string; keys?: Record<string, unknown>; lod?: boolean }> }

// the place's name, pro-ng's: a pro-ng scene's last word, a stronghold run's solver's last word and `.art`
const nameOf = (place: Place) => {
  if (!place.pro === !place.stronghold) throw new Error(`world3d's bake: the place of ${place.scene} gives ${place.pro ? 'both pro and stronghold' : 'neither pro nor stronghold'}, and is one of the two`)
  return place.pro ? path.basename(place.pro) : `${path.basename(place.stronghold!)}.art`
}

// the skip word (`yarn bake <game> --skip`, `SKIPS` of scripts/bake.ts) that leaves each part as it is: the cut and the
// pack make the model's, the ways the nav, the visibility tree the rooms and the world, the crowd step the crowd's
export const SKIP: Record<(typeof PARTS)[number] | (typeof LIVES)[number] | typeof ROOMS | typeof WORLD | typeof AREAS | 'terrain3d_layers', Skip> = {
  glb: 'model', looks: 'model', clips: 'model', shapes3d: 'model', hollows: 'model', effects: 'model', hairs: 'model',
  interactions: 'model', spaces: 'model', pictures: 'model', decals: 'model', areas: 'model', terrain3d_layers: 'model', nav: 'nav', crowd: 'crowd', rooms: 'rooms', world: 'rooms',
  animals: 'crowd', bugs: 'crowd',
}

// every file of the place, as the build writes it beside its name; a catalogued one with its part, and each but the
// refusals with the skip word that leaves it as it is (`SKIP`); the glb one for each of `pieces`, in a place in pieces
export function files(place: Place, pieces: number[] = []): { part?: string; file: string; skip?: Skip }[] {
  const parts: (keyof typeof SKIP)[] = [...PARTS, ...(place.stronghold ? [ROOMS, WORLD] as const : []), AREAS]
  return [
    ...parts.flatMap(part => (part === 'glb' && pieces.length ? pieces.map(n => ({ part: `glb.${n}`, file: `.${n}.glb`, skip: SKIP.glb }))
      : [{ part, file: part === 'glb' ? '.glb' : `.${part}.json`, skip: SKIP[part] }])),
    { file: '.terrain3d_layers.json', skip: SKIP.terrain3d_layers },
    ...(place.stronghold ? [{ file: '.refusals.json' }] : []),
    // the animals and the bugs, copied always, catalogued only where the place holds some (`lived`)
    ...LIVES.map(life => ({ file: `.${life}.json`, skip: SKIP[life] })),
  ]
}

// the pieces of the place `name` baked in the folder `from`, none in a place of one glb or before its areas file is there
const piecesIn = (from: string, name: string) => {
  const file = path.join(from, `${name}.${AREAS}.json`)
  return fs.existsSync(file) ? piecesOf(JSON.parse(fs.readFileSync(file, 'utf8'))) : []
}

// the first file a skipped part leaves as it is that the game's folder `into` has not got, or none: each file of a
// skipped part (`files`), the crowd file when the ways are skipped and the crowd is not (the crowd step reads the game's
// own), the light maps when they are skipped and the world gives `lightmap`, and the `items` its solver scatters when the
// model is skipped
export function lacking(place: Place, name: string, into: string, skip: ReadonlySet<Skip>, lightmap: boolean, items: string[] = []): string | undefined {
  const needed = files(place, piecesIn(into, name)).filter(f => f.skip && skip.has(f.skip)).map(f => f.file)
  if (skip.has('nav') && !skip.has('crowd')) needed.push('.crowd.json', ...LIVES.map(life => `.${life}.json`))
  if (skip.has('lightmap') && lightmap) needed.push('.lightmap.json', '.lightmap.bin')
  const scattered = skip.has('model') ? items.flatMap(item => [`${item}.glb`, `${item}.item.json`]).map(f => path.join(into, SCATTER, f)) : []
  return [...needed.map(f => path.join(into, name + f)), ...scattered].find(f => !fs.existsSync(f))
}

// the folder of a place's that its solver's scattered items and models are written into
const SCATTER = 'lod3d'

// the models a solver's LOD3D settings name, each layer's `mesh.asset`
const modelsOf = (settings: Scatter): string[] =>
  [...new Set(Object.values(settings.layers ?? {}).flatMap(l => ((l as Layer).mesh as { asset?: string } | undefined)?.asset ?? []))]

// the scene's catalogue with its place's scattered things in it (the header's), `url` the folder the place is under
export function scattered(assets: Record<string, { url: string }>, url: string, name: string, settings?: Scatter) {
  delete assets[`${name}.lod3d`]
  for (const [asset, a] of Object.entries(assets)) if (a.url.startsWith(`${url}${SCATTER}/`)) delete assets[asset]
  if (!settings) return
  const put = (asset: string, type: string, file: string) => { assets[asset] ??= { type, url: `${url}${file}`, preload: true } as Entry }
  put(`${name}.lod3d`, 'json', `${name}.lod3d.json`)
  for (const item of Object.keys(settings.items ?? {})) {
    put(`${name}.${item}-glb`, 'binary', `${SCATTER}/${item}.glb`)
    put(`${name}.${item}-item`, 'json', `${SCATTER}/${item}.item.json`)
  }
  for (const model of modelsOf(settings)) put(model, 'model', `${SCATTER}/${model}.glb`)
}

// the scene's catalogue with the place's catalogued files in it, `url` the folder they are named under
export function catalogue(assets: Record<string, { url: string }>, url: string, name: string, place: Place, pieces: number[] = []): Record<string, { url: string }> {
  const parts: Record<string, { name: string; entry: Entry }> = {}
  for (const { part, file } of files(place, pieces)) {
    if (!part) continue
    const at = `${url}${name}${file}`
    parts[at] = { name: `${name}.${part}`, entry: { type: file.endsWith('.glb') ? 'binary' : 'json', url: at, preload: true } }
  }
  const out: Record<string, { url: string }> = {}
  // a glb of an earlier bake, in more pieces or fewer, is no part of the place now
  const glb = (asset: string) => asset === `${name}.glb` || (asset.startsWith(`${name}.glb.`) && /^\d+$/.test(asset.slice(`${name}.glb.`.length)))
  for (const [asset, a] of Object.entries(assets)) {
    const part = parts[a.url]
    if (part) out[part.name] = part.entry
    else if (glb(asset)) continue
    else out[asset] = a
  }
  for (const part of Object.values(parts)) out[part.name] ??= part.entry
  return out
}

// the places of `places` the command picks: every one, or those of the scene `scene`
export function picked(places: Place[], scene?: string): Place[] {
  if (scene === undefined) return places
  const of = places.filter(place => [place.scene, ...place.scenes ?? []].includes(`${scene}.scene.json`))
  if (!of.length) throw new Error(`world3d's bake: no place is baked for the scene ${scene}; the scenes with places are ${places.flatMap(place => [place.scene, ...place.scenes ?? []]).map(f => f.replace('.scene.json', '')).join(', ')}`)
  return of
}

export async function bakePlaces(tools: Tools, game: Game, places: Place[], scene?: string): Promise<Place[]> {
  const baked = picked(places, scene)
  for (const place of baked) await bakePlace(place, tools, game)
  return baked
}

// one place made into every file a game boots from by the library's pro-ng (`pro-ng/build.mjs`), on core's Blender,
// copied in, and named in its scene's catalogue and its field; the place a section of the bake (`scripts/section.ts`),
// each of its steps one inside it
export const bakePlace = (place: Place, tools: Tools, game: Game) =>
  section(`place ${nameOf(place)} (${place.scene})`, () => placed(place, tools, game))

const placed = async (given: Place, tools: Tools, game: Game) => {
  const here = game.assets
  const { blender, scratch, library } = tools
  // a stronghold solver's own terrain3d field, `<name>.terrain3d.json` in its folder, handed in as a game's `field` is,
  // at [0, 0], where the place gives no field: the place's copy of it, `<place>.terrain3d.json` beside its other files,
  // is the field the solver is laid on and the cut is written into; the solver's own file is never written
  const own = given.stronghold && !given.field ? path.join(library, 'stronghold', 'solvers', given.stronghold, `${path.basename(given.stronghold)}.terrain3d.json`) : undefined
  const terrain3d = !!own && fs.existsSync(own)
  const place: Place = terrain3d ? { ...given, field: path.join(given.folder, `${nameOf(given)}.terrain3d.json`), at: [0, 0] } : given
  if (terrain3d) {
    fs.mkdirSync(path.join(here, given.folder), { recursive: true })
    fs.copyFileSync(own!, path.join(here, place.field!))
  }
  // the pictures the solver's field names in its `heightmaps`, each `<map>.png` beside its terrain3d file in the solver's
  // folder, copied beside the place's copy of the field, so the game loads them from its own folder
  const maps: string[] = terrain3d ? (JSON.parse(fs.readFileSync(own!, 'utf8')).heightmaps ?? []).map((h: { map: string }) => h.map) : []
  // the sea's numbers the solver's field gives, its `ocean3d`, written into the place's world file
  const sea: unknown = terrain3d ? JSON.parse(fs.readFileSync(own!, 'utf8')).ocean3d : undefined
  for (const map of maps) fs.copyFileSync(path.join(path.dirname(own!), `${map}.png`), path.join(here, given.folder, `${map}.png`))
  const { skip } = tools
  const baked = (word: Skip) => !skip.has(word)
  const name = nameOf(place)
  // the solver's own LOD3D settings, `<name>.lod3d.json` in its folder, where it has them (the header's)
  const scatterFile = given.stronghold && path.join(library, 'stronghold', 'solvers', given.stronghold, `${path.basename(given.stronghold)}.lod3d.json`)
  const scatter: Scatter | undefined = scatterFile && fs.existsSync(scatterFile) ? JSON.parse(fs.readFileSync(scatterFile, 'utf8')) : undefined
  const out = scratch(name)
  if (skip.size) console.log(`${name}: skipping ${[...skip].join(', ')}, each left as it is in the game`)
  // the build's own skips: what it makes is the model, the ways and the rooms, and with all three skipped it does not run
  const left = (['model', 'nav', 'rooms'] as const).filter(word => skip.has(word))
  const built = left.length < 3
  const into = path.join(here, place.folder)
  // a skipped part's file the game has not got stops the place before anything runs; the light maps, which only the
  // world says the place has, once the world is known, below
  const refuse = (lightmap: boolean) => {
    const lacks = lacking(place, name, into, skip, lightmap, Object.keys(scatter?.items ?? {}))
    if (lacks) throw new Error(`world3d's bake: ${name} skips the part of ${path.relative(root, lacks)}, which the game has not got; bake it once without that skip`)
  }
  refuse(false)
  fs.mkdirSync(out, { recursive: true })
  if (built && place.pro) await section(`pro-ng build ${place.pro}`, async () => {
    const { build } = await import(pathToFileURL(path.join(library, 'pro-ng', 'build.mjs')).href)
    await build(place.pro, out, blender, left)
  })
  else if (built) await section(`stronghold build ${place.stronghold}`, () => {
    // the solver's override strings, the place's own file's
    const overrides = place.overrides ? JSON.parse(fs.readFileSync(path.join(here, place.overrides), 'utf8')) : {}
    const asks = scratch(`${name}.asks.json`)
    const skipped = left.length ? ['--skip', left.join(',')] : []
    if (place.at) {
      // the land the solver is laid on: the field with no layers, every one of them the place's own from a bake before
      const land = scratch(`${name}.land.json`)
      fs.writeFileSync(land, JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(here, place.field!), 'utf8')), layers: [] }))
      // the field's pictures beside it, where the solver reads them
      for (const map of maps) fs.copyFileSync(path.join(here, given.folder, `${map}.png`), path.join(path.dirname(land), `${map}.png`))
      fs.writeFileSync(asks, JSON.stringify({ ground: { field: land, at: place.at }, overrides }))
      execFileSync(process.execPath, [path.join(library, 'stronghold', 'build.mjs'), place.stronghold!, out, '--config', asks, ...skipped], { stdio: 'inherit', env: { ...process.env, PATCHWORK_CORE: root } })
    }
    else {
      fs.writeFileSync(asks, JSON.stringify({ overrides }))
      execFileSync(process.execPath, [path.join(library, 'stronghold', 'build.mjs'), place.stronghold!, out, '--config', asks, ...skipped], { stdio: 'inherit' })
    }
  })
  // its world (a stronghold place's): the build's, or the game's where the rooms are skipped
  const worldFile = path.join(baked('rooms') ? out : into, `${name}.${WORLD}.json`)
  const world: World | undefined = place.stronghold && fs.existsSync(worldFile) ? JSON.parse(fs.readFileSync(worldFile, 'utf8')) : undefined
  refuse(!!world?.lightmap)
  // the crowd file's verbs and people carry only what the solver says (a verb's id and type, a person's word and chains);
  // the game's verbs table gives each verb its clips, named as its rig names them, and each person the body the game
  // draws them by, a body of its rig; done on the solver's own file, before anything is copied in, or on the game's own
  // where the ways are skipped
  if (baked('crowd')) await section('crowd', () => {
    if (!baked('nav')) for (const file of ['crowd', ...LIVES]) fs.copyFileSync(path.join(into, `${name}.${file}.json`), path.join(out, `${name}.${file}.json`))
    crowded(game, out, name)
    animaled(game, out, name)
    bugged(game, out, name)
  })
  // the pictures the place's kit things hang, each named by a word: the game's decals table maps each to a file of the
  // game's own; the `pictures` part rewritten as decal3d's marks, the `decals` part written as its looks; the game's
  // own where the model is skipped. A game with no table hangs none, a warning, as with its animals (`animaled`)
  let decalFiles: Record<string, string> = {}
  if (baked('model')) await section('decals', () => {
    const file = path.join(out, `${name}.pictures.json`)
    let hung = (JSON.parse(fs.readFileSync(file, 'utf8')) as { pictures: { thing: string; picture: string; size: number[]; at: number[]; dir: number[]; up: number[] }[] }).pictures
    if (hung.length && !game.decals) {
      warn({ from: 'world3d', at: `the bake of ${name}`, what: `the place hangs ${hung.length} pictures (${[...new Set(hung.map(p => p.picture))].join(', ')}), and the game gives no decals table, so none is baked in`, fix: 'give the game\'s bake a decals table (GAME.decals), each picture\'s file' })
      hung = []
    }
    decalFiles = mapped(game.decals, hung.map(p => p.picture), `the place ${name}`)
    fs.writeFileSync(file, JSON.stringify({ pictures: hung.map(p => ({ look: lookOf(p.picture, p.size), at: p.at, dir: p.dir, up: p.up })) }, null, 1) + '\n')
    fs.writeFileSync(path.join(out, `${name}.decals.json`), JSON.stringify(Object.fromEntries(hung.map(p => [lookOf(p.picture, p.size), look(p.picture, p.size)])), null, 1) + '\n')
    console.log(`${name}: ${hung.length} pictures hung, ${Object.keys(decalFiles).length} files of the game's mapped`)
  })
  else {
    const kept = JSON.parse(fs.readFileSync(path.join(into, `${name}.decals.json`), 'utf8')) as Record<string, { map: string }>
    decalFiles = mapped(game.decals, Object.values(kept).map(l => l.map.replace(/^picture-/, '')), `the place ${name}`)
  }
  fs.mkdirSync(into, { recursive: true })
  // every file of the place (`files`): world3d's parts, its terrain layer, and a stronghold run's refusals, every one
  // of the run with the path to the solver that said it
  const pieces = piecesIn(baked('model') ? out : into, name)
  await section('copy files', () => {
    // no glb of an earlier bake left beside this one's
    if (baked('model')) for (const file of fs.readdirSync(into)) {
      if (file.startsWith(`${name}.`) && /^\.(\d+\.)?glb$/.test(file.slice(name.length))) fs.rmSync(path.join(into, file))
    }
    for (const { file, skip: word } of files(place, pieces)) {
      if (word ? skip.has(word) : !built) continue
      fs.copyFileSync(path.join(out, name + file), path.join(into, name + file))
      console.log('wrote', path.relative(root, path.join(into, name + file)))
    }
  })
  // the height maps of the solvers the run placed (`.terrain3d_heightmaps.json`), each picture copied from its solver's
  // folder (`from`) beside the place's copy of the field and named among the field's pictures, where the solver has its
  // own terrain3d field: the build's where it made one, copied in beside the place's other files, else the game's own
  const heightmapsFile = `${name}.terrain3d_heightmaps.json`
  if (fs.existsSync(path.join(out, heightmapsFile))) fs.copyFileSync(path.join(out, heightmapsFile), path.join(into, heightmapsFile))
  const added: { map: string; from: string }[] = terrain3d && fs.existsSync(path.join(into, heightmapsFile)) ? JSON.parse(fs.readFileSync(path.join(into, heightmapsFile), 'utf8')) : []
  for (const h of added) {
    fs.copyFileSync(path.join(h.from, `${h.map}.png`), path.join(here, given.folder, `${h.map}.png`))
    if (!maps.includes(h.map)) maps.push(h.map)
  }
  // the solver's LOD3D settings copied in, with the models they name, and the items they name built, unless the model
  // is skipped; the materials the items are drawn in, for the place's looks file
  const items = scatter && await section('lod3d', async () => {
    const folder = path.join(into, SCATTER)
    if (baked('model')) fs.rmSync(folder, { recursive: true, force: true })
    fs.mkdirSync(folder, { recursive: true })
    fs.copyFileSync(scatterFile!, path.join(into, `${name}.lod3d.json`))
    console.log('wrote', path.relative(root, path.join(into, `${name}.lod3d.json`)))
    for (const model of modelsOf(scatter)) fs.copyFileSync(path.join(path.dirname(scatterFile!), `${model}.glb`), path.join(folder, `${model}.glb`))
    if (!scatter.items || !baked('model')) return undefined
    const sheet = scratch(`${name}.items.json`)
    fs.writeFileSync(sheet, JSON.stringify({ items: scatter.items }))
    return (await tools.items({ sheet, out: folder })).materials
  })
  const materials = place.materials || items ? { ...items, ...place.materials } : undefined
  // the looks file made supershader3d's, its pictures copied and made one stack (`bakeLooks`,
  // `plugins/supershader3d/supershader3d.bake.ts`); with the game's own materials or its solver's items', composed by
  // the `looks` tool from the place's materials as the library's sheets give them, in the place's order, then those
  // the game's own where the model is skipped
  const stacked: Looks = !baked('model') ? JSON.parse(fs.readFileSync(path.join(into, `${name}.looks.json`), 'utf8'))
    : materials ? await composed(tools, out, name, into, materials) : await bakeLooks(tools, { from: out, name, into })
  // its lamps baked into its light maps where the world gives `lightmap`
  if (world?.lightmap && baked('lightmap')) await section('light bake', () => bakeLight({ assets: here, folder: place.folder, name, settings: world.lightmap! }))
  // the hairs file made whole for hair3d: the library writes each hair's look and where it grows (`grows`), and
  // hair3d also needs the wind, the gusts, the kinds that wear hair and each hair's `on`. world3d's one wearer is
  // the kind `world3d`, wearing every hair; each hair grows on the skins world3d names `<row> <part>` for it.
  const hairsInto = path.join(into, `${name}.hairs.json`)
  if (fs.existsSync(hairsInto)) {
    const h = JSON.parse(fs.readFileSync(hairsInto, 'utf8'))
    const grows: { hair: string; row: number; part: string }[] = h.grows ?? []
    const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    for (const [hair, x] of Object.entries(h.hairs ?? {}) as [string, any][]) {
      const on = grows.filter(g => g.hair === hair).map(g => esc(`${g.row} ${g.part}`))
      x.on = { meshes: `^(${on.join('|') || '$^'})$`, bones: [], weight: 0, cuts: [], planes: [], faces: [] }
    }
    h.wind ??= HAIR.wind
    h.gust ??= HAIR.gust
    h.kinds = Object.keys(h.hairs ?? {}).length ? { world3d: { hairs: Object.keys(h.hairs) } } : {}
    fs.writeFileSync(hairsInto, JSON.stringify(h, null, 1) + '\n')
  }
  // what the place holds, for the lines that follow from it
  const read = (part: string) => JSON.parse(fs.readFileSync(path.join(into, `${name}.${part}.json`), 'utf8'))
  // the root solver's `w3d_physics`, its settings
  const physics = read('nav').places.find((p: { data?: Record<string, any> }) => p.data?.nav3d?.tags?.includes(PHYSICS))?.data
  const content = {
    things: Object.keys(read('interactions').things ?? {}).length > 0,
    spaces: Object.keys(read('spaces').things ?? {}).length > 0,
    people: (read('crowd').people ?? []).length > 0,
    hair: (read('hairs').grows ?? []).length > 0,
    decals: (read('pictures').pictures ?? []).length > 0,
    animals: (read('animals').animals ?? []).length > 0,
    bugs: (read('bugs').bugs ?? []).length > 0,
    physics: physics !== undefined,
    terrain3d,
    ocean3d: sea !== undefined,
    lod3d: scatter !== undefined,
  }
  // what the place holds, written into its world file: world3d gives a scene of the place the lines of each
  // (`world3d.scene.json`, `world3d.scenemanager.ts`), so no scene file holds them
  if (world) await section('holds', () => {
    const worldInto = path.join(into, `${name}.${WORLD}.json`)
    const own = JSON.parse(fs.readFileSync(worldInto, 'utf8'))
    own.holds = held(content, !!world.lights3d)
    // the people's clips and bodies, crowd3d's, out of the crowd file: the people block takes them into the scene
    delete own.crowd3d
    if (content.people) own.crowd3d = peopled(read('crowd'))
    // the sea's numbers, the solver's field's
    delete own.ocean3d
    if (sea !== undefined) own.ocean3d = sea
    // the physics: its settings, and how deep the place's planes are, which shapes3d makes them solid by
    delete own.box3d
    if (physics) {
      own.box3d = physics.box3d
      const shapes = read('shapes3d')
      for (const k of Object.values(shapes.kinds) as { shape: Record<string, unknown>; look?: unknown }[]) if (k.shape.plane) k.look = physics.plane
      fs.writeFileSync(path.join(into, `${name}.shapes3d.json`), JSON.stringify(shapes) + '\n')
    }
    fs.writeFileSync(worldInto, JSON.stringify(own, null, 2) + '\n')
    console.log('wrote', path.relative(root, worldInto), `holds ${own.holds.join(', ') || 'nothing'}`)
  })
  // the place world3d's: its name, and each catalogued file of it an entry named as world3d reads it (`catalogue`)
  const folder = `${game.url}${place.folder ? `${place.folder}/` : ''}`
  // in the place's scene and each of its `scenes`
  const scenes = [place.scene, ...place.scenes ?? []]
  await section('scene files', () => {
    for (const each of scenes) {
      const sceneFile = path.join(here, '..', each)
      const scene = JSON.parse(fs.readFileSync(sceneFile, 'utf8'))
      scene.world.world3d = { ...scene.world.world3d, place: name }
      scene.world.loader.assets = catalogue(scene.world.loader.assets, folder, name, place, pieces)
      // the light maps' index and split, where the world gives them, and no earlier bake's
      const assets = scene.world.loader.assets as Record<string, Entry>
      delete assets[`${name}.lightmap`]
      delete assets[`${name}.lightmapbin`]
      // the solver's own terrain3d field, where it has one
      delete assets[`${name}.terrain3d`]
      if (terrain3d) assets[`${name}.terrain3d`] = { type: 'json', url: `${folder}${name}.terrain3d.json`, preload: true }
      // its heightmaps' pictures, each the `pixels` entry the field names, from the place's folder
      for (const map of maps) assets[map] = { type: 'pixels', url: `${folder}${map}.png`, preload: true }
      scattered(assets, folder, name, scatter)
      if (world?.lightmap) {
        assets[`${name}.lightmap`] = { type: 'json', url: `${folder}${name}.lightmap.json`, preload: true }
        assets[`${name}.lightmapbin`] = { type: 'binary', url: `${folder}${name}.lightmap.bin`, preload: true }
      }
      // the pictures' stack in the scene's catalogue, the one entry supershader3d binds, in place of every earlier bake's
      // pictures and stack
      listStack(scene.world.loader.assets, `${folder}looks/`, stacked)
      lived(assets, folder, name, content)
      // each picture's file, the game's own, as its decals table maps it; no earlier bake's
      for (const key of Object.keys(assets)) if (key.startsWith(pictureOf(''))) delete assets[key]
      for (const [word, file] of Object.entries(decalFiles)) assets[pictureOf(word)] = { type: 'texture', url: `${game.url}${path.relative(here, file).split(path.sep).join('/')}`, preload: true }
      fs.writeFileSync(sceneFile, JSON.stringify(scene, null, 2) + '\n')
      console.log('wrote', path.relative(root, sceneFile), `world3d's place ${name}, its catalogue's ${files(place, pieces).filter(f => f.part).length} parts and its pictures' stack`)
    }
  })
  // the place's flatten laid into its field, its one painted layer; a place with no field stands on no land
  if (place.field) await section('field', () => {
    const fieldFile = path.join(here, place.field!)
    const field = JSON.parse(fs.readFileSync(fieldFile, 'utf8'))
    field.layers = [JSON.parse(fs.readFileSync(path.join(into, `${name}.terrain3d_layers.json`), 'utf8'))]
    // the run's solvers' height maps after the field's own
    if (added.length) field.heightmaps = [...field.heightmaps ?? [], ...added.map(({ from, ...h }) => h)]
    fs.writeFileSync(fieldFile, JSON.stringify(field, null, 2) + '\n')
    console.log('wrote', path.relative(root, fieldFile), 'its layers')
  })
}


// the animals' and the bugs' files in the catalogue, `<place>.animals` and `<place>.bugs`, each exactly where the place
// holds some
export function lived(assets: Record<string, Entry>, folder: string, name: string, content: { animals: boolean; bugs: boolean }) {
  for (const life of LIVES) {
    delete assets[`${name}.${life}`]
    if (content[life]) assets[`${name}.${life}`] = { type: 'json', url: `${folder}${name}.${life}.json`, preload: true }
  }
}

// the words of what a place holds, as `world3d.scene.json` names its blocks
// the wind and gusts a place's hair blows in, hair3d's (`hair3d.sim.ts`, The hairs file)
const HAIR = { wind: { toward: 210, speed: 1.5 }, gust: { scale: 3, strength: 0.7, rate: 1.6 } }

export const held = (content: { spaces?: boolean; things: boolean; people: boolean; hair: boolean; decals?: boolean; animals: boolean; bugs: boolean; physics?: boolean; terrain3d?: boolean; ocean3d?: boolean; lod3d?: boolean }, lights3d: boolean): string[] => [
  ...(content.people ? ['people'] : []), ...(content.animals ? ['animals'] : []), ...(content.bugs ? ['bugs'] : []),
  ...(content.things ? ['things'] : []), ...(content.spaces ? ['spaces'] : []), ...(content.hair ? ['hair'] : []), ...(content.decals ? ['decals'] : []), ...(lights3d ? ['lights3d'] : []), ...(content.physics ? ['physics'] : []),
  ...(content.ocean3d ? ['ocean3d'] : []), ...(content.terrain3d ? ['terrain3d'] : []),
  ...(content.lod3d ? ['lod3d'] : []),
]

// the crowd file's verbs and people given the game's clips and bodies, where the game's verbs table names them: each
// verb its clips, each person its body or the list world3d picks one of at random as it places them. A person the
// table gives no body, or who does a verb of the activities of its chains' landmarks the table gives no clips, is a
// warning and is left out of the baked file, as an animal is (`animaled`), and the bake goes on.
function crowded(game: Game, out: string, name: string) {
  if (!game.verbs) return
  const crowdFile = path.join(out, `${name}.crowd.json`)
  const crowd = JSON.parse(fs.readFileSync(crowdFile, 'utf8'))
  const table: { verbs: Record<string, string[]>, people: Record<string, string | string[]> } = JSON.parse(fs.readFileSync(game.verbs, 'utf8'))
  const left = (what: string, fix: string) => warn({ from: 'world3d', at: `the bake of ${name}`, what, fix })
  const file = path.basename(game.verbs)
  for (const verb of crowd.verbs) verb.clips = table.verbs[verb.id]
  const kept = []
  for (const person of crowd.people) {
    const model = table.people[person.person]
    if (!model) { left(`the place has the person ${person.person}, and ${file} gives them no body, so they are not baked in`, `give ${person.person} a body in ${file}'s people`); continue }
    const activities = new Set<string>(person.chains.flat().flatMap((at: string) => crowd.landmarks[at].activities))
    const verbs = new Set<string>([...activities].flatMap(a => person.activities?.[a] ?? crowd.activities.find((x: { id: string }) => x.id === a).verbs))
    const bare = [...verbs].filter(verb => !table.verbs[verb]?.length)
    if (bare.length) { left(`the place's ${person.person} does the verbs ${bare.join(', ')}, and ${file} gives them no clips, so they are not baked in`, `give ${bare.join(', ')} clips in ${file}'s verbs`); continue }
    person.model = model
    kept.push(person)
  }
  crowd.people = kept
  fs.writeFileSync(crowdFile, JSON.stringify(crowd))
}

// crowd3d's clips and bodies of a place's people, out of its crowd file: the clip a person starts on (world3d's
// person prefab's, `world3d.scene.json`), every clip of every verb, and every body a person is drawn by, each its
// loader model entry of the same name
export function peopled(crowd: { verbs: { clips?: string[] }[]; people: { model?: string | string[] }[] }): { clips: string[]; bodies: Record<string, string> } {
  const start = (defaults as { people: { prefabs: { person: { clip: string } } } }).people.prefabs.person.clip
  const clips = [...new Set([start, ...crowd.verbs.flatMap(v => v.clips ?? [])])]
  const bodies = [...new Set(crowd.people.flatMap(p => p.model === undefined ? [] : [p.model].flat()))]
  return { clips, bodies: Object.fromEntries(bodies.map(b => [b, b])) }
}

// the animals file's animals each given its body and its own clips for each verb from the game's animals table, `{
// animals: { <animal>: { body, verbs: { <verb>: [clip] } } } }`: every animal is its own, its clips named as its own
// skeleton's are. An animal the table has not got, or a verb an activity of one of its dens does that the table gives
// it no clips for, stops the bake, naming it. A place with no animals needs no table.
function animaled(game: Game, out: string, name: string) {
  const file = path.join(out, `${name}.animals.json`)
  const animals = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!animals.animals.length) return
  const left = (what: string, fix: string) => warn({ from: 'world3d', at: `the bake of ${name}`, what, fix })
  if (!game.animals) {
    left(`the place has ${animals.animals.length} animals, and the game gives no animals table, so none is baked in`, 'give the game\'s bake an animals table (GAME.animals), each animal\'s body and clips')
    animals.animals = []
    fs.writeFileSync(file, JSON.stringify(animals))
    return
  }
  const table: { animals: Record<string, { body: string; verbs: Record<string, string[]> }> } = JSON.parse(fs.readFileSync(game.animals, 'utf8'))
  const kept = []
  for (const animal of animals.animals) {
    const own = table.animals[animal.animal]
    if (!own) { left(`the place has the animal ${animal.animal}, and ${path.basename(game.animals)} has not, so it is not baked in`, `give ${path.basename(game.animals)} the animal ${animal.animal}`); continue }
    const activities = new Set<string>(animal.chains.flat().flatMap((den: string) => animals.landmarks[den].activities))
    const verbs = new Set<string>([...activities].flatMap(a => animal.activities?.[a] ?? animals.activities.find((x: { id: string }) => x.id === a).verbs))
    const bare = [...verbs].filter(verb => !own.verbs[verb]?.length)
    if (bare.length) { left(`the place's ${animal.animal} does the verbs ${bare.join(', ')}, and ${path.basename(game.animals)} gives it no clips of them, so it is not baked in`, `give ${animal.animal} clips of ${bare.join(', ')} in ${path.basename(game.animals)}`); continue }
    animal.model = own.body
    animal.clips = Object.fromEntries([...verbs].map(v => [v, own.verbs[v]]))
    kept.push(animal)
  }
  animals.animals = kept
  fs.writeFileSync(file, JSON.stringify(animals))
}

// the bugs file's bugs given the bugs of the game's bug sheet each may be, from its bugs table, `{ bugs: { <bug>:
// [<sheet bug>] } }`; a bug the table has not got stops the bake, naming it. A place with no bugs needs no table.
function bugged(game: Game, out: string, name: string) {
  const file = path.join(out, `${name}.bugs.json`)
  const bugs = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!bugs.bugs.length) return
  const left = (what: string, fix: string) => warn({ from: 'world3d', at: `the bake of ${name}`, what, fix })
  if (!game.bugs) {
    left(`the place has ${bugs.bugs.length} bugs, and the game gives no bugs table, so none is baked in`, 'give the game\'s bake a bugs table (GAME.bugs), each bug\'s bugs of the sheet')
    bugs.bugs = []
    fs.writeFileSync(file, JSON.stringify(bugs))
    return
  }
  const table: { bugs: Record<string, string[]> } = JSON.parse(fs.readFileSync(game.bugs, 'utf8'))
  bugs.bugs = bugs.bugs.filter((bug: { bug: string; kinds?: string[] }) => {
    if (!table.bugs[bug.bug]) { left(`the place has the bug ${bug.bug}, and ${path.basename(game.bugs!)} gives it no bugs of the sheet, so it is not baked in`, `give ${path.basename(game.bugs!)} the bug ${bug.bug}`); return false }
    bug.kinds = table.bugs[bug.bug]
    return true
  })
  fs.writeFileSync(file, JSON.stringify(bugs))
}

// the place's one looks file with the game's own materials, and its solver's scattered items', after its own: the
// place's materials, by the names pro-ng wrote them in, as the library's sheets give them, then each of `own` the place
// has not, composed by the bake's `looks` tool
async function composed(tools: Tools, out: string, name: string, into: string, own: Record<string, Material>) {
  const built = JSON.parse(fs.readFileSync(path.join(out, `${name}.looks.json`), 'utf8')) as { materials: { name: string }[] }
  const { loadMaterials } = await import(pathToFileURL(path.join(tools.library, 'pro-ng', 'materials.mjs')).href) as { loadMaterials: () => Record<string, Material> }
  const sheets = loadMaterials()
  const materials: Record<string, Material> = {}
  for (const { name: material } of built.materials) {
    if (!sheets[material]) {
      warn({ from: 'world3d', at: `world3d's bake of ${name}`, what: `the place is drawn in the material ${material}, which no sheet of the library's pro-ng/materials holds, so its look is not composed`, fix: `give pro-ng/materials a sheet of ${material}` })
      continue
    }
    materials[material] = sheets[material]
  }
  // a material the place draws in already stays the place's, as homerobot's bake has it
  for (const [material, spec] of Object.entries(own)) materials[material] ??= spec
  fs.rmSync(path.join(into, 'looks'), { recursive: true, force: true })
  fs.mkdirSync(path.join(into, 'looks'))
  const made = await tools.looks({ materials, out: path.join(into, `${name}.looks.json`), pictures: path.join(into, 'looks') })
  console.log('wrote', path.relative(root, path.join(into, `${name}.looks.json`)), `${Object.keys(materials).length} materials (${built.materials.length} of the place), ${made.pictures.length} pictures`)
  return made
}
