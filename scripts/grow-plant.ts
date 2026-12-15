// A plant grown offline and written to a file a scene loads: `yarn grow-plant <scene.json> <plant> <age> <out.json>`.
//
// It reads the scene file: its plant sheet and atlas (the catalogue entries `world.plants3d` names, read from where
// their urls point in this repo), the scene's one plant actor of `<plant>`, whose `pos` it is grown at, and the shapes
// it meets, the solids of every `world.plants3d.mods.solids` and `behaviors` mod, read off the scene's actors. It grows
// the plant from its seed to `<age>` days, as plants3d does in a game, with no tends and the conditions its actor was
// given (`got`), and writes `Grown` (`plugins/plants3d/plants3d.rules.ts`): `{ plant, age, next, str, counts }`. A plant row that names the file as its `grown`
// is grown on from it (`plugins/plants3d/plants3d.sim.ts`).
import fs from 'node:fs'
import path from 'node:path'
import type { W } from '#engine/engine.ts'
import { modsOf, prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { asking, growingOn, wordsOf, type Atlas, type Behaviors, type Sheet, type Solid } from '#plugins/plants3d/plants3d.sim.ts'
import { plantOf } from '#plugins/plants3d/plants3d.words.ts'
import type { Grown } from '#plugins/plants3d/plants3d.rules.ts'

const [sceneFile, name, ageArg, out] = process.argv.slice(2)
if (!out) throw new Error('grow-plant: yarn grow-plant <scene.json> <plant> <age> <out.json>')
const age = Number(ageArg)
if (!Number.isFinite(age) || age < 0) throw new Error(`grow-plant: the age ${ageArg} is not a number of days`)

const root = path.join(import.meta.dirname, '..')
const scene = JSON.parse(fs.readFileSync(sceneFile, 'utf8'))
const world = scene.world
const p = world.plants3d
const file = (catalogued: string) => {
  const a = world.loader.assets[catalogued]
  if (!a) throw new Error(`grow-plant: the scene's catalogue has no ${catalogued}`)
  return JSON.parse(fs.readFileSync(path.join(root, a.url), 'utf8'))
}
const sheet = file(p.sheet) as Sheet
const atlas = file(p.atlas) as Atlas

// the scene's actors as the rows a boot makes of them
const rows = scene.actors.map(({ is, ...over }: { is: string }, i: number) => ({ id: i + 1, kind: is, data: { ...structuredClone(scene.prefabs[is]), ...over } }))
const w = { world, all: (kind: string) => rows.filter((r: { kind: string }) => r.kind === kind) } as unknown as W
const mine = rows.filter((r: { kind: string; data: any }) => p.kinds.includes(r.kind) && r.data.plant === name)
if (mine.length !== 1) throw new Error(`grow-plant: the scene has ${mine.length} plant actors of ${name}, and the plant is grown where its one actor stands`)
const row = { ...mine[0].data, age, tends: [], met: [], grown: undefined }

await prepare({}, [], world)
const solids = modsOf<(w: W) => Solid[]>(world, 'plants3d', 'solids').flatMap(f => f(w))
const behaviors: Behaviors = Object.assign({}, ...modsOf<() => Behaviors>(world, 'plants3d', 'behaviors').map(f => f()))
const ground: number = p.ground
const ask = asking(atlas, name, () => ground, solids, behaviors)
const plant = plantOf(sheet, p.sheet, name, wordsOf(w))

const { str, next, counts } = growingOn(plant, row, ask, p.stems.steps)
for (const m of str) for (const [k, v] of Object.entries(m.p)) {
  if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`grow-plant: module ${m.s} ${m.id}'s ${k} is ${v}, which a json file cannot hold`)
}
const grown: Grown = { plant: name, age, next, str, counts }
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, JSON.stringify(grown))
console.log(`${name} grown to ${age} days among ${solids.length} shapes: ${str.length} modules, ${out}`)
