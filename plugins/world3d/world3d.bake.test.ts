// world3d's bake without the library: what it writes into a scene's catalogue, and which places a command picks. The
// places are the games' own, as their bake files list them; each scene file is read as its last bake wrote it.
import { expect, test } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { catalogue, files, held, lacking, picked, scattered, type Place, type Scatter } from './world3d.bake.ts'
import { AREAS, PARTS, ROOMS, WORLD } from './world3d.sim.ts'

const games = path.join(import.meta.dirname, '..', '..', 'games')
// each game's places, as its bake file lists them
const PLACES: Record<string, Place[]> = {
  demo_world3d: [
    { stronghold: 'winterfell/smallville', folder: '', scene: 'main.scene.json', field: 'demo_world3d.field.json' },
    { stronghold: 'winterfell/village', folder: 'village', scene: 'village.scene.json', field: 'village/village.field.json' },
    { stronghold: 'winterfell/tavern', folder: 'tavern', scene: 'tavern.scene.json', field: 'tavern/tavern.field.json' },
    { stronghold: 'winterfell/spire', folder: 'spire', scene: 'spire.scene.json', field: 'spire/spire.field.json' },
    { stronghold: 'colonial/yard', folder: 'house', scene: 'house.scene.json', field: 'house/house.field.json' },
    { stronghold: 'lightlab', folder: 'lightlab', scene: 'lightlab.scene.json', field: 'lightlab/lightlab.field.json' },
    { stronghold: 'officebuilding', folder: 'office', scene: 'office.scene.json', field: 'office/office.field.json' },
    { stronghold: 'rome/countryside', folder: 'rome', scene: 'rome.scene.json', field: 'rome/rome.field.json' },
    { stronghold: 'diner', folder: 'diner', scene: 'diner.scene.json', field: 'diner/diner.field.json' },
    { stronghold: 'mansion', folder: 'mansion', scene: 'mansion.scene.json', field: 'mansion/mansion.field.json' },
    { stronghold: 'gothic/cathedral', folder: 'cathedral', scene: 'cathedral.scene.json', field: 'cathedral/cathedral.field.json' },
  ],
  demo_plants3d: [
    { stronghold: 'conservatory', folder: 'conservatory', scene: 'conservatory.scene.json', field: 'conservatory/conservatory.field.json' },
    { stronghold: 'plant_shop', folder: 'shop', scene: 'shop.scene.json', field: 'shop/shop.field.json' },
  ],
}
const urlOf = (game: string, place: Place) => `/games/${game}/assets/${place.folder ? `${place.folder}/` : ''}`
const nameOf = (place: Place) => `${path.basename(place.stronghold!)}.art`

test("a new scene's first bake names every part of world3d's in its catalogue, after what the scene had", () => {
  const diner = PLACES.demo_world3d.find(p => p.scene === 'diner.scene.json')!
  const own = { effects: { type: 'json', url: '/games/demo_world3d/assets/effects.json', preload: true } }
  const made = catalogue(structuredClone(own), '/games/demo_world3d/assets/diner/', 'diner.art', diner)
  expect(Object.keys(made)).toEqual(['effects', ...[...PARTS, ROOMS, WORLD, AREAS].map(part => `diner.art.${part}`)])
  expect(made['diner.art.glb']).toEqual({ type: 'binary', url: '/games/demo_world3d/assets/diner/diner.art.glb', preload: true })
  expect(made['diner.art.areas']).toEqual({ type: 'json', url: '/games/demo_world3d/assets/diner/diner.art.areas.json', preload: true })
})

test('yarn bake <game> <scene> picks that scene\'s place alone, and a scene no place names stops the bake naming those that have one', () => {
  const places = PLACES.demo_world3d
  expect(picked(places)).toBe(places)
  expect(picked(places, 'lightlab').map(p => p.stronghold)).toEqual(['lightlab'])
  expect(() => picked(places.slice(0, 2), 'start')).toThrow("world3d's bake: no place is baked for the scene start; the scenes with places are main, village")
})

test('a place drawn by more scenes than its own is picked by any of them, and each is named when none matches', () => {
  const outpost: Place = { stronghold: 'mech/playarea', folder: 'playarea', scene: 'outpost.scene.json', scenes: ['debug.scene.json'], field: 'land.json' }
  expect(picked([outpost], 'debug')).toEqual([outpost])
  expect(picked([outpost], 'outpost')).toEqual([outpost])
  expect(() => picked([outpost], 'quick')).toThrow("world3d's bake: no place is baked for the scene quick; the scenes with places are outpost, debug")
})

test('--skip leaves each part by its word: the cut and pack the model, the ways the nav, the rooms and world the rooms, the crowd its own, and the refusals none', () => {
  const words = Object.fromEntries(files(PLACES.demo_plants3d[0]).map(f => [f.file, f.skip]))
  expect(words).toEqual({
    '.glb': 'model', '.looks.json': 'model', '.clips.json': 'model', '.shapes3d.json': 'model', '.nav.json': 'nav',
    '.hollows.json': 'model', '.effects.json': 'model', '.crowd.json': 'crowd', '.hairs.json': 'model',
    '.interactions.json': 'model', '.spaces.json': 'model', '.pictures.json': 'model', '.decals.json': 'model', '.rooms.json': 'rooms', '.world.json': 'rooms', '.areas.json': 'model',
    '.terrain3d_layers.json': 'model', '.refusals.json': undefined, '.animals.json': 'crowd', '.bugs.json': 'crowd',
  })
})


// a solver's LOD3D settings: a layer of a kit item, and one of a model of the solver's own
const SCATTER = {
  rings: [100],
  layers: {
    trees: { on: ['land'], rows: { pine: {} }, cell: 10, seed: 1, spacing: 10, density: 1, size: [1, 0], item: { shells: 1 } },
    rocks: { on: ['land'], rows: { rock: {} }, cell: 10, seed: 2, spacing: 10, density: 1, size: [1, 0], mesh: { asset: 'rocks', lods: [0], shadow: 0, leaf: 0 } },
  },
  items: { pine: { kind: 'nature/pine' } },
} satisfies Scatter

test("a solver's LOD3D settings are catalogued with the items and the models they name, an earlier bake's gone and the scene's own kept", () => {
  const url = '/games/g/assets/yard/'
  const own = { type: 'json', url: '/games/g/assets/effects.json' }
  const assets: Record<string, { url: string }> = {
    effects: own,
    'yard.art.oak-glb': { url: `${url}lod3d/oak.glb` },
    boulders: { url: `${url}lod3d/boulders.glb` },
  }
  scattered(assets, url, 'yard.art', SCATTER)
  expect(assets).toEqual({
    effects: own,
    'yard.art.lod3d': { type: 'json', url: `${url}yard.art.lod3d.json`, preload: true },
    'yard.art.pine-glb': { type: 'binary', url: `${url}lod3d/pine.glb`, preload: true },
    'yard.art.pine-item': { type: 'json', url: `${url}lod3d/pine.item.json`, preload: true },
    rocks: { type: 'model', url: `${url}lod3d/rocks.glb`, preload: true },
  })
  // the solver's file taken away
  scattered(assets, url, 'yard.art')
  expect(assets).toEqual({ effects: own })
  const mine = { type: 'model', url: '/games/g/assets/rocks.glb' }
  const scene: Record<string, { url: string }> = { rocks: mine }
  scattered(scene, url, 'yard.art', SCATTER)
  expect(scene.rocks).toBe(mine)
})

test('a place holds lod3d only where its solver has LOD3D settings', () => {
  const content = { things: false, people: false, hair: false, animals: false, bugs: false, terrain3d: true }
  expect(held(content, false)).toEqual(['terrain3d'])
  expect(held({ ...content, lod3d: true }, false)).toEqual(['terrain3d', 'lod3d'])
})

test('--skip model names a scattered item the game has not got', () => {
  const into = fs.mkdtempSync(path.join(os.tmpdir(), 'world3d-bake-'))
  try {
    const place = PLACES.demo_plants3d[0]
    for (const { file } of files(place)) fs.writeFileSync(path.join(into, `yard.art${file}`), '{"areas":[]}')
    expect(lacking(place, 'yard.art', into, new Set(['model']), false)).toBeUndefined()
    expect(lacking(place, 'yard.art', into, new Set(['model']), false, ['pine'])).toBe(path.join(into, 'lod3d', 'pine.glb'))
  } finally { fs.rmSync(into, { recursive: true }) }
})
