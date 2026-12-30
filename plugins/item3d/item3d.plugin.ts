// item3d: kit items of the library's pro-ng, drawn in supershader3d's one shader. An item is one kit kind built with
// its keys (a wrench, a helmet, a lantern), baked by the bake's `items` tool (`scripts/items.ts`) into a glb and a
// sidecar. world3d is a place, what stands still and is stood on; item3d is the things that move: lying loose in the
// scene as rows, or held by a body, handed to the plugin that draws the body through item3d's mods. It has no server
// half and no row of its own. Its numbers are the scene's `world.item3d`:
//   items  `{ <item>: { glb, file } }`: each item's glb, a `binary` entry of the loader's catalogue, and its sidecar
//          `<item>.item.json`, a `json` entry with `preload`
//   kinds  `{ <kind>: { item } }`, left out when no item lies loose: every row of a kind listed is drawn as that
//          item, at the row's `pos` [x, y, z] metres, turned by its `rot` [x, y, z, w]. A kind naming an item `items`
//          has not throws.
//   bodies the name in the loader's catalogue of the bodies sheet (The sheet, below), a `json` entry, left out
//          when no body is dressed from one
// A field of `world.item3d`, of an item or of a kind that is none of these throws, naming it.
//
// The sheet. The bodies sheet (`item3d.bodies.ts` says every field) is, for each body a game draws, what it holds
// and where (`holds`), what it wears (`wears`) and its capsules (`capsules`). item3d reads it and draws none of it:
// each part goes to the plugin that does, through a mod of item3d's that the scene names in that plugin's `mods`:
//   holds on a bone    anim's and motion3d's `props` mod (`item3d.anim.ts`, `item3d.motion3d.ts`): the props of the
//                      kind of that name, after the kind's own
//   holds on a place   crowd3d's `items` mod (`item3d.crowd3d.ts`): how each item sits on each place
//   wears              fabric3d's `attach` mod (`item3d.fabric3d.ts`): each fabric kept on every body of that name
//   capsules           anim's and motion3d's `capsules` mod: the capsules of the kind of that name, after its own
// The sheet is checked when it lands and again whenever the loader hands a new one (the file written while the
// game runs), and a sheet that is not one throws, naming the body and the field. Until it lands each mod hands
// nothing: no body holds, wears or is met, and crowd3d waits for it before it builds.
//
// The sidecar is `{ item, kind, keys, materials, clips, spawns, pictures, grows, wears, guns }` (`Sidecar`, `scripts/items.ts`):
// `materials` the names of the item's materials in the order its glb's vertices count them, `clips` its clips as
// pro-ng wrote them, `spawns` the effects that burn on it, `[{ effect, at, dir }]`, each a point in metres and a way
// in its own frame (The effects, below), and `guns`, for a gun, its kit kind's gun file (`Kit`,
// `plugins/guns3d/guns3d.sheet.ts`), which the guns3d workshop makes a game's gun from, null for an item that is no
// gun; item3d reads nothing of it. A scene
// has one looks file, which holds every material of every item beside the scene's own (the bake composes them:
// `items` hands back the items' materials for the `looks` tool). As an item is made, each vertex's `lookId`, and the
// material's number in its `lookInfo`, is renumbered from the item's own count to the number that material has in the
// scene's looks file, by its name. A material the looks file has not throws, naming the item and the material.
//
// An item is made once its glb has landed and supershader3d's looks file has: the glb unpacked and assembled as a
// place's is (`plugins/supershader3d/supershader3d.glb.ts`), every mesh in one geometry, each triangle in the run of
// the call that draws its material, at most three calls.
//
// The effects. An item's own particles and lamps, which its kit kind says, burn on every copy of it drawn, wherever
// it is, through particle3d: a scene with `world.particle3d.mods: { sources: ['item3d'] }` (`item3d.particle3d.ts`)
// is handed, each frame, a source for each spawn of each copy, naming the spawn's effect, at the spawn's point and
// along its way as the copy stands then. A spawn with a `node` goes with that joint of a copy that has bones, by how
// far the joint stands from its rest (`jointMove`, as world3d carries a place's), so an effect on a wing that folds
// goes with it; a node the copy's skin has not throws, naming it. A copy's `userData.drivers`, numbers by name, each
// a driver of the effects file, drive its effects alone (a plane setting how hard it pulls); a copy with none plays
// them at the page's drivers. A copy is an object `mesh(item)` handed out that is in a scene and shown
// (a loose item, a prop anim or motion3d hangs on a bone), or one a plugin that draws its own copies says it carries
// (`carried`, below: crowd3d's people's, through `item3d.crowd3d.ts`). The scene's effects file lists each item's
// `<item>.effects.json` under `files`, and particle3d is listed after the plugins that pose the bodies. With no such
// mod named nothing burns.
//
// The pictures. The pictures an item's kit kind hangs (the sidecar's `pictures`, a photo in a frame) are pressed onto
// every copy of it that is a loose object (`mesh`), through decal3d: a scene with `world.decal3d.mods: { sources:
// ['item3d'] }` (`item3d.decal3d.ts`) is handed, each frame, a mark for each picture of each such copy, at its point,
// along its way and with its top up as the copy stands then. decal3d presses each once and hangs it on the copy, so it
// moves with it. The scene's decal3d looks file holds each picture's look and its catalogue each picture (the bake's
// items tool writes both). With no such mod named no picture shows.
//
// The hair. The hair an item's kit kind grows (the sidecar's `grows`, `[{ row, number, part, hair }]`: a part of
// the item, its thing's row and its number in its thing, which each vertex's `lookInfo` holds, and the hair's name
// in the scene's hairs file) grows on every copy of it through hair3d, whose `skins` and `behaviors` name item3d
// (`item3d.hair3d.ts`): each such part is a skin, its triangles alone. Every copy that stands stiff is one wearer of
// all of them, each copy a row of one texture of matrices, a draw for all; a copy with bones of its own is a wearer
// by itself on its own skin's bones, so a part a bone carries takes its hair with it.
//
// The cloth. The fabrics an item's kit kind hangs (the sidecar's `wears`, names in the scene's fabrics file, whose
// pins the bake's items tool wrote) hang on every copy of it through fabric3d, whose `attach` and `sources` name
// item3d (`item3d.fabric3d.ts`): each copy is a thing of the item's own `of` (`wornAs`), its points the item
// (`item`, `STIFF`) and, for a copy with bones, each bone of it.
//
// What it hands out, for its mods and for a game's own look:
//   ready(item)   whether the item is made
//   moves(item)   whether the made item moves (a skin, morph targets), so each copy is its own object with its own
//                 bones, which `parts` cannot instance
//   mesh(item)    a new object of the item, at the item's own zero, y up, metres, wearing supershader3d's materials,
//                 casting and taking shadows (one that draws see-through triangles casts in supershader3d's `shadow()`,
//                 so its shadow has the look's alpha and moves as the look moves it) and marked moving (`userData.moving`, so lights3d draws its shadow each
//                 frame). An item that stands still is a Mesh that shares the item's one geometry; an item that moves
//                 (a skin, morph targets) is its own SkinnedMesh or Mesh with its own bones, and every clip of its
//                 sidecar whose `start` is `on` plays on it from then, advanced each tick by the engine's `dt`. It is
//                 never culled, and says where it is in `userData.bounds`, written in item3d's `afterTick`: a skin's,
//                 the sphere round its bones as they stand, grown by the farthest any vertex stood from a bone that
//                 holds it, in that bone's own frame as bound, times the largest scale a bone carries; a mesh of
//                 morph targets', its geometry's sphere (every target in it) where the object stands. The
//                 object is the caller's to add to the scene and to take away; one taken away is forgotten on the
//                 next tick. It is never dressed again by its caller: `render3d.dress` would write over the looks.
//   pose(object, clips)  an object of a moving item `mesh` handed out posed by its own clips at the times given,
//                 `[{ thing, clip, t }]`, each a clip of the item's own thing (its sidecar's first, the kit kind the
//                 item was built as; a compound's clips move every piece it places), or with `thing` of that thing
//                 of the item (a plane's `p51d/aileron L`), at `t` seconds, held within the
//                 clip. Each is laid on in the list's order, alone, so a clip later in the list sets the bones it
//                 moves over what an earlier one set, and a bone no clip of the list moves stays as it was last
//                 posed (as the item was built, before any). A gun posed `[count 30, select_auto, fire]` shows 30
//                 rounds, its selector on auto and a shot at `t`. A clip the item has not, or an object `mesh`
//                 did not hand out for a moving item, throws. A clip posed is not run by the tick: what poses it
//                 poses it every frame it wants it.
//   clips(item, thing)  a moving item's own clips (its sidecar's first thing's, or with `thing` that thing's of
//                 it, which throws for a thing it has not; each a clip of the glb's animation it
//                 names) as three's AnimationClips by their names in the sidecar, each track keyed by its bone's
//                 name, so one list plays on every copy `mesh` hands out, made once. An item with no skin throws,
//                 and so does a clip naming an animation the glb has not. anim draws an item as a body by them
//                 (`item3d.anim.ts`, `models`).
//   parts(item)   the item as geometries a plugin instances itself, `{ call, geometry }[]`, one for each call that
//                 draws any of it, each with every vertex attribute the looks read, for crowd3d's held copies. An
//                 item that moves throws: a copy posed on the GPU by one bone has no bones of its own.
//   rig(item)     the item as a plugin draws many copies of it on the GPU and poses each by the item's own bones:
//                 `{ parts, bones, clips, pose }`. `parts` as `parts` hands them, `{ call, geometry }[]`, one for each
//                 call that draws any of it, each vertex also its four bones' numbers (`rigBones`) and their shares,
//                 adding to 1 (`rigWeights`); `bones` how many; `clips` each clip of the item's own thing by its name,
//                 `{ seconds, start, bones }`, `bones` the numbers of those it moves; and `pose(clips)` every bone's
//                 matrix, sixteen numbers each, column-major, from where a vertex is as the item was built to where it
//                 is with the clips laid on from its rest, `[{ clip, t }]` as `pose` takes them. A vertex is put
//                 through its bones' matrices weighted by their shares. An item that stands still has no bones: its
//                 parts are `parts`', with no `rigBones`, and `pose` hands back nothing. The item is posed on a copy of
//                 its own that is in no scene.
//   card(item)    the item's LOD card as `parts` hands the item, `{ call, geometry }[]`, in the item's own frame: the
//                 glb's mesh `lod`, which the bake writes for an item whose sheet entry says `"lod": true` (a flat card
//                 as wide and high as the item, wearing its own picture, `scripts/items.ts`). The card is never part of
//                 the item: `mesh` and `parts` leave it out. An item with no card throws. lod3d draws it in its far
//                 shells (`item3d.lod3d.ts`, `card`).
//   sidecar(item) the item's sidecar
//   bodies()      the bodies of the sheet, `{ <body>: { holds, wears, capsules } }`, checked, the sheet's own
//                 objects, so a number changed in one is read where it is; `{}` with no `bodies` named, and
//                 undefined until the sheet has landed, which it asks the loader for
//   carried(by, copies)  the copies of items the plugin `by` draws itself this frame, `{ key, item, matrix }[]`
//                 (`Carried`): `key` the same every frame the copy is there, `matrix` column-major from the item's
//                 own frame to the world. Each call takes the place of `by`'s last.
//   sources()     every spawn of every copy this frame as a source of particle3d's (The effects, above), its `on`
//                 `item`, its `of` the item
//   marks()       every picture of every loose copy this frame as a mark of decal3d's (The pictures, above):
//                 `{ key, look, at, normal, up }`, `key` the same every frame the copy is there
//   wearers()     hair3d's wearers of every item that grows hair, and `skin(thing)` the skin of one's part (The
//                 hair, above)
//   things()      fabric3d's things of every copy of an item that hangs cloth, and `hung()` each item's fabrics as
//                 entries of fabric3d's attach, `{ fabric, of }` (The cloth, above)
// Each of the first four throws for an item `world.item3d.items` has not, and `mesh` and `parts` for one not yet
// made.
//
// Its mods hand an item to the plugin that draws a body: `item3d.anim.ts` and `item3d.motion3d.ts` (a prop `{ item,
// bone, at, turn }` beside `{ model, ... }`), `item3d.crowd3d.ts` (an item `{ item, <place>: { at, turn, scale } }`
// beside `{ model, ... }`), each named in that plugin's `mods`; `item3d.lod3d.ts` hands lod3d the word `item`, a layer
// whose rows are items drawn as copies of them scattered round the camera (`world.lod3d.mods.behaviors`, its
// copies that burn, grow or hang handed back to `carried` as `lod3d <layer>`). A prop or an item that names a `model` is a loader
// glb drawn as it always was; nothing of item3d touches it. The same mods hand each plugin its part of the sheet,
// and `item3d.fabric3d.ts` hands fabric3d what each body wears.
//
// It is listed after loader and supershader3d, before anim, motion3d and crowd3d where they hold its items, and
// before render3d; the other orders throw. `close` disposes every geometry it made.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { listed } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Call, Looks } from '#plugins/supershader3d/supershader3d.plugin.ts'
import { assemble, unpack, type Unpacked } from '#plugins/supershader3d/supershader3d.glb.ts'
import { played, type Clips, type Spawn } from '#plugins/world3d/world3d.place.ts'
import type { Source } from '#plugins/particle3d/particle3d.plugin.ts'
import type { Frame, Pose, Skinned, Wearer } from '#plugins/hair3d/hair3d.sim.ts'
import type { Placed, Thing } from '#plugins/fabric3d/fabric3d.plugin.ts'
import type { Kit as Gun } from '#plugins/guns3d/guns3d.sheet.ts'
import { check, type Bodies, type Body } from './item3d.bodies.ts'

// An item's sidecar, as the bake's items tool writes it (`scripts/items.ts`).
// A picture an item hangs, pressed onto every copy by decal3d (The pictures, above): its look in decal3d's looks
// file, its middle, the way the face it goes on looks and the way its top is, in the item's own frame.
export type Picture = { look: string; at: number[]; dir: number[]; up: number[] }
export type Sidecar = { item: string; kind: string; keys: Record<string, unknown>; materials: string[]; clips: Clips; spawns: Spawn[]; pictures: Picture[]; grows: Grow[]; wears: string[]; guns: Gun | null }
// A clip of an item posed at a time (`pose`): of its own thing, or of `thing`, another thing of it by its name.
export type Posed = { thing?: string; clip: string; t: number }
// The point of an item a fabric's pin is `on` when no bone of the item carries it: the item itself.
export const STIFF = 'item'
// A part of an item that grows a hair: the part's name and its number in its thing, the thing's row in the item
// (each vertex's `lookInfo` y and z), and the hair's name in the scene's hairs file.
export type Grow = { row: number; number: number; part: string; hair: string }
// A part of an item as a skin of hair3d's, as `wearers` hands it under the word `item`: the item, the part by its
// row and number, and for a copy with bones of its own, that copy's object.
export type Grown = { item: string; row: number; number: number; object?: THREE.SkinnedMesh }
// hair3d's kind of an item's wearers, which the hairs file's `kinds` lists.
export const wornAs = (item: string) => `item3d/${item}`
// The name of a part's skin, which a hair's `on.meshes` matches.
export const skinName = (row: number, part: string) => `${row} ${part}`
// A copy of an item a plugin draws itself and carries: what it is, the same every frame, its item, and where it
// is this frame, a column-major matrix from the item's own frame to the world.
export type Carried = { key: string; item: string; matrix: number[] }
export type Numbers = { items: Record<string, { glb: string; file: string }>; kinds?: Record<string, { item: string }>; bodies?: string }
export type Part = { call: Call; geometry: THREE.BufferGeometry }
// An item as `rig` hands it, and how it is posed.
export type Rig = { parts: Part[]; bones: number; clips: Record<string, { seconds: number; start: 'on' | 'off'; bones: number[] }>; pose(clips: Posed[]): Float32Array }
// An item made: its glb unpacked and renumbered less its LOD card, whether it moves, the one mesh a still item's
// copies share, and its card (the glb's mesh `lod`) unpacked alone, with its parts once asked for.
type Made = { unpacked: Unpacked; moves: boolean; shared: THREE.Mesh | undefined; parts: Part[] | undefined; card: Unpacked | undefined; cardParts: Part[] | undefined; rig?: Rig }
// the mesh of an item's glb that is its LOD card (the library's pro-ng/lod_card.mjs)
const CARD = 'lod'
type Three = typeof import('three')

const OWN = new Set(['items', 'kinds', 'bodies'])
// The bodies of a scene that names no sheet.
const NOBODY: Record<string, Body> = {}
// The drivers of a source of item3d's whose copy sets none.
const NONE: Record<string, number> = {}

// How far a joint of a skin stands from its rest: its world matrix times its inverse bind matrix, into `move`. A
// point a bone carries, given where it stands with the skin at rest, is where it stands now times this. world3d
// carries a place's effects by it, and item3d a copy's.
export function jointMove(move: THREE.Matrix4, skeleton: THREE.Skeleton, bone: number): THREE.Matrix4 {
  return move.multiplyMatrices(skeleton.bones[bone].matrixWorld, skeleton.boneInverses[bone])
}

// The scene's numbers, checked: every field one of item3d's, every kind's item one of `items`.
export function numbersOf(world: Record<string, any>): Numbers {
  const n = world.item3d as Numbers | undefined
  if (!n) throw new Error('the scene names item3d but gives no world.item3d')
  for (const k of Object.keys(n)) if (k !== 'mods' && !OWN.has(k)) throw new Error(`world.item3d has ${k}, which item3d does not know: its fields are items, kinds and bodies`)
  if (!n.items || typeof n.items !== 'object') throw new Error('world.item3d gives no items')
  for (const [name, item] of Object.entries(n.items)) {
    for (const k of Object.keys(item)) if (k !== 'glb' && k !== 'file') throw new Error(`world.item3d.items.${name} has ${k}; an item is its glb and its file`)
    if (typeof item.glb !== 'string' || typeof item.file !== 'string') throw new Error(`world.item3d.items.${name} is { glb, file }, each the name of a catalogue entry`)
  }
  for (const [kind, k] of Object.entries(n.kinds ?? {})) {
    for (const f of Object.keys(k)) if (f !== 'item') throw new Error(`world.item3d.kinds.${kind} has ${f}; a kind is its item`)
    if (!n.items[k.item]) throw new Error(`world.item3d.kinds.${kind} is the item ${k.item}, which is none of world.item3d.items: ${Object.keys(n.items).join(', ')}`)  }
  if (n.bodies !== undefined && typeof n.bodies !== 'string') throw new Error(`world.item3d.bodies is ${JSON.stringify(n.bodies)}, and it is the name of the bodies sheet in the loader's catalogue`)
  return n
}

// The glb's vertices renumbered from the item's own materials to the scene's: each `lookId`, and the material's
// number in `lookInfo`, the number `idOf` gives the material's name.
export function renumber(unpacked: Unpacked, item: string, materials: string[], idOf: (name: string) => number | undefined) {
  const to = materials.map(name => {
    const id = idOf(name)
    if (id === undefined) throw new Error(`item3d: the item ${item} is drawn in the material ${name}, which the scene's looks file has not: bake the game again, its looks composed with the items' materials`)
    return id
  })
  for (const m of unpacked.meshes) {
    const ids = m.inputs.lookId, info = m.inputs.lookInfo
    for (let v = 0; v < m.count; v++) {
      const was = Math.round(ids[v])
      if (to[was] === undefined) throw new Error(`item3d: a vertex of the item ${item} has the lookId ${ids[v]}, and its sidecar lists ${materials.length} materials`)
      ids[v] = to[was]
      if (info) info[v * 3] = to[was]
    }
  }
}

// A clip of an item's own thing as `pose` lays it on: each of its tracks resolved to the part it writes and a sampler
// of it, and its length. It is sampled and written by hand, never played by the copy's mixer: three's mixer puts
// every part an action moved back to its rest the moment the action stops, so clips laid on one after another
// through it would each undo the last.
type Sampled = { duration: number; writes: { sample: THREE.Interpolant; write: (v: ArrayLike<number>) => void }[] }

function sampled(object: THREE.Object3D, clip: THREE.AnimationClip): Sampled {
  const parts = new Map<string, THREE.Object3D>()
  object.traverse(o => parts.set(o.uuid, o))
  const writes = clip.tracks.map(track => {
    const dot = track.name.indexOf('.')
    const on = track.name.slice(0, dot), path = track.name.slice(dot + 1)
    // every track has its interpolation's sampler maker, which three's types leave out
    const sample = (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant()
    const morph = /^morphTargetInfluences\[(\d+)\]$/.exec(path)
    if (morph) {
      const k = Number(morph[1])
      const mesh = object as THREE.Mesh
      return { sample, write: (v: ArrayLike<number>) => { mesh.morphTargetInfluences![k] = v[0] } }
    }
    const part = parts.get(on)
    if (!part) throw new Error(`item3d: the clip ${clip.name}'s track ${track.name} moves a part the copy has not`)
    if (path === 'quaternion') return { sample, write: (v: ArrayLike<number>) => { part.quaternion.fromArray(v as number[]) } }
    if (path === 'position') return { sample, write: (v: ArrayLike<number>) => { part.position.fromArray(v as number[]) } }
    if (path === 'scale') return { sample, write: (v: ArrayLike<number>) => { part.scale.fromArray(v as number[]) } }
    throw new Error(`item3d: the clip ${clip.name}'s track ${track.name} moves ${path}, which pose does not write`)
  })
  return { duration: clip.duration, writes }
}

// A geometry's groups as geometries of their own, one a call, each vertex attribute kept.
function split(T: Three, mesh: THREE.Mesh, looks: Looks): Part[] {
  const g = mesh.geometry
  const index = g.index!.array
  const lookId = g.getAttribute('lookId')
  return g.groups.map(group => {
    const call = looks.materials[Math.round(lookId.getX(index[group.start]))].call
    const used = new Map<number, number>()
    const order: number[] = []
    const out = new Uint32Array(group.count)
    for (let i = 0; i < group.count; i++) {
      const v = index[group.start + i]
      let at = used.get(v)
      if (at === undefined) { at = order.length; used.set(v, at); order.push(v) }
      out[i] = at
    }
    const geometry = new T.BufferGeometry()
    for (const [name, a] of Object.entries(g.attributes)) {
      const from = a.array as Float32Array, size = a.itemSize
      const values = new Float32Array(order.length * size)
      order.forEach((v, k) => { for (let c = 0; c < size; c++) values[k * size + c] = from[v * size + c] })
      geometry.setAttribute(name, new T.BufferAttribute(values, size))
    }
    geometry.setIndex(new T.BufferAttribute(out, 1))
    geometry.computeBoundingSphere()
    return { call, geometry }
  })
}

export function item3d() {
  let three: Three | undefined
  let numbers: Numbers | undefined
  let plugins: Plugins | undefined
  let started = false
  let starts = 0
  const made = new Map<string, Made>()
  // each moving item's own clips as `clips` hands them, made once
  const clipsOf = new Map<string, THREE.AnimationClip[]>()
  // each glb unpacked, waiting on the looks file
  const landed = new Map<string, Unpacked>()
  // how many items' glbs are on their way or being unpacked
  let coming = 0
  // a glb that landed and could not be unpacked, thrown by the next tick
  let broken: Error | undefined
  const geometries: THREE.BufferGeometry[] = []
  // every object of a moving item handed out, with its mixer, its clips of the item's own thing by name (each its
  // tracks, the part each writes and the sampler that reads it at a time), and whether it has been seen in a scene
  const moving = new Map<THREE.Object3D, { mixer: THREE.AnimationMixer; own: Map<string, Sampled>; item: string; placed: boolean }>()
  // every object handed out of an item that has spawns, pictures, hair or cloth, and whether it has been seen in a scene
  const burning = new Map<THREE.Object3D, { item: string; placed: boolean }>()
  // the copies other plugins carry this frame, by the plugin that carries them
  const carrying = new Map<string, Carried[]>()
  // the loose items drawn, by their row's id
  const loose = new Map<number, { object: THREE.Object3D; item: string }>()
  // the bodies sheet the loader last handed, once checked, and the sheet asked of the loader
  let sheet: Bodies | undefined
  let asked: string | undefined

  const known = (item: string) => {
    if (!numbers?.items[item]) throw new Error(`item3d has no item ${item}: world.item3d.items has ${Object.keys(numbers?.items ?? {}).join(', ') || 'none'}`)
  }
  const got = (item: string) => {
    known(item)
    const it = made.get(item)
    if (!it) throw new Error(`item3d: the item ${item} is not made yet; ask ready(item) first`)
    return it
  }
  const material = (call: Call) => {
    const m = plugins!.supershader3d.material(call) as THREE.Material | undefined
    if (!m) throw new Error(`item3d: an item draws ${call} triangles, and supershader3d has no ${call} material`)
    return m
  }
  // whether an object is in a scene with nothing over it hidden
  const shown = (object: THREE.Object3D) => {
    if (!object.parent) return false
    for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false
    return true
  }
  // each part's skin, once made, and each item's copies that stand stiff, as hair3d reads them: a float texture
  // of four texels a row, a copy's matrix a row, made again twice as tall when the copies outgrow it
  const skins = new Map<string, Skinned>()
  const stiff = new Map<string, { texture: THREE.DataTexture; room: number }>()
  // The stiff copies of an item this moment, each one's matrix a row of its texture: every object of it in a scene
  // and shown that has no bones of its own, then every copy a plugin carries.
  const standing = (item: string) => {
    const T = three!
    const matrices: ArrayLike<number>[] = []
    for (const [object, b] of burning) {
      if (b.item !== item || (object as THREE.SkinnedMesh).isSkinnedMesh || !shown(object)) continue
      object.updateWorldMatrix(true, false)
      matrices.push(object.matrixWorld.elements)
    }
    for (const copies of carrying.values()) for (const c of copies) if (c.item === item) matrices.push(c.matrix)
    let s = stiff.get(item)
    if (!s || s.room < matrices.length) {
      s?.texture.dispose()
      const room = Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(1, matrices.length))))
      const texture = new T.DataTexture(new Float32Array(room * 16), 4, room, T.RGBAFormat, T.FloatType)
      texture.minFilter = texture.magFilter = T.NearestFilter
      stiff.set(item, (s = { texture, room }))
    }
    const data = s.texture.image.data as Float32Array
    matrices.forEach((m, i) => data.set(m, i * 16))
    s.texture.needsUpdate = true
    return { texture: s.texture, copies: matrices.length, matrices }
  }
  // Where a moving item's object can be now, into its `userData.bounds` (`mesh`, above).
  const farOf = new WeakMap<THREE.BufferGeometry, number>()
  const bound = (object: THREE.Mesh) => {
    const T = three!
    const into = object.userData.bounds as THREE.Sphere
    object.updateWorldMatrix(true, true)
    const g = object.geometry
    if (!(object as THREE.SkinnedMesh).isSkinnedMesh) {
      if (!g.boundingSphere) g.computeBoundingSphere()
      into.copy(g.boundingSphere!).applyMatrix4(object.matrixWorld)
      return
    }
    const skin = object as THREE.SkinnedMesh, sk = skin.skeleton
    // the farthest any vertex stood from a bone that holds it, in that bone's own frame as bound
    let far = farOf.get(g)
    if (far === undefined) {
      const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight')
      const v = new T.Vector3(), local = new T.Vector3()
      far = 0
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(skin.bindMatrix)
        for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > 0) far = Math.max(far, local.copy(v).applyMatrix4(sk.boneInverses[si.getComponent(i, k)]).length())
      }
      farOf.set(g, far)
    }
    const b = new T.Box3(), at = new T.Vector3()
    let scale = 0
    for (const bone of sk.bones) {
      b.expandByPoint(at.setFromMatrixPosition(bone.matrixWorld))
      scale = Math.max(scale, bone.matrixWorld.getMaxScaleOnAxis())
    }
    b.getBoundingSphere(into).radius += far * scale
    if (skin.bindMode === T.DetachedBindMode) into.applyMatrix4(new T.Matrix4().multiplyMatrices(skin.matrixWorld, skin.bindMatrixInverse))
  }
  const lit = <O extends THREE.Object3D>(o: O) => {
    const through = plugins!.supershader3d.material('seeThrough')
    const worn = (o as unknown as THREE.Mesh).material
    if (through && (Array.isArray(worn) ? worn.includes(through) : worn === through)) (o as unknown as THREE.Mesh).customDepthMaterial = plugins!.supershader3d.shadow()
    o.castShadow = true
    o.receiveShadow = true
    o.userData.moving = true
    return o
  }

  // An item made of its unpacked glb, once the looks file has landed.
  function make(item: string, whole: Unpacked) {
    const p = plugins!, T = three!
    const side = me.sidecar(item)
    renumber(whole, item, side.materials, name => p.supershader3d.idOf(name))
    // the item is every mesh but its LOD card, which is drawn only where lod3d asks for it (`card`)
    const lod = whole.meshes.find(m => m.name === CARD)
    const unpacked: Unpacked = { ...whole, meshes: whole.meshes.filter(m => m.name !== CARD) }
    const card: Unpacked | undefined = lod && { info: whole.info, meshes: [lod], animations: [] }
    const moves = !!unpacked.skin || unpacked.meshes.some(m => m.targets)
    let shared: THREE.Mesh | undefined
    if (!moves) {
      shared = assemble(T, unpacked, p.supershader3d.looks() as Looks, material)
      geometries.push(shared.geometry)
    }
    made.set(item, { unpacked, moves, shared, parts: undefined, card, cardParts: undefined })
  }

  const me = {
    tick(p: Plugins) {
      plugins = p
      const scene = p.wire.scene
      numbers = numbersOf(scene.world!)
      if (!started) {
        const order = listed(scene)
        const before = (a: string) => order.includes(a) && order.indexOf(a) < order.indexOf('item3d')
        if (!p.supershader3d) throw new Error('item3d draws through supershader3d, which this scene does not name')
        if (!p.render3d) throw new Error('item3d draws through render3d, which this scene does not name')
        if (!before('loader')) throw new Error("item3d is listed before the loader, whose glbs it asks for in its tick")
        if (!before('supershader3d')) throw new Error('item3d is listed before supershader3d, whose looks its items are made in')
        if (before('render3d')) throw new Error("item3d is listed after render3d, which would draw its items a frame late")
        for (const host of ['anim', 'motion3d', 'crowd3d']) if (before(host)) throw new Error(`item3d is listed after ${host}, which asks it for the items it holds in its own tick`)
        started = true
        three = p.render3d.THREE as Three
        const mine = ++starts
        for (const [item, { glb }] of Object.entries(numbers.items)) {
          // The loader writes a glb that fails to land to the console once itself; one that lands and is no glb
          // item3d can draw is thrown by the next tick, naming the item.
          coming++
          p.loader.load(glb).then((file: { bytes: Uint8Array }) =>
            unpack(file.bytes).then(
              unpacked => { if (mine === starts && started) landed.set(item, unpacked) },
              (e: Error) => { if (mine === starts && started) broken = new Error(`item3d: the item ${item}'s glb ${glb} is not one it draws: ${e.message}`) },
            )).catch(() => {}).finally(() => { coming-- })
        }
      }
      if (broken) { const e = broken; broken = undefined; throw e }
      if (landed.size && p.supershader3d.looks()) {
        for (const [item, unpacked] of landed) make(item, unpacked)
        landed.clear()
      }
      // the clips of every moving item's object, and those taken out of their scene forgotten
      const dt = scene.prefabs.engine.dt as number
      for (const [object, m] of moving) {
        if (object.parent) m.placed = true
        else if (m.placed) { m.mixer.stopAllAction(); m.mixer.uncacheRoot(object); moving.delete(object); continue }
        m.mixer.update(dt)
      }
      for (const [object, b] of burning) {
        if (object.parent) b.placed = true
        else if (b.placed) burning.delete(object)
      }
      // the loose items: every row of a kind `kinds` lists, drawn where it lies
      const kinds = numbers.kinds ?? {}
      const seen = new Set<number>()
      for (const r of p.wire.rows as Row[]) {
        const k = kinds[r.kind]
        if (!k) continue
        seen.add(r.id)
        let it = loose.get(r.id)
        if (it && it.item !== k.item) { it.object.removeFromParent(); loose.delete(r.id); it = undefined }
        if (!it) {
          if (!made.has(k.item)) continue
          it = { object: me.mesh(k.item), item: k.item }
          it.object.name = `item3d ${r.kind} ${r.id}`
          p.render3d.scene.add(it.object)
          loose.set(r.id, it)
        }
        const pos = r.data.pos as number[] | undefined, rot = r.data.rot as number[] | undefined
        if (!Array.isArray(pos) || pos.length !== 3 || !Array.isArray(rot) || rot.length !== 4) throw new Error(`item3d: the ${r.kind} ${r.id} lies loose with no pos [x, y, z] and rot [x, y, z, w]`)
        it.object.position.fromArray(pos)
        it.object.quaternion.fromArray(rot)
      }
      for (const [id, it] of loose) if (!seen.has(id)) { it.object.removeFromParent(); loose.delete(id) }
    },
    afterTick() {
      // every moving item's object, where this frame has placed it
      for (const object of moving.keys()) bound(object as THREE.Mesh)
    },
    loading: (): string | undefined => (coming ? `${coming} items` : undefined),
    ready(item: string) {
      known(item)
      return made.has(item)
    },
    moves(item: string) {
      return got(item).moves
    },
    mesh(item: string): THREE.Object3D {
      const it = got(item)
      const T = three!
      const side = me.sidecar(item)
      const burns = <O extends THREE.Object3D>(o: O) => {
        if (side.spawns.length || side.pictures?.length || side.grows.length || side.wears.length) burning.set(o, { item, placed: false })
        return o
      }
      if (it.shared) return burns(lit(new T.Mesh(it.shared.geometry, it.shared.material)))
      const object = burns(lit(assemble(T, it.unpacked, plugins!.supershader3d.looks() as Looks, material)))
      geometries.push(object.geometry)
      object.frustumCulled = false
      object.userData.bounds = new T.Sphere()
      bound(object)
      const mixer = new T.AnimationMixer(object)
      const own = new Map<string, Sampled>()
      for (const clip of played(T, mixer, object, it.unpacked, side.clips)) {
        if (clip.start) clip.action.play()
        own.set(`${clip.thing}\n${clip.clip}`, sampled(object, clip.action.getClip()))
      }
      moving.set(object, { mixer, own, item, placed: false })
      return object
    },
    pose(object: THREE.Object3D, clips: Posed[]) {
      const m = moving.get(object)
      if (!m) throw new Error('item3d: pose is handed an object that is no copy mesh() made of a moving item')
      const first = me.sidecar(m.item).clips.things[0]?.thing
      for (const { thing = first, clip, t } of clips) {
        const s = m.own.get(`${thing}\n${clip}`)
        if (!s) throw new Error(`item3d: the item ${m.item} has no clip ${clip} of ${thing}: its clips are ${[...m.own.keys()].map(k => k.replace('\n', ' ')).join(', ')}`)
        const at = Math.min(Math.max(t, 0), s.duration)
        for (const w of s.writes) w.write(w.sample.evaluate(at))
      }
    },
    clips(item: string, thing?: string): THREE.AnimationClip[] {
      const it = got(item)
      const of = me.sidecar(item).clips.things.find(t => thing === undefined || t.thing === thing)
      if (thing !== undefined && !of) throw new Error(`item3d: the item ${item} has no thing ${thing}: its things are ${me.sidecar(item).clips.things.map(t => t.thing).join(', ')}`)
      const key = `${item}\n${of?.thing ?? ''}`
      let own = clipsOf.get(key)
      if (own) return own
      const bones = it.unpacked.skin?.bones
      if (!bones) throw new Error(`item3d: the item ${item} has no skin, and its clips move the bones of one`)
      const T = three!
      own = []
      for (const [name, c] of Object.entries(of?.clips ?? {})) {
        if (c.animation === undefined) continue
        const a = it.unpacked.animations.find(a => a.name === c.animation)
        if (!a) throw new Error(`item3d: the item ${item}'s clip ${name} plays the animation ${c.animation}, which its glb has not`)
        own.push(new T.AnimationClip(name, c.seconds, a.tracks.map(t => {
          const bone = bones[t.joint].name
          if (t.path === 'rotation') return new T.QuaternionKeyframeTrack(`${bone}.quaternion`, t.times, t.values)
          return new T.VectorKeyframeTrack(`${bone}.${t.path === 'scale' ? 'scale' : 'position'}`, t.times, t.values)
        })))
      }
      clipsOf.set(key, own)
      return own
    },
    parts(item: string): Part[] {
      const it = got(item)
      if (!it.shared) throw new Error(`item3d: the item ${item} moves (a skin or morph targets), and a copy posed on the GPU by one bone has no bones of its own`)
      if (!it.parts) {
        it.parts = split(three!, it.shared, plugins!.supershader3d.looks() as Looks)
        for (const part of it.parts) geometries.push(part.geometry)
      }
      return it.parts
    },
    rig(item: string): Rig {
      const it = got(item)
      if (it.rig) return it.rig
      const T = three!
      if (!it.unpacked.skin) {
        if (!it.shared) throw new Error(`item3d: the item ${item} moves by morph targets alone, and rig poses an item by its bones`)
        it.rig = { parts: me.parts(item), bones: 0, clips: {}, pose: () => new Float32Array(0) }
        return it.rig
      }
      const object = assemble(T, it.unpacked, plugins!.supershader3d.looks() as Looks, material) as THREE.SkinnedMesh
      const parts = split(T, object, plugins!.supershader3d.looks() as Looks).map(({ call, geometry }) => {
        // the bones and their shares as plain numbers, the shares from bytes to parts of 1
        const index = geometry.getAttribute('skinIndex'), weight = geometry.getAttribute('skinWeight')
        const shares = new Float32Array(weight.array.length)
        for (let i = 0; i < shares.length; i++) shares[i] = (weight.array[i] as number) / 255
        geometry.setAttribute('rigBones', new T.BufferAttribute(Float32Array.from(index.array as ArrayLike<number>), 4))
        geometry.setAttribute('rigWeights', new T.BufferAttribute(shares, 4))
        geometry.deleteAttribute('skinIndex')
        geometry.deleteAttribute('skinWeight')
        geometries.push(geometry)
        return { call, geometry }
      })
      object.geometry.dispose()
      const bones = object.skeleton.bones
      const rest = bones.map(b => ({ position: b.position.clone(), quaternion: b.quaternion.clone(), scale: b.scale.clone() }))
      const clips: Rig['clips'] = {}
      const tracks = new Map<string, { bone: THREE.Bone; path: 'quaternion' | 'position' | 'scale'; sample: THREE.Interpolant }[]>()
      for (const [name, c] of Object.entries(me.sidecar(item).clips.things[0]?.clips ?? {})) {
        if (c.animation === undefined) continue
        const a = it.unpacked.animations.find(a => a.name === c.animation)
        if (!a) throw new Error(`item3d: the item ${item}'s clip ${name} plays the animation ${c.animation}, which its glb has not`)
        const own = a.tracks.map(t => {
          const path = t.path === 'rotation' ? 'quaternion' as const : t.path === 'scale' ? 'scale' as const : 'position' as const
          const track = path === 'quaternion' ? new T.QuaternionKeyframeTrack(`b.${path}`, t.times, t.values) : new T.VectorKeyframeTrack(`b.${path}`, t.times, t.values)
          return { bone: bones[t.joint], joint: t.joint, path, sample: (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant() }
        })
        tracks.set(name, own)
        clips[name] = { seconds: c.seconds, start: c.start, bones: [...new Set(own.map(t => t.joint))] }
      }
      const pose = (posed: Posed[]) => {
        bones.forEach((b, k) => { b.position.copy(rest[k].position); b.quaternion.copy(rest[k].quaternion); b.scale.copy(rest[k].scale) })
        for (const { clip, t } of posed) {
          const own = tracks.get(clip)
          if (!own) throw new Error(`item3d: the item ${item} has no clip ${clip}: its clips are ${Object.keys(clips).join(', ')}`)
          const at = Math.min(Math.max(t, 0), clips[clip].seconds)
          for (const { bone, path, sample } of own) {
            const v = sample.evaluate(at)
            if (path === 'quaternion') bone.quaternion.fromArray(v as unknown as number[])
            else bone[path].fromArray(v as unknown as number[])
          }
        }
        object.updateMatrixWorld(true)
        object.skeleton.update()
        return Float32Array.from(object.skeleton.boneMatrices!)
      }
      it.rig = { parts, bones: bones.length, clips, pose }
      return it.rig
    },
    card(item: string): Part[] {
      const it = got(item)
      if (!it.card) throw new Error(`item3d: the item ${item} has no LOD card: give it "lod": true in the items sheet and bake it again`)
      if (!it.cardParts) {
        const looks = plugins!.supershader3d.looks() as Looks
        const whole = assemble(three!, it.card, looks, material)
        it.cardParts = split(three!, whole, looks)
        whole.geometry.dispose()
        for (const part of it.cardParts) geometries.push(part.geometry)
      }
      return it.cardParts
    },
    sidecar(item: string): Sidecar {
      known(item)
      const side = plugins!.loader.get(numbers!.items[item].file) as Sidecar | undefined
      if (!side) throw new Error(`item3d: the item ${item}'s sidecar ${numbers!.items[item].file} has not landed: give its catalogue entry preload`)
      return side
    },
    carried(by: string, copies: Carried[]) {
      for (const c of copies) known(c.item)
      carrying.set(by, copies)
    },
    sources(): Source[] {
      if (!three) return []
      const T = three
      const out: Source[] = []
      const at = new T.Vector3(), dir = new T.Vector3(), m = new T.Matrix4()
      const move = new T.Matrix4()
      const thrown = (key: string, item: string, matrix: THREE.Matrix4, object?: THREE.Object3D) => {
        const sk = (object as THREE.SkinnedMesh | undefined)?.skeleton
        const drivers = (object?.userData.drivers as Record<string, number> | undefined) ?? NONE
        me.sidecar(item).spawns.forEach((s, i) => {
          // a spawn a bone carries goes with that bone of the copy, through its clips and poses
          const bone = s.node && sk ? sk.bones.findIndex(b => b.name === s.node) : -1
          if (s.node && sk && bone < 0) throw new Error(`item3d: the item ${item}'s effect ${s.effect} goes with the joint ${s.node}, which its skin has not`)
          const by = bone >= 0 ? jointMove(move, sk!, bone) : matrix
          at.fromArray(s.at).applyMatrix4(by)
          dir.fromArray(s.dir).transformDirection(by)
          out.push({ key: `${key} ${i}`, on: 'item', of: item, effect: s.effect, at: at.toArray(), dir: dir.toArray(), drivers })
        })
      }
      for (const [object, b] of burning) {
        if (!shown(object)) continue
        object.updateWorldMatrix(true, true)
        thrown(`item3d ${object.id}`, b.item, object.matrixWorld, object)
      }
      for (const [by, copies] of carrying) for (const c of copies) if (me.sidecar(c.item).spawns.length) thrown(`item3d ${by} ${c.key}`, c.item, m.fromArray(c.matrix))
      return out
    },
    marks(): { key: string; look: string; at: number[]; normal: number[]; up: number[] }[] {
      if (!three) return []
      const T = three
      const out: { key: string; look: string; at: number[]; normal: number[]; up: number[] }[] = []
      const at = new T.Vector3(), dir = new T.Vector3(), up = new T.Vector3()
      for (const [object, b] of burning) {
        const hangs = me.sidecar(b.item).pictures ?? []
        if (!hangs.length || !shown(object)) continue
        object.updateWorldMatrix(true, false)
        hangs.forEach((p, i) => {
          at.fromArray(p.at).applyMatrix4(object.matrixWorld)
          dir.fromArray(p.dir).transformDirection(object.matrixWorld)
          up.fromArray(p.up).transformDirection(object.matrixWorld)
          out.push({ key: `item3d ${object.id} ${i}`, look: p.look, at: at.toArray(), normal: dir.toArray(), up: up.toArray() })
        })
      }
      return out
    },
    hung(): { fabric: string; of: string }[] {
      if (!numbers || !plugins) return []
      return Object.keys(numbers.items).flatMap(item => ((plugins!.loader.get(numbers!.items[item].file) as Sidecar | undefined)?.wears ?? []).map(fabric => ({ fabric, of: wornAs(item) })))
    },
    things(): Thing[] {
      if (!three) return []
      const T = three
      const out: Thing[] = []
      const placed = (m: THREE.Matrix4): Placed => {
        const at = new T.Vector3(), rot = new T.Quaternion()
        m.decompose(at, rot, new T.Vector3())
        return { at: at.toArray(), rot: rot.toArray() }
      }
      for (const [object, b] of burning) {
        if (!me.sidecar(b.item).wears.length || !shown(object)) continue
        const boned = (object as THREE.SkinnedMesh).isSkinnedMesh ? (object as THREE.SkinnedMesh) : undefined
        out.push({
          key: `item3d ${object.id}`, of: wornAs(b.item),
          point(on) {
            object.updateWorldMatrix(true, false)
            if (on === STIFF) return placed(object.matrixWorld)
            const k = boned ? boned.skeleton.bones.findIndex(bone => bone.name.endsWith(on)) : -1
            if (k < 0) return undefined
            const bone = boned!.skeleton.bones[k]
            bone.updateWorldMatrix(true, false)
            // where the skin puts a point of the item's own frame that this bone carries whole
            return placed(new T.Matrix4().multiplyMatrices(object.matrixWorld, boned!.bindMatrixInverse).multiply(bone.matrixWorld).multiply(boned!.skeleton.boneInverses[k]).multiply(boned!.bindMatrix))
          },
        })
      }
      const m = new T.Matrix4()
      for (const [by, copies] of carrying) for (const c of copies) {
        if (!me.sidecar(c.item).wears.length) continue
        out.push({ key: `item3d ${by} ${c.key}`, of: wornAs(c.item), point: on => (on === STIFF ? placed(m.fromArray(c.matrix)) : undefined) })
      }
      return out
    },
    wearers(): Wearer[] {
      if (!three) return []
      const out: Wearer[] = []
      const still = new Set<string>()
      for (const [object, b] of burning) {
        const grows = me.sidecar(b.item).grows
        if (!grows.length || !shown(object)) continue
        if ((object as THREE.SkinnedMesh).isSkinnedMesh) out.push({ id: `item3d ${b.item} ${object.id}`, kind: wornAs(b.item), skins: grows.map(g => ({ item: { item: b.item, row: g.row, number: g.number, object: object as THREE.SkinnedMesh } satisfies Grown })) })
        else still.add(b.item)
      }
      for (const copies of carrying.values()) for (const c of copies) if (me.sidecar(c.item).grows.length) still.add(c.item)
      for (const item of still) out.push({ id: `item3d ${item}`, kind: wornAs(item), skins: me.sidecar(item).grows.map(g => ({ item: { item, row: g.row, number: g.number } })) })
      return out
    },
    skin(thing: Grown): Skinned {
      const T = three!
      const key = `${thing.item}|${thing.row}|${thing.number}`
      const mine = thing.object ? `${key}|${thing.object.id}` : key
      const held = skins.get(mine)
      if (held) return held
      const it = got(thing.item)
      const grow = me.sidecar(thing.item).grows.find(g => g.row === thing.row && g.number === thing.number)
      if (!grow) throw new Error(`item3d: the item ${thing.item} grows no hair on the part ${thing.number} of its thing ${thing.row}`)
      const bound = it.unpacked.skin
      const frames = (): Frame[] => thing.object && bound
        ? bound.bones.map((b, k) => ({ name: b.name, bind: new T.Matrix4().fromArray(bound.inverses, k * 16).invert().elements.slice() }))
        : [{ name: 'item', bind: new T.Matrix4().elements.slice() }]
      const pose: Pose = { bones: undefined as unknown as THREE.Texture, first: thing.object ? -1 : 0, copies: 1, bind: new T.Matrix4(), bounds: new T.Sphere() }
      const skin: Skinned = {
        name: skinName(grow.row, grow.part), key: thing.object ? `${key}|boned` : key, unit: 1, frames,
        skin() {
          // the part's triangles, of every mesh of the glb, its vertices as the glb has them
          const positions: number[] = [], normals: number[] = [], bones: number[] = [], weights: number[] = [], triangles: number[] = []
          for (const m of it.unpacked.meshes) {
            const info = m.inputs.lookInfo, p = m.inputs.position, n = m.inputs.normal
            const of = (v: number) => Math.round(info[v * 3 + 1]) === grow.row && Math.round(info[v * 3 + 2]) === grow.number
            const at = new Map<number, number>()
            for (let i = 0; i < m.index.length; i += 3) {
              const tri = [m.index[i], m.index[i + 1], m.index[i + 2]]
              if (!tri.every(of)) continue
              for (const v of tri) {
                let to = at.get(v)
                if (to === undefined) {
                  to = positions.length / 3
                  at.set(v, to)
                  positions.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2])
                  normals.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2])
                  if (thing.object && m.joints && m.weights) {
                    const w = [0, 1, 2, 3].map(k => m.weights![v * 4 + k]), sum = w[0] + w[1] + w[2] + w[3] || 1
                    for (let k = 0; k < 4; k++) { bones.push(m.joints[v * 4 + k]); weights.push(w[k] / sum) }
                  } else { bones.push(0, 0, 0, 0); weights.push(1, 0, 0, 0) }
                }
                triangles.push(to)
              }
            }
          }
          if (!triangles.length) throw new Error(`item3d: the item ${thing.item}'s part ${grow.part} has no triangle to grow the hair ${grow.hair} on`)
          return { positions: new Float32Array(positions), normals: new Float32Array(normals), bones: new Float32Array(bones), weights: new Float32Array(weights), triangles: new Uint32Array(triangles), frames: frames() }
        },
        pose() {
          const o = thing.object
          if (o) {
            o.updateWorldMatrix(true, false)
            o.skeleton.update()
            if (!o.skeleton.boneTexture) o.skeleton.computeBoneTexture()
            pose.bones = o.skeleton.boneTexture!
            pose.bind.multiplyMatrices(o.matrixWorld, o.bindMatrixInverse)
            pose.bounds.copy(o.userData.bounds)
            return pose
          }
          const stand = standing(thing.item)
          pose.bones = stand.texture
          pose.copies = stand.copies
          // every still copy's sphere, the item's geometry's where the copy stands
          const g = it.shared!.geometry, m = new T.Matrix4(), one = new T.Sphere()
          if (!g.boundingSphere) g.computeBoundingSphere()
          pose.bounds.makeEmpty()
          for (const e of stand.matrices) pose.bounds.union(one.copy(g.boundingSphere!).applyMatrix4(m.fromArray(e)))
          return pose
        },
      }
      skins.set(mine, skin)
      return skin
    },
    bodies(): Record<string, Body> | undefined {
      if (!numbers) throw new Error('item3d is asked for its bodies before its first tick: list it before the plugin that asks')
      if (numbers.bodies === undefined) return NOBODY
      const loader = plugins!.loader
      if (asked !== numbers.bodies) {
        asked = numbers.bodies
        // the sheet written while the game runs is the loader's same object filled again: checked again
        loader.onWritten(asked, () => { sheet = undefined })
        // The loader writes a failure to the console once itself.
        if (!loader.ready(asked)) loader.load(asked).catch(() => {})
      }
      if (!loader.ready(numbers.bodies)) return undefined
      const file = loader.get(numbers.bodies) as unknown
      if (file !== sheet) {
        check(file, Object.keys(numbers.items))
        sheet = file
      }
      return sheet!.bodies
    },
    close() {
      for (const it of loose.values()) it.object.removeFromParent()
      loose.clear()
      for (const [object, m] of moving) { m.mixer.stopAllAction(); m.mixer.uncacheRoot(object) }
      moving.clear()
      burning.clear()
      carrying.clear()
      skins.clear()
      for (const s of stiff.values()) s.texture.dispose()
      stiff.clear()
      for (const g of geometries.splice(0)) g.dispose()
      made.clear()
      clipsOf.clear()
      landed.clear()
      sheet = undefined
      asked = undefined
      started = false
      plugins = undefined
    },
  }
  return me
}
