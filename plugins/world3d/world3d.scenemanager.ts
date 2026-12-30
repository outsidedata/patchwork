// world3d's scene mod: every scene that lists world3d is handed here as scenemanager settles it, before the truth, the
// page or a copy run ahead boots it (`scenemanager.json`'s `scene`, `addons/scenemanager`), and is handed back with
// everything world3d needs in it. A scene names world3d and its place, `world.world3d.place`, and the bake's catalogue
// entries of the place; world3d gives the rest.
//
// What it gives is its config, `world3d.scene.json`: `always`, and a block per thing a place may hold. The place's world
// file says which it holds, `holds` (`people`, `animals`, `bugs`, `things`, `spaces`, `hair`, `lights3d`, `physics`), which the bake writes
// (`world3d.bake.ts`). The blocks laid are `always` and each of `holds`, but any `world.world3d.off` names; a name of
// `off` that is a plugin is taken out of the scene too, with its `world.<plugin>`. Each block is laid *under* the scene
// (`under`): a value the scene gives stands, a list under a `mods` is joined with the scene's first, `world.defs`
// becomes a list with the game's file first, a plugin of the block the scene does not list is listed before or after
// the plugin it names, an actor is added when the scene has none of its `is`, its `kinds` go to
// `world.scenemanager.kinds` (the rules scenemanager hands the sim, `kinded`), its `place` takes keys of the world file
// into the scene's world (a list the scene gives too is joined with the world file's, the scene's first), and its `parts` set a field to the catalogue entry of one of the place's parts. With
// the block `lod3d` goes the place's `lod3d` file, its solver's LOD3D settings (`scattered`, below). Then the
// world file's sky: `world.<sky>` its settings (the sky's own shadow off: the sun's shadow is shadow3d's), its clock
// the `<sky>` prefab, the sky listed before world3d with an actor, and world3d's and shadow3d's `sky` and `sun` mods.
//
// Nothing missing stops the scene. What is wrong is a warning on the page's stack (`addons/warnings`), and that one
// thing is not done: a place the catalogue has no world file of, or one that could not be read (the scene is handed
// back as it was, and world3d draws nothing of the place), a world file baked before `holds` (only `always` is laid), a
// place that holds `lod3d` whose `lod3d` file could not be read (nothing is scattered), and each of world3d's retired
// lines still in the scene (`lighting`, `rooms`, `sunbeam`, `areas`, `baked`, `playerStart`), taken out.
//
// Last, world3d's lighting overrides (`overridden`, below), when the scene names them.
//
// Lighting overrides: the scene's lighting cut down by a named preset before anything boots it, so a graphics
// card with fewer textures than the full scene asks for draws it, and the same name means the same cut in every game.
// They are done here, as scenemanager settles the scene, so every plugin's first read of its settings already holds the
// preset. A scene that names none has world3d's normal lighting. No lighting plugin knows the word.
//
// The scene names it in `world.world3d.lightingOverrides`: a preset's name, or `{ preset?, ...keys }`, its keys laid
// over the preset's. The presets are world3d's (`world3d.lighting.json`, shipped with the plugin), with the scene's own
// `world.world3d.lightingPresets` beside them, a name of the scene's over world3d's. A preset holds only what it
// changes; whatever it leaves out stays as the scene has it:
//   about    what it does, for a person; never read
//   plugins  `{ <plugin>: false }`: the plugin out of `plugins`, and its `world.<plugin>` with it
//   world    laid over the scene's `world`, key by key: an object into an object, `null` deletes the key, anything
//            else (a number, a list) is put in its place
//   prefabs  the same, over the scene's `prefabs`
//   place    the same, over the place's world file (`World`, `world3d.sim.ts`), which world3d reads on its first tick:
//            `lamps`, `lightmap`, and the rest
// The scene handed back holds what was done in `world.world3d.lit`, `{ preset, out, place }`: the preset's name, the
// plugins taken out, and the place's keys, which world3d lays over its world file (`placed`) and `standard` checks
// against. A preset not of either list, or a key of a preset that is not one of these, throws naming it.
import presets from './world3d.lighting.json' with { type: 'json' }
import defaults from './world3d.scene.json' with { type: 'json' }
import { fileAt } from '#plugins/loader/loader.sim.ts'
import { warn } from '#addons/warnings/warnings.addon.ts'
import { box3d } from '#plugins/box3d/box3d.sim.ts'
import { box3dvehicle } from '#plugins/box3dvehicle/box3dvehicle.sim.ts'
import { world3d } from './world3d.sim.ts'
import type { Scatter } from './world3d.bake.ts'

export type Preset = { about?: string; plugins?: Record<string, false>; world?: Record<string, unknown>; prefabs?: Record<string, unknown>; place?: Record<string, unknown> }
export type Lit = { preset: string; out: string[]; place: Record<string, unknown> }
type Scene = { plugins?: string[]; world?: Record<string, any>; prefabs?: Record<string, any>; [k: string]: unknown }

export const KEYS = ['about', 'plugins', 'world', 'prefabs', 'place'] as const

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

// `over` laid on `under`: an object into an object, null deletes, anything else replaces. Neither is changed.
export function laid(under: Record<string, any>, over: Record<string, unknown> | undefined): Record<string, any> {
  const out: Record<string, any> = { ...under }
  for (const [k, v] of Object.entries(over ?? {})) {
    if (v === null) delete out[k]
    else if (plain(v) && plain(under[k])) out[k] = laid(under[k], v)
    else out[k] = structuredClone(v)
  }
  return out
}

// The presets a scene can name: world3d's, and the scene's own over them.
export const presetsOf = (world: Record<string, any>): Record<string, Preset> => ({ ...(presets as Record<string, Preset>), ...(world.world3d?.lightingPresets ?? {}) })

// The preset `overrides` names, with its own keys over it.
export function chosen(world: Record<string, any>, overrides: string | ({ preset?: string } & Preset)): { name: string; preset: Preset } | undefined {
  const { preset: name, ...own } = typeof overrides === 'string' ? { preset: overrides } : overrides
  const all = presetsOf(world)
  const at = `world3d's place ${world.world3d?.place}`
  if (name !== undefined && !all[name]) {
    warn({ from: 'world3d', at, what: `no lighting preset ${name}, so no preset is laid`, fix: `name one of ${Object.keys(all).join(', ')}` })
    return undefined
  }
  // a key a preset does not take, and a plugin it does not take out, are warnings, and are left out
  const kept = (where: string, p: Preset): Preset => Object.fromEntries(Object.entries(p).filter(([k]) => {
    if ((KEYS as readonly string[]).includes(k)) return true
    warn({ from: 'world3d', at, what: `lighting preset ${where} has ${k}, which a preset does not take, so it is left out`, fix: `use ${KEYS.join(', ')}` })
    return false
  })) as Preset
  const base = name === undefined ? {} : kept(name, all[name])
  const preset = laid(base, kept('lightingOverrides', own as Preset)) as Preset
  if (preset.plugins) preset.plugins = Object.fromEntries(Object.entries(preset.plugins).filter(([p, on]) => {
    if (on === false) return true
    warn({ from: 'world3d', at, what: `lighting preset ${name ?? 'lightingOverrides'} gives plugins.${p} ${on}, and a preset only takes a plugin out, so it is left out`, fix: `give plugins.${p} false, or take it out` })
    return false
  })) as Preset['plugins']
  return { name: name ?? 'lightingOverrides', preset }
}

// The scene with its lighting overrides done, or the scene itself when it names none.
export function overridden(given: Scene): Scene {
  const overrides = given.world?.world3d?.lightingOverrides
  if (overrides === undefined) return given
  const picked = chosen(given.world!, overrides)
  if (!picked) return given
  const { name, preset } = picked
  const out = Object.keys(preset.plugins ?? {})
  let world = laid(given.world ?? {}, preset.world)
  for (const p of out) delete world[p]
  const lit: Lit = { preset: name, out, place: preset.place ?? {} }
  world = { ...world, world3d: { ...world.world3d, lit } }
  return {
    ...given,
    plugins: (given.plugins ?? []).filter(p => !out.includes(p)),
    world,
    prefabs: laid(given.prefabs ?? {}, preset.prefabs),
  }
}

// world3d's own row's rule, handed to a scene's sim whose sim does not name it (`world.scenemanager.mods.kinds`
// holding `world3d`, `addons/scenemanager`), and the `physics` block's: box3d's, box3dvehicle's, and `part`, a car's
// chassis, wheels and joints, which do nothing of their own
export const kinds = () => ({ world3d, box3d, box3dvehicle, part: {} })

type Placed = { name: string; before?: string; after?: string }
type Actor = { is: string; [k: string]: unknown }
export type Block = {
  plugins?: Placed[]
  world?: Record<string, unknown>
  prefabs?: Record<string, unknown>
  actors?: Actor[]
  kinds?: Record<string, string>
  place?: Record<string, string>
  parts?: Record<string, string>
}
type Defaults = Record<string, Block> & { about?: unknown }

// world3d's lines no scene gives any more: the place's world file holds what they held
export const RETIRED = ['lighting', 'rooms', 'sunbeam', 'areas', 'baked', 'playerStart'] as const

// `over` the scene's value, `under` world3d's: the scene's stands; an object into an object; a list under `mods` the
// two joined, the scene's first, no name twice
export function under(over: unknown, below: unknown, inMods = false): unknown {
  if (over === undefined) return structuredClone(below)
  if (plain(over) && plain(below)) {
    const out: Record<string, unknown> = { ...over }
    for (const [k, v] of Object.entries(below)) out[k] = under(over[k], v, k === 'mods' || inMods)
    return out
  }
  if (inMods && below !== undefined) {
    const list = (v: unknown) => (v === undefined ? [] : Array.isArray(v) ? v : [v])
    if (Array.isArray(over) || Array.isArray(below)) return [...new Set([...list(over), ...list(below)])]
  }
  return over
}

// a block laid under the scene, in place
export function lay(s: Scene, block: Block, file: Record<string, any>, place: string) {
  const world = s.world!
  for (const [k, v] of Object.entries(block.world ?? {})) {
    if (k === 'defs') {
      const mine = typeof world.defs === 'string' ? [world.defs] : Array.isArray(world.defs) ? world.defs : []
      world.defs = [...new Set([...mine, ...(v as string[])])]
    }
    else world[k] = under(world[k], v)
  }
  s.prefabs = under(s.prefabs ?? {}, block.prefabs ?? {}) as Record<string, any>
  const plugins = (s.plugins ??= [])
  for (const p of block.plugins ?? []) {
    if (plugins.includes(p.name)) continue
    const by = p.before ?? p.after
    const at = by === undefined ? -1 : plugins.indexOf(by)
    if (at < 0) plugins.push(p.name)
    else plugins.splice(p.before ? at : at + 1, 0, p.name)
  }
  const actors = ((s as { actors?: Actor[] }).actors ??= [])
  for (const a of block.actors ?? []) if (!actors.some(b => b.is === a.is)) actors.push(structuredClone(a))
  if (block.kinds) world.scenemanager = { ...world.scenemanager, kinds: under(world.scenemanager?.kinds, block.kinds) }
  for (const [from, to] of Object.entries(block.place ?? {})) if (file[from] !== undefined) world[to] = under(world[to], file[from], true)
  for (const [field, part] of Object.entries(block.parts ?? {})) {
    const [p, key] = field.split('.')
    world[p] = { ...world[p] }
    world[p][key] ??= `${place}.${part}`
  }
}

// the solver's LOD3D settings, the place's `lod3d` file (`world3d.bake.ts`), as a block: its `items` the entries the bake
// catalogued each under, `world.item3d.items`, and the rest `world.lod3d`. None, with a warning, where it can't be read.
async function scattered(s: Scene, place: string, at: string): Promise<Block | undefined> {
  const entry = s.world!.loader?.assets?.[`${place}.lod3d`] as { url: string } | undefined
  try {
    if (!entry) throw new Error('the catalogue has no such entry')
    const { items, ...settings } = JSON.parse(new TextDecoder().decode(await fileAt(entry.url))) as Scatter
    return { world: {
      lod3d: settings,
      item3d: { items: Object.fromEntries(Object.keys(items ?? {}).map(item => [item, { glb: `${place}.${item}-glb`, file: `${place}.${item}-item` }])) },
    } }
  }
  catch (e) {
    warn({ from: 'world3d', at, what: `the place holds lod3d, and its settings ${place}.lod3d could not be read (${(e as Error).message}), so nothing is scattered round it`, fix: 'bake the place: yarn bake <game>' })
    return undefined
  }
}

// the world file's sky laid under the scene
function skied(s: Scene, file: Record<string, any>, off: string[]) {
  const sky = file.sky as { plugin: string; settings: Record<string, unknown> } | undefined
  if (!sky) return
  const world = s.world!
  const shadowed = !off.includes('shadow3d') && (s.plugins ?? []).includes('shadow3d')
  lay(s, {
    plugins: [{ name: sky.plugin, before: 'world3d' }],
    world: {
      [sky.plugin]: { ...sky.settings, ...(shadowed ? { off: ['shadow'] } : {}) },
      world3d: { mods: { sky: sky.plugin } },
      ...(shadowed ? { shadow3d: { mods: { sun: sky.plugin } } } : {}),
    },
    prefabs: file.time ? { [sky.plugin]: file.time } : {},
    actors: [{ is: sky.plugin }],
    kinds: { [sky.plugin]: sky.plugin },
  }, file, '')
  world.scenemanager = under(world.scenemanager, { mods: { kinds: [sky.plugin] } }) as Record<string, any>
  // the sky's own shadow is off whatever the scene's own list of what it turns off: the sun's shadow is shadow3d's
  if (shadowed) world[sky.plugin].off = [...new Set([...(world[sky.plugin].off ?? []), 'shadow'])]
}

// The scene, given everything world3d needs (the header's).
export async function scene(given: Scene): Promise<Scene> {
  const place: string | undefined = given.world?.world3d?.place
  const at = place ? `world3d's place ${place}` : 'world3d'
  if (!place) {
    warn({ from: 'world3d', what: 'the scene lists world3d and names no place in world.world3d.place', fix: 'name the place in world.world3d.place and bake it: yarn bake <game>' })
    return given
  }
  const s = structuredClone(given)
  const w3 = s.world!.world3d as Record<string, unknown>
  for (const line of RETIRED) if (w3[line] !== undefined) {
    delete w3[line]
    warn({ from: 'world3d', at, what: `the scene gives world.world3d.${line}, which the place's world file holds now`, fix: `take world.world3d.${line} out of the scene file` })
  }
  const entry = s.world!.loader?.assets?.[`${place}.world`] as { url: string } | undefined
  let file: Record<string, any>
  if (!entry) {
    warn({ from: 'world3d', at, what: `the catalogue has no ${place}.world, so nothing of the place is known and nothing of it is drawn`, fix: 'bake the place: yarn bake <game>' })
    return given
  }
  try { file = JSON.parse(new TextDecoder().decode(await fileAt(entry.url))) }
  catch (e) {
    warn({ from: 'world3d', at, what: `the place's world file ${entry.url} could not be read (${(e as Error).message}), so nothing of the place is drawn`, fix: 'bake the place: yarn bake <game>' })
    return given
  }
  const off = (w3.off as string[] | undefined) ?? []
  const all = defaults as unknown as Defaults
  let holds: string[] = []
  if (!Array.isArray(file.holds)) warn({ from: 'world3d', at, what: 'the place\'s world file was baked before it said what the place holds, so only world3d\'s always-on lines are given', fix: 'bake the place again: yarn bake <game>' })
  else holds = file.holds
  for (const name of ['always', ...holds]) {
    if (off.includes(name)) continue
    const block = all[name]
    if (!block) {
      warn({ from: 'world3d', at, what: `the place's world file holds ${name}, which world3d.scene.json has no block of`, fix: `give world3d.scene.json a ${name} block, or bake the place again` })
      continue
    }
    if (name === 'lod3d') {
      const settings = await scattered(s, place, at)
      if (!settings) continue
      lay(s, settings, file, place)
    }
    lay(s, block, file, place)
  }
  skied(s, file, off)
  for (const p of off) {
    if (!(s.plugins ?? []).includes(p)) continue
    s.plugins = s.plugins!.filter(q => q !== p)
    delete s.world![p]
  }
  return overridden(s)
}
