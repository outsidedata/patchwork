// The browser half of world3d (`world3d.sim.ts` says what world3d is and every part of a place): it draws the scene's
// place, plays its moving things and burns its effects. It builds on render3d, supershader3d, particle3d and the
// loader, which it takes out of `plugins`.
//
// The place. On its first tick it reads the place's clips and effects (each a preloaded `json` entry) and starts the
// glb's (`binary`); once the glb has landed and supershader3d's looks file has, it unpacks the glb and assembles it
// (supershader3d's `supershader3d.glb.ts`), each call drawn by supershader3d's material for it, writes the course table's rows, and adds
// the mesh to render3d's scene, casting and taking shadows. A call supershader3d has no material for is a warning
// (`addons/warnings`), naming it, and its triangles are not drawn. A glb that will not load is a warning, and nothing
// of the place is drawn; light maps that will not read are a warning, and the place is drawn without them. `close` takes it away and disposes its geometry, its skeleton and its mixer's cache.
//
// A place in pieces (its root solver's `w3d_pieces`; `pieces`, `world3d.areas.ts`) is several glbs, `<place>.glb.<n>`, each
// built so, its own mesh of at most three draw calls, all in one group. The pieces share each call's material and one
// skeleton, the first skinned piece's: every piece with a kit has the place's whole skin, so a joint has one number in all
// of them. Everything below is of the whole place, whichever piece a thing is in: a clip plays on its thing's piece, by
// one mixer; the culling (The rooms, The areas) is worked out once for the place and laid on each piece's own index; and
// `culled()` is every piece's added up.
//
// The course table. The wall looks read each row's course feet (its courses' heights off the ground) and its thing's
// walls' thickness from `csCourses`, a float texture of COURSES + 1 columns, a row for each thing and look that
// courses it, the row the vertex's slot `s2` names (its fourth number, % 256). `courses(three)` hands out the one
// table, made on its first call, ROWS rows so every row a vertex can name is there; the place's rows (its glb's extras'
// `courses`) are written into it as the place is built, and a place of more rows than ROWS is a warning, the rows past ROWS
// left without courses. supershader3d binds
// it as its shared texture `courses` through world3d's mod (`world3d.supershader3d.ts`). `close` disposes it.
//
// The clips. Every clip of the place's clips file plays on its one mesh, by one mixer. Each whose `start` is on plays
// from the moment the place is built, looping where its `loop` says, and a clip that does not loop holds its last
// frame. Each tick the mixer goes on by the page's time since the tick before, or by `advance(seconds)`. A game starts
// and stops a clip by its thing's and its own name: `clip('tavern/tavern fan', 'spin', true)`, `false` to stop it.
// Stopped, the thing stands where it was; started again, it goes on from there. A clip asked for before the place is
// built, or by a name the place has not, is a warning, and nothing is played. `only(clip)` plays that clip of every thing that has it, from its
// start, whether it starts on or off, and stops every other, its things standing at rest; a clip no thing has is a warning, and nothing changes.
// `clips()` is every clip the place has, `{ thing, clip, start, loop }`,
// none before it is built. `hold(seconds)` stands every clip playing at that time into it (a clip that does not loop
// past its end holding its last frame) and the mixer goes on no more, a shot of one moment; `hold()` lets it go on
// again from there.
//
// The joints. The clips file's `joints` are the bones a game turns with no clip (`Joint`, `world3d.place.ts`).
// `pose(thing, bone, degrees)` turns one that far from rest about its axis, and every joint it drives (its `couple`)
// `ratio` times as far, each held within its range; a joint with `slide` is moved that many metres along its way
// instead of turned; from the first pose on, every posed joint stands so after the
// clips each tick. A joint the place has not, one driven by another, or a turn past its range is a warning, and it is not
// posed. `joints()` is
// every joint the place has.
//
// The hair. A scene listing hair3d grows the hair the place's kit things grow (its `hairs` part, `world3d.sim.ts`) on
// world3d's one wearer, `world3d`, of the kind `world3d`, through world3d's `skins` mod (`world3d.hair3d.ts`) and
// render3d's `behaviors`: `wearers()` hands it, once the place is built, with a skin for each part that grows hair,
// `{ skinned }`, a three SkinnedMesh named `<row> <part>` (which a hair's `on.meshes` matches), drawn by nothing, of
// that part's triangles of the kit mesh as the glb has them, on the place's own skeleton, so its hair is carried as
// the clips and the joints move the part. A part with no triangle in the kit mesh is a warning, naming it, and grows no hair. A scene not
// whose place grows no hair hands no wearer; `wearers()` is none until the place is built.
//
// The pictures. A scene listing decal3d with `world.decal3d.mods.sources: ['world3d']` (`world3d.decal3d.ts`) presses
// every picture the place's kit things hang (its `pictures` part, a poster on a wall) onto whatever stands behind it:
// `marks()` hands each, once the place is read, as a mark of decal3d's, keyed `world3d <n>`, its look, point, way and
// top as the bake wrote them. They stand where the place stands and never move.
//
// The interactive things. The place's `<place>.interactions` is read on the first tick. Every tick,
// after the mixer goes on, each thing the truth's `world3d` row holds (`things`, `world3d.sim.ts`, Interactions) has
// its present state's clip held, paused, at the row's `t`, and its other states' clips stopped, so the thing stands as
// the server says, never on the page's own clock; its walk shapes on the server stand by the same pose.
//
// The effects. Each spawn of the place's effects file is emitted through particle3d, at its point along its way, for
// ever, on the first tick particle3d holds every effect the spawns name. A spawn with a `node` goes with that joint of
// the place's skin: every tick, once the place is built, its effect's point and way are the spawn's carried by how far
// the joint stands from its rest (its world matrix times its inverse bind matrix), after the clips and the poses, so a
// lamp on a folding arm or a drone carried round a conveyor goes with it. A node the skin has not is a warning, naming it, and its effect stays where it was thrown.
//
// The world. Every setting below is the place's world file (`World`, `world3d.sim.ts`), read on the first tick and held;
// `settings()` hands the held object, which world3d's panel tunes live. A scene with lighting overrides has the
// preset's `place` keys laid over the world file first (`world3d.scenemanager.ts`).
//
// The rooms. The place's rooms are read from its rooms file on the first tick (`world3d.rooms.ts`). `rooms()` is every
// room, none before; `room()` is the room render3d's camera stands in, or undefined outdoors. In its `afterTick` it
// draws, of the place's kit, only the rooms `rooms.hops` steps or fewer from the camera's room over `connected`
// (`within`: 0 the room alone, 1 it and the rooms it is connected to, 2 those and theirs), and the outdoors where one
// of them fewer than `hops` steps out is `outside`, and outdoors all of it, and in either no room whose box stands
// further than `rooms.distance` metres from the camera (`world3d.drawn.ts`); the solids, coverings and timber are always
// drawn; `culled()` is what that drew (`Stats`: the room shown, each run of the kit with its triangles and whether it is
// drawn, and the triangles and vertices drawn against the place's, and `lamps`, the spawned effects whose lamps shine,
// those that do not, and those that cast, and `lightmaps`, the rooms drawn by their light maps), undefined before the
// place is built. `still()` goes up when the place is built and each time what it draws changes (the rooms drawn, the
// areas kept) or a door or any other interactive thing comes to rest, which its `still` mod for shadow3d hands on
// (`world3d.shadow3d.ts`). `stirred()` is where, this frame: a sphere of the world round each thing newly drawn, round
// each moving part of an interactive thing on its way, where it was and where it is, and one of no end when the place is
// built; its `still` mod for lights3d hands it on (`world3d.lights3d.ts`), so each lamp's kept shadow is drawn again
// where it looks on one.
//
// The lamps, culled apart from the rooms by their own numbers. Each spawn belongs to the room its point stands in
// (`roomAt`, as a kit thing does by the middle of its box), or to the outdoors in none, and its lamps shine
// (particle3d's `lit`) by the camera's room, in the same `afterTick`: in a room, a spawn of a room `lamps.hops` steps or
// fewer from it (as above), or of the outdoors where those steps reach it; outdoors, a spawn of the outdoors alone, so no
// room's lamp shines from outside, however many rooms are drawn through their doors and windows; and in either never
// one of a room past `lamps.distance`, nor one of the outdoors whose point is past it. A lamp that does not shine costs
// lights3d nothing. Its particles fly either way. Of each room's spawns with a lamp that casts a shadow, and the
// outdoors', only the brightest `lamps.casters` cast (`casting`: the most of their casting lamps' intensity × distance,
// the first placed on a tie), chosen once as they are placed; the rest shine with no shadow (particle3d's `cast`).
//
// The areas. Every place, by its `<place>.areas` (`world3d.areas.ts`), is culled a third time, apart from its rooms
// and its lamps: in its `afterTick`, the tree of areas searched from its top, an area further than `areas.reach`
// dropped with everything under it. A dropped area's triangles are not drawn (`keep`, `world3d.drawn.ts`), its effects
// are stopped and emitted again when it comes back, and its hair's wearer, `world3d <area>`, is not handed to hair3d.
// `areas()` is every area; `culled().areas` what the last search kept.
//
// `lamps()` is every lamp of the place (`Lamped`): each spawn whose effect has a lamp layer, its effect's name, its
// index in the effects file's `spawns` and its live particle3d effect, whose `drivers` drive that lamp alone; the new
// effect once its area, dropped, comes back. None before the place's effects are emitted.
//
// The light maps. A place whose world file gives `lightmap` has each room lit by the room's own lamps, their shadows
// and its ambient occlusion baked into a light map of its own (`world3d.lightbake.ts`; the catalogue's
// `<place>.lightmap` json and `<place>.lightmapbin` side file, which the place waits on with its glb, and room n's
// picture `<place>.lightmap.<n>.bin` beside the json, each file unpacked in a worker). The place's meshes are split as the bake split them and
// drawn in supershader3d's `surfaced` materials (`world3d.lightmap.ts`). Each lamp of a room whose light map holds its
// light carries that light map's number (particle3d's `lightmap`), so lights3d leaves its light off the surfaces its
// light map draws. In its `afterTick` every room world3d draws (the camera's room and the rooms `rooms.hops` steps out
// from it, or outdoors every room, none past `rooms.distance`), the camera's first, is handed to the light maps, which
// hold `lightmap.kept` rooms' pictures on the GPU at once and let go of the room longest undrawn when another needs its
// place; a room given a place has its picture fetched, and is drawn by it once it lands, its lamps lighting it till
// then. People and everything that moves are lit by the room's lamps all along. A light map the bake listed that is not
// there stops the page, from the next afterTick, naming it. `culled().lightmaps` names the rooms drawn by their light
// maps.
//
// The look. In its `afterTick` it lays a look on the frame (`world3d.look.ts`): while the camera is in a room, the
// room's own look, else the world file's `indoor`; in no room, the world file's `outdoor`. `useGlobalSettings(on?)`, a
// debug switch, off at the start, that world3d's panel ticks (it sets the switch when handed a value and says whether it
// is on): on, the world file's `indoor` is laid in every room, passing over the rooms' own looks. The looks are the held
// world's, read every frame, so the panel's controls over them show on the next frame.
//
// The sky's light let in, part of the rooms: `letIn(plugins)`, while the camera stands in a room with a window or a way
// out to no room (`outside`), is that room's `{ centre, size, turn, shape }`, the world file's `sunbeam.reach`, and the
// colour of the sky's key light times its strength (`colour`), from the sky the mod `world.world3d.mods.sky` names
// (skydome3d's, `skydome3d.world3d.ts`), which the scene lists before world3d; undefined anywhere else, or before the
// sky has drawn. Its `room` mod for shadow3d hands it on (`world3d.shadow3d.ts`): shadow3d's room part fits a box of its
// map to that room, `reach` back toward the sky, and lights the room alone by it, so the outside light lands where the
// windows and outside doors let it in and nowhere outside the room.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import type { Looks } from '#plugins/supershader3d/supershader3d.plugin.ts'
import { AREAS, entry, ROOMS, WORLD, type World } from './world3d.sim.ts'
import { laid } from './world3d.scenemanager.ts'
import { warn } from '#addons/warnings/warnings.addon.ts'
import type { Held, Interactions } from './world3d.interactions.ts'
import { areas as areasOf, pieces as piecesOf, reached, type Area, type Reached } from './world3d.areas.ts'
import { casting, distance, nearest, roomAt, rooms as roomsOf, within, type Room } from './world3d.rooms.ts'
import { drawn, type Stats } from './world3d.drawn.ts'
import { looked } from './world3d.look.ts'
import { ahead, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { assemble, unpack, type CourseRow, type Unpacked } from '#plugins/supershader3d/supershader3d.glb.ts'
import { played, type Clips, type Grow, type Joint, type Played, type Spawn } from './world3d.place.ts'
import type { Wearer } from '#plugins/hair3d/hair3d.sim.ts'
import type { Effect } from '#plugins/particle3d/particle3d.plugin.ts'
import { jointMove } from '#plugins/item3d/item3d.plugin.ts'
import { attributes, lightmaps, read, split, unbaked, unpacker, versioned, type LightmapFile, type Read } from './world3d.lightmap.ts'

export const COURSES = 256
export const ROWS = 256

// The sky the mod `world.world3d.mods.sky` names, this frame: the unit way toward the body its key light shines from,
// that light's colour times its strength, and the light (skydome3d's, `skydome3d.world3d.ts`).
export type Sky = { key: THREE.Vector3; keyColor: THREE.Color; keyLight: THREE.DirectionalLight }
// The sky's light let in through the camera's room (`letIn`).
export type LetIn = { centre: number[]; size: number[]; turn: number; shape: string; reach: number; colour: THREE.Color }

// a lamp of the place: a spawn of its effects file whose effect has a lamp layer, by the effect's name and the spawn's
// index in the file's `spawns`, and its live particle3d effect, the new one once its area brings it back
export type Lamped = { readonly effect: string; readonly spawn: number; fx: Effect }

// a glb of the place as it is drawn: its number in a place in pieces, its mesh, the kit mesh's vertices among the mesh's
// (its first and how many), and its triangles drawn for the camera's room and the areas in reach
type Piece = { n?: number; mesh: THREE.Mesh; kit?: { first: number; count: number }; shown?: ReturnType<typeof drawn> }

export function world3d() {
  let started = false
  // the scene's place has no world file in the catalogue: nothing of it is read or drawn
  let unplaced = false
  let gone = false
  // the place unpacked, waiting for supershader3d's looks file, and its clips
  let waiting: { n?: number; town: Unpacked }[] | undefined
  // whether the place's glbs are on their way or being unpacked, and how many rooms' light maps are
  let placing = false, pictured = 0
  let clips: Clips = { things: [] }
  // the place's interactive things (`world3d.interactions.ts`), each held at its state's clip's time on the `world3d` row
  let interactions: Interactions | undefined
  let spawns: Spawn[] = []
  // each emitted effect a joint carries: the effect, its spawn's point and way at rest, its node and that node's bone's
  // number in the skeleton once the place is built
  let follows: { fx: Effect; at: number[]; dir?: number[]; node: string; bone?: number }[] = []
  // each spawn's effect, its point and the room that point stands in, none outdoors
  let placed: { fx: Effect; at: number[]; room: string | undefined }[] = []
  // the place's glbs, one or its pieces; `mesh` the one whose bones every skinned one hangs on, or the first; and `whole`
  // what stands in the scene, that mesh, or the group of the pieces
  let drawing: Piece[] = []
  let mesh: THREE.Mesh | undefined
  let whole: THREE.Object3D | undefined
  let table: THREE.DataTexture | undefined
  let data: Float32Array | undefined
  let mixer: THREE.AnimationMixer | undefined
  let actions = new Map<string, Played>()
  let last: number | undefined
  // the moment the clips are held at, undefined while they play on
  let held: number | undefined
  // each posed joint's degrees, by its number among the skin's joints, and every bone's rest
  const posed = new Map<number, number>()
  let rests: THREE.Quaternion[] = []
  let restsAt: THREE.Vector3[] = []
  let turn: THREE.Quaternion | undefined
  let axis: THREE.Vector3 | undefined
  // the parts that grow hair, as the hairs file has them, and each a SkinnedMesh of its triangles, made as the place is
  // built
  let grows: Grow[] = []
  // the place's pictures, decal3d's standing marks (The pictures, above)
  let pictures: { key: string; look: string; at: number[]; normal: number[]; up: number[] }[] = []
  let hairSkins: THREE.SkinnedMesh[] = []
  // the place's rooms, read on the first tick
  let rooms: Room[] = []
  // the place's world file, read on the first tick and held: every setting world3d draws, lights and culls by
  let settings: World | undefined
  // the place's areas, read on the first tick, and what the last search found
  let areaList: Area[] = []
  let found: Reached | undefined
  // each spawn's effect, its spawn and its area, in a place with areas: `gone` while its area is out of reach; and the
  // room's lamp entry and joint's entry that hold the same effect, given the new one when it is emitted again
  let areaFx: { s: Spawn; fx: Effect; area: number; gone: boolean; placed?: { fx: Effect }; follow?: { fx: Effect }; lamp?: Lamped }[] = []
  // each spawn whose effect has a lamp: its effect, its index in the effects file's spawns and its live effect
  let lit: Lamped[] = []
  // each part that grows hair, its area
  let hairAreas: number[] = []
  let eyeAt: THREE.Vector3 | undefined
  // the look laid on the frame
  let look: ReturnType<typeof looked> | undefined
  // useGlobalSettings, a debug switch the panel ticks: on, the world's indoor look in every room, never a room's own
  let global = false
  // the sky, whose key light the camera's room's windows let in
  let sky: ((plugins: Plugins) => Sky | undefined) | undefined
  // `stirred()`: where what stands still has changed this frame; and each interactive thing's moving parts, the bones its
  // clips move, each with how far its own triangles reach from it and where it last was, and the state last stood
  let stirred: THREE.Sphere[] = []
  const parts = new Map<string, { bones: { bone: THREE.Bone; reach: number; was: THREE.Vector3 }[]; as: string }>()
  // `still()`: up when the place is built and each time what it draws changes, the last of which is `drawnAs`
  let still = 0
  let drawnAs = ''
  const drew = (as: string) => {
    if (as === drawnAs) return
    drawnAs = as
    still++
  }
  // what the draw has gained this frame, `[x, y, z, r]` spheres, among what has `stirred`
  const came = (plugins: Plugins, spheres: number[][] = []) => {
    const T = plugins.render3d.THREE as typeof THREE
    for (const [x, y, z, r] of spheres) stirred.push(new T.Sphere(new T.Vector3(x, y, z), r))
  }
  let eye: THREE.Vector3 | undefined
  // the place's light maps, in a place whose world gives `lightmap`: its files read, and what draws by them
  let lightmapRead: Read | undefined
  let unpacking: ReturnType<typeof unpacker> | undefined
  let lightmap: ReturnType<typeof lightmaps> | undefined
  // the place's name, and whether each lamp has been given its light map's number
  let lightmapPlace = ''
  let lampsMarked = false

  // each part that grows hair, its triangles out of the kit mesh's of the piece it is in, its vertices numbered afresh, on the place's skeleton
  const grow = (T: typeof THREE, grows: Grow[]) => {
    const sk = (mesh as THREE.SkinnedMesh).skeleton
    if (!sk || !drawing.some(d => d.kit)) {
      warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the place grows hair and its glb has no ${sk ? 'kit mesh' : 'skin to carry it'}, so no hair is grown`, fix: 'bake the place again' })
      return
    }
    const done = new Set<string>()
    for (const grown of grows) {
      const name = `${grown.row} ${grown.part}`
      if (done.has(name)) continue
      done.add(name)
      const from = new Map<number, number>(), tris: number[] = []
      let g: THREE.BufferGeometry | undefined
      for (const { mesh: { geometry }, kit } of drawing) {
        if (!kit) continue
        const info = geometry.getAttribute('lookInfo'), index = geometry.getIndex()!
        const mine = (v: number) => v >= kit.first && v < kit.first + kit.count && info.getY(v) === grown.row && info.getZ(v) === grown.number
        for (let i = 0; i < index.count; i += 3) {
          const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2)
          if (!mine(a) || !mine(b) || !mine(c)) continue
          for (const v of [a, b, c]) {
            if (!from.has(v)) from.set(v, from.size)
            tris.push(from.get(v)!)
          }
        }
        if (tris.length) { g = geometry; break }
      }
      if (!g) {
        warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the hair ${grown.hair} of ${grown.thing} grows on its part ${grown.part}, and the kit mesh has no triangle of it, so it is not grown`, fix: 'bake the place again' })
        continue
      }
      const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight')
      const n = from.size
      const p = new Float32Array(n * 3), q = new Float32Array(n * 3), j = new Uint16Array(n * 4), w = new Float32Array(n * 4)
      for (const [v, k] of from) {
        p.set([pos.getX(v), pos.getY(v), pos.getZ(v)], k * 3)
        q.set([nor.getX(v), nor.getY(v), nor.getZ(v)], k * 3)
        j.set([si.getX(v), si.getY(v), si.getZ(v), si.getW(v)], k * 4)
        w.set([sw.getX(v), sw.getY(v), sw.getZ(v), sw.getW(v)], k * 4)
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.BufferAttribute(p, 3))
      geo.setAttribute('normal', new T.BufferAttribute(q, 3))
      geo.setAttribute('skinIndex', new T.BufferAttribute(j, 4))
      geo.setAttribute('skinWeight', new T.BufferAttribute(w, 4))
      geo.setIndex(tris)
      const part = new T.SkinnedMesh(geo, new T.MeshBasicMaterial())
      const area = g.getAttribute('area')
      hairAreas.push(area ? Math.round(area.getX(from.keys().next().value!)) : 0)
      part.name = name
      part.visible = false
      part.frustumCulled = false
      mesh!.add(part)
      part.bind(sk, new T.Matrix4())
      hairSkins.push(part)
    }
  }

  const jointOf = (thing: string, bone: string): Joint | undefined => {
    const j = clips.joints?.find(x => x.thing === thing && x.bone === bone)
    if (!j) warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the place has no joint ${bone} of ${thing}, so it is not posed`, fix: `pose a joint the place has: ${(clips.joints ?? []).map(x => `${x.bone} of ${x.thing}`).join(', ') || 'none'}` })
    return j
  }
  // every posable joint stood as posed: its own turn, or its driver's times its ratio, within its range
  const stand = () => {
    const bones = (mesh as THREE.SkinnedMesh | undefined)?.skeleton?.bones
    if (!posed.size || !bones || !turn || !axis) return
    for (const j of clips.joints ?? []) {
      const degrees = j.couple ? j.couple.ratio * (posed.get(j.couple.joint) ?? 0) : posed.get(j.joint)
      if (degrees === undefined) continue
      const d = Math.min(Math.max(degrees, j.range[0]), j.range[1])
      if (j.slide) {
        bones[j.joint].position.copy(restsAt[j.joint]).addScaledVector(axis.set(j.slide[0], j.slide[1], j.slide[2]), d)
        continue
      }
      const a = j.axis ?? [1, 0, 0]
      axis.set(a[0], a[1], a[2])
      bones[j.joint].quaternion.copy(rests[j.joint]).multiply(turn.setFromAxisAngle(axis, (d * Math.PI) / 180))
    }
  }

  // every effect a joint carries set where its joint has it now
  let move: THREE.Matrix4 | undefined
  let p: THREE.Vector3 | undefined
  const carry = (T: typeof THREE) => {
    const sk = (mesh as THREE.SkinnedMesh | undefined)?.skeleton
    if (!follows.length || !sk) return
    move ??= new T.Matrix4()
    p ??= new T.Vector3()
    mesh!.updateMatrixWorld(true)
    for (const f of follows) {
      if (f.bone === undefined) {
        const k = sk.bones.findIndex(b => b.name === f.node)
        if (k < 0) warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the effect ${f.fx.name} goes with the joint ${f.node}, which the place's skin has not, so it stays where it was thrown`, fix: 'bake the place again' })
        f.bone = k
      }
      if (f.bone < 0) continue
      jointMove(move, sk, f.bone)
      p.set(f.at[0], f.at[1], f.at[2]).applyMatrix4(move)
      f.fx.at = [p.x, p.y, p.z]
      if (f.dir) {
        p.set(f.dir[0], f.dir[1], f.dir[2]).transformDirection(move)
        f.fx.dir = [p.x, p.y, p.z]
      }
    }
  }

  // every interactive thing stood as the `world3d` row holds it: its state's clip at the row's time into it, never
  // run on by the page's clock, and its other clips stopped
  const hold = (plugins: Plugins) => {
    if (!interactions || !mixer) return
    const row = plugins.wire.rows.find((r: { kind: string }) => r.kind === 'world3d')
    const things = row?.data.things as Record<string, Held> | undefined
    if (!things) return
    const T = plugins.render3d.THREE as typeof THREE
    const went: { bone: THREE.Bone; reach: number; was: THREE.Vector3 }[] = []
    for (const [name, h] of Object.entries(things)) {
      const thing = interactions.things[name]
      const present = thing.states[h.state].clip
      for (const s of Object.values(thing.states)) {
        const p = actions.get(`${name}\n${s.clip}`)
        if (!p) continue
        if (s.clip !== present) { if (p.action.isScheduled()) p.action.stop(); continue }
        if (!p.action.isScheduled()) p.action.play()
        p.action.paused = true
        p.action.time = h.t
      }
      const part = parts.get(name), as = `${h.state} ${h.t}`
      if (part && part.as !== as) {
        part.as = as
        went.push(...part.bones)
        if (h.t >= thing.clips[present].seconds) still++
      }
    }
    mixer.update(0)
    stand()
    if (!went.length) return
    mesh!.updateMatrixWorld(true)
    for (const g of went) {
      stirred.push(new T.Sphere(g.was.clone(), g.reach), new T.Sphere(g.bone.getWorldPosition(g.was).clone(), g.reach))
    }
  }

  // each interactive thing's moving parts (`parts`), as the place stands when it is built
  const partsOf = (T: typeof THREE) => {
    const sk = (mesh as THREE.SkinnedMesh).skeleton
    if (!interactions || !sk) return
    mesh!.updateMatrixWorld(true)
    const rest = sk.boneInverses.map(m => new T.Vector3().setFromMatrixPosition(m.clone().invert()))
    const reach = new Float32Array(sk.bones.length)
    const v = new T.Vector3()
    for (const { mesh: { geometry } } of drawing) {
      const pos = geometry.getAttribute('position'), si = geometry.getAttribute('skinIndex')
      for (let i = 0; i < (si?.count ?? 0); i++) {
        const b = si.getX(i)
        reach[b] = Math.max(reach[b], v.fromBufferAttribute(pos, i).distanceTo(rest[b]))
      }
    }
    const number = new Map(sk.bones.map((b, n) => [b.uuid, n]))
    for (const name of Object.keys(interactions.things)) {
      const moved = new Set([...actions.values()].filter(a => a.thing === name).flatMap(a => a.action.getClip().tracks.map(t => number.get(t.name.split('.')[0]))))
      const bones = [...moved].filter(n => n !== undefined).map(n => ({ bone: sk.bones[n], reach: reach[n], was: sk.bones[n].getWorldPosition(new T.Vector3()) }))
      parts.set(name, { bones, as: '' })
    }
  }

  const find = (thing: string, clip: string) => {
    const p = mixer && actions.get(`${thing}\n${clip}`)
    if (!p) warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the place has no clip ${clip} of ${thing}, so it is not played`, fix: `play a clip the place has: ${[...actions.values()].map(a => `${a.clip} of ${a.thing}`).join(', ') || 'none'}` })
    return p
  }

  const courses = (three: typeof THREE) => {
    if (!table) {
      data = new Float32Array((COURSES + 1) * ROWS)
      table = new three.DataTexture(data, COURSES + 1, ROWS, three.RedFormat, three.FloatType)
      table.minFilter = table.magFilter = three.NearestFilter
      table.needsUpdate = true
    }
    return table
  }

  const write = (three: typeof THREE, rows: CourseRow[]) => {
    if (rows.length > ROWS) warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the place has ${rows.length} course rows, and the course table ${ROWS}, so the rows past ${ROWS} have no courses`, fix: 'bake the place with fewer course rows' })
    const t = courses(three)
    const width = COURSES + 1
    rows.slice(0, ROWS).forEach((r, row) => {
      for (let c = 0; c < COURSES; c++) data![row * width + c] = c < r.feet.length ? r.feet[c] : 1e4 + c
      data![row * width + COURSES] = r.wallDepth
    })
    t.needsUpdate = true
  }

  const animate = (three: typeof THREE, m: THREE.AnimationMixer, made: Played[]) => {
    mixer = m
    for (const p of made) {
      const key = `${p.thing}\n${p.clip}`
      if (actions.has(key)) {
        warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the place has the clip ${p.clip} of ${p.thing} twice, so the second is not played`, fix: 'bake the place again' })
        continue
      }
      actions.set(key, p)
      p.action.setLoop(p.loop ? three.LoopRepeat : three.LoopOnce, Infinity)
      p.action.clampWhenFinished = !p.loop
      if (p.start) p.action.play()
    }
  }

  const build = (plugins: Plugins, towns: { n?: number; town: Unpacked }[]) => {
    const T = plugins.render3d.THREE as typeof THREE
    const looks: Looks = plugins.supershader3d.looks()
    // the course table's rows, the whole place's in every glb of it
    write(T, towns[0].town.info.courses)
    // each call's material, the one for every glb
    const materials = new Map<string, THREE.Material>()
    const materialOf = (call: 'solid' | 'relief' | 'seeThrough') => {
      const material = lightmap ? plugins.supershader3d.surfaced(call, lightmap.surface) : plugins.supershader3d.material(call)
      if (material) return material
      warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the place draws ${call} triangles, and supershader3d has no ${call} material, so they are not drawn`, fix: `give supershader3d the ${call} material through its behaviors` })
      return new T.MeshBasicMaterial({ visible: false })
    }
    drawing = towns.map(({ n, town }) => {
      if (lightmapRead) split(town, lightmapRead, n)
      const made = assemble(T, town, looks, call => {
        if (!materials.has(call)) materials.set(call, materialOf(call))
        return materials.get(call)!
      })
      made.castShadow = made.receiveShadow = true
      if (lightmapRead) for (const [name, a] of Object.entries(attributes(T, town, lightmapRead, n))) made.geometry.setAttribute(name, a)
      const k = town.info.vertex.meshes.indexOf('kit')
      return { n, mesh: made, kit: k < 0 ? undefined : { first: town.meshes.slice(0, k).reduce((c, m) => c + m.count, 0), count: town.meshes[k].count } }
    })
    // one skeleton: the first skinned piece's, every other's own bones let go
    mesh = (drawing.find(d => (d.mesh as THREE.SkinnedMesh).isSkinnedMesh) ?? drawing[0]).mesh
    for (const d of drawing) {
      const skinned = d.mesh as THREE.SkinnedMesh
      if (d.mesh === mesh || !skinned.isSkinnedMesh) continue
      skinned.skeleton.dispose()
      skinned.clear()
      skinned.bind((mesh as THREE.SkinnedMesh).skeleton, new T.Matrix4())
    }
    whole = drawing.length > 1 ? new T.Group().add(...drawing.map(d => d.mesh)) : mesh
    plugins.render3d.scene.add(whole)
    still++
    stirred.push(new T.Sphere(new T.Vector3(), Infinity))
    rests = ((mesh as THREE.SkinnedMesh).skeleton?.bones ?? []).map(b => b.quaternion.clone())
    restsAt = ((mesh as THREE.SkinnedMesh).skeleton?.bones ?? []).map(b => b.position.clone())
    if (grows.length) grow(T, grows)
    // the areas' culling, apart from the rooms': each vertex's area read once into the index's order, then let go so it
    // is never uploaded
    for (const d of drawing) {
      const { geometry } = d.mesh
      const area = geometry.getAttribute('area')
      const byArea = areaList.length && area ? { of: area.array as ArrayLike<number>, count: areaList.length } : undefined
      if ((rooms.length && d.kit) || byArea) d.shown = drawn(geometry, d.kit, rooms, byArea)
      if (area) geometry.deleteAttribute('area')
    }
    turn = new T.Quaternion()
    axis = new T.Vector3()
    if (clips.things.length) {
      const m = new T.AnimationMixer(whole)
      animate(T, m, drawing.flatMap((d, k) => played(T, m, d.mesh, towns[k].town, d.n === undefined ? clips : { ...clips, things: clips.things.filter(t => t.piece === d.n) })))
      partsOf(T)
      if (held !== undefined) m.setTime(held)
    }
    stand()
  }

  // what every piece draws, added up run by run: the runs are the place's, the same in each
  const drewAll = (): Stats | undefined => {
    const all = drawing.flatMap(d => (d.shown ? [d.shown.stats()] : []))
    if (all.length < 2) return all[0]
    const sum = (of: (s: Stats) => number) => all.reduce((n, s) => n + of(s), 0)
    return {
      room: all[0].room,
      runs: all[0].runs.map((r, k) => ({ ...r, tris: sum(s => s.runs[k].tris) })),
      tris: sum(s => s.tris), verts: sum(s => s.verts),
      total: { tris: sum(s => s.total.tris), verts: sum(s => s.total.verts) },
    }
  }

  const me = {
    courses,
    clip(thing: string, clip: string, on: boolean) {
      const found = find(thing, clip)
      if (!found) return
      const { action } = found
      if (!on) { action.paused = true; return }
      if (action.paused) action.paused = false
      if (!action.isRunning()) action.reset().play()
    },
    advance(seconds: number) {
      if (held === undefined) mixer?.update(seconds)
      stand()
    },
    clips: () => [...actions.values()].map(({ thing, clip, start, loop }) => ({ thing, clip, start, loop })),
    only(clip: string) {
      const of = [...actions.values()].filter(p => p.clip === clip)
      if (!of.length) {
        warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `no thing of the place has a clip ${clip}, so nothing is played`, fix: `play one of ${[...new Set([...actions.values()].map(p => p.clip))].join(', ') || 'none'}` })
        return
      }
      for (const p of actions.values()) if (p.clip !== clip) p.action.stop()
      for (const p of of) { p.action.paused = false; p.action.reset().play() }
      if (held !== undefined) mixer!.setTime(held)
      stand()
    },
    hold(seconds?: number) {
      if (seconds !== undefined && !(seconds >= 0)) {
        warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `hold is handed ${seconds}, so the clips are not held`, fix: 'hand hold a number of seconds, 0 or more, or nothing to let go' })
        return
      }
      held = seconds
      if (seconds !== undefined) mixer?.setTime(seconds)
      stand()
    },
    joints: (): readonly Joint[] => clips.joints ?? [],
    rooms: (): readonly Room[] => rooms,
    // the held world file, whose objects the panel tunes; undefined before the first tick
    settings: (): World | undefined => settings,
    // useGlobalSettings: sets the switch when handed a value, and says whether it is on
    useGlobalSettings(on?: boolean) {
      if (on !== undefined) global = on
      return global
    },
    culled: (): (Stats & { lamps: { on: number; off: number; casters: number }; lightmaps: string[]; areas: { tested: number; kept: string[]; dropped: string[] } }) | undefined => {
      const stats = drewAll()
      if (!stats) return undefined
      const on = placed.filter(p => p.fx.lit).length
      const areas = found
        ? { tested: found.tested, kept: areaList.filter((_, n) => found!.kept[n]).map(a => a.name), dropped: found.dropped.map(n => areaList[n].name) }
        : { tested: 0, kept: areaList.map(a => a.name), dropped: [] }
      return { ...stats, lamps: { on, off: placed.length - on, casters: placed.filter(p => p.fx.cast).length }, lightmaps: lightmap && lightmapRead ? lightmap.shown().map(n => lightmapRead!.file.rooms[n].name) : [], areas }
    },
    areas: (): readonly Area[] => areaList,
    lamps: (): readonly Lamped[] => lit,
    still: () => still,
    stirred: () => stirred,
    letIn(plugins: Plugins): LetIn | undefined {
      const room = me.room(plugins)
      if (!room?.outside || !settings || !sky || !(settings.sunbeam?.reach > 0)) return undefined
      ahead(plugins.wire.scene, 'world3d', 'sky')
      const s = sky(plugins)
      return s && { centre: room.centre, size: room.size, turn: room.turn, shape: room.shape, reach: settings.sunbeam.reach, colour: s.keyColor }
    },
    room(plugins: Plugins): Room | undefined {
      const camera = plugins.render3d.camera as THREE.Camera | undefined
      if (!camera || !rooms.length) return undefined
      eye ??= new (plugins.render3d.THREE as typeof THREE).Vector3()
      camera.getWorldPosition(eye)
      return roomAt(rooms, [eye.x, eye.y, eye.z])
    },
    // with areas, one wearer for each area in reach whose parts grow hair, `world3d <area>`, so an area's hair goes with it
    // the place's pictures, decal3d's standing marks (The pictures, above)
    marks: () => pictures,
    wearers: (): Wearer[] => {
      if (!hairSkins.length) return []
      if (!areaList.length) return [{ id: 'world3d', kind: 'world3d', skins: hairSkins.map(skinned => ({ skinned })) }]
      return [...new Set(hairAreas)].filter(a => !found || found.kept[a])
        .map(a => ({ id: `world3d ${a}`, kind: 'world3d', skins: hairSkins.filter((_, k) => hairAreas[k] === a).map(skinned => ({ skinned })) }))
    },
    pose(thing: string, bone: string, degrees: number) {
      const j = jointOf(thing, bone)
      if (!j) return
      if (j.couple || !(degrees >= j.range[0] && degrees <= j.range[1])) {
        warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: j.couple ? `the joint ${bone} of ${thing} is driven by its linkage, so it is not posed alone` : `the joint ${bone} of ${thing} is posed ${degrees}${j.slide ? ' metres' : ' degrees'}, past its ${j.range[0]} to ${j.range[1]}, so it is not posed`, fix: j.couple ? `pose the joint that drives it` : `pose it within ${j.range[0]} to ${j.range[1]}` })
        return
      }
      posed.set(j.joint, degrees)
      stand()
    },
    loading: (): string | undefined => (placing ? 'its place' : pictured ? `${pictured} light maps` : undefined),
    tick(plugins: Plugins) {
      if (unplaced) return
      stirred = []
      if (!started) {
        started = true
        const world = plugins.wire.scene.world ?? {}
        // a place the catalogue has no world file of draws nothing: world3d's scene mod put the warning on the stack
        // (`world3d.scenemanager.ts`)
        if (!world.loader?.assets?.[entry(world, WORLD)]) { unplaced = true; return }
        clips = json(plugins.wire, entry(world, 'clips')) as Clips
        grows = (json(plugins.wire, entry(world, 'hairs')) as { grows: Grow[] }).grows
        spawns = (json(plugins.wire, entry(world, 'effects')) as { spawns: Spawn[] }).spawns
        pictures = (json(plugins.wire, entry(world, 'pictures')) as { pictures: { look: string; at: number[]; dir: number[]; up: number[] }[] }).pictures
          .map((p, n) => ({ key: `world3d ${n}`, look: p.look, at: p.at, normal: p.dir, up: p.up }))
        interactions = json(plugins.wire, entry(world, 'interactions')) as Interactions
        settings = laid(json(plugins.wire, entry(world, WORLD)), world.world3d.lit?.place) as World
        look = looked(plugins.render3d.THREE as typeof THREE, plugins.render3d.scene, (key, effect) => plugins.render3d.pass(key, effect))
        rooms = roomsOf(json(plugins.wire, entry(world, ROOMS)))
        sky = mod<(plugins: Plugins) => Sky | undefined>(world, 'world3d', 'sky')
        if (!(settings.sunbeam?.reach > 0)) warn({ from: 'world3d', at: `world3d's place ${world.world3d.place}`, what: `the world file's sunbeam.reach is ${settings.sunbeam?.reach}, so no room lets the sky in`, fix: 'give the place\'s world file a sunbeam.reach above 0 and bake it again' })
        const areasFile = json(plugins.wire, entry(world, AREAS)) as { areas: Area[] }
        areaList = areasOf(areasFile)
        // the place's glbs: each of its pieces, or its one
        const pieces = piecesOf(areasFile)
        const glbs: { n?: number; at: string }[] = pieces.length ? pieces.map(n => ({ n, at: entry(world, `glb.${n}`) })) : [{ at: entry(world, 'glb') }]
        lightmapPlace = world.world3d.place
        // with light maps, the place waits on their split too
        const bin: Promise<{ bytes: Uint8Array } | undefined> = settings.lightmap ? plugins.loader.load(`${world.world3d.place}.lightmapbin`) : Promise.resolve(undefined)
        placing = true
        Promise.all([Promise.all(glbs.map(g => plugins.loader.load(g.at) as Promise<{ bytes: Uint8Array }>)), bin]).then(async ([loaded, got]) => {
          const towns: { n?: number; town: Unpacked }[] = []
          for (const [k, { bytes }] of loaded.entries()) towns.push({ n: glbs[k].n, town: await unpack(bytes) })
          if (gone) return
          // light maps that will not read are a warning, and the place is drawn without them
          if (got) try {
            const file = json(plugins.wire, `${world.world3d.place}.lightmap`) as LightmapFile
            // the version first, so an old bake says so, not that its side file will not unpack
            versioned(file)
            unpacking = unpacker()
            const side = new Uint8Array(await unpacking.unpack(got.bytes))
            if (gone) return
            lightmapRead = read(file, side)
            lightmap = lightmaps(plugins.render3d.THREE as typeof THREE, settings!.lightmap!.kept, file.width, file.height)
          }
          catch (e) {
            lightmapRead = undefined
            lightmap = undefined
            warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the place's light maps would not read (${(e as Error).message}), so it is drawn without them`, fix: 'bake the place again' })
          }
          waiting = towns
        }).catch((e: Error) => {
          unplaced = true
          warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the place's glb would not load (${e.message}), so nothing of it is drawn`, fix: 'bake the place again' })
        }).finally(() => { placing = false })
      }
      if (spawns.length && spawns.every(s => plugins.particle3d.has(s.effect))) {
        for (const [n, s] of spawns.entries()) {
          const fx: Effect = plugins.particle3d.emit(s.effect, s.at, { dir: s.dir, life: Infinity })
          if (plugins.particle3d.lamps(s.effect).length) lit.push({ effect: s.effect, spawn: n, fx })
          if (s.node) follows.push({ fx, at: [...s.at], dir: s.dir && [...s.dir], node: s.node })
          // dark until the afterTick says which shine, so no lamp of a room out of sight is given shadow tiles
          if (rooms.length) {
            fx.lit = false
            placed.push({ fx, at: [...s.at], room: roomAt(rooms, s.at)?.name })
          }
          if (areaList.length) areaFx.push({ s, fx, area: s.area ?? 0, gone: false, placed: rooms.length ? placed.at(-1) : undefined, follow: s.node ? follows.at(-1) : undefined, lamp: lit.at(-1)?.fx === fx ? lit.at(-1) : undefined })
        }
        spawns = []
        // of each room's lamps, and the outdoors', the brightest `lamps.casters` cast; the rest shine with no shadow
        if (rooms.length) {
          const power = (q: (typeof placed)[number]) => {
            const lamps = plugins.particle3d.lamps(q.fx.name).filter((l: { shadow?: boolean }) => l.shadow)
            return lamps.length ? Math.max(...lamps.map((l: { intensity: unknown; distance: unknown }) => Number(l.intensity) * Number(l.distance))) : undefined
          }
          const cast = casting(placed, settings!.lamps.casters, power)
          for (const q of placed) q.fx.cast = cast.has(q)
        }
      }
      if (waiting && plugins.supershader3d.looks()) {
        const towns = waiting
        waiting = undefined
        build(plugins, towns)
      }
      const now = performance.now()
      if (last !== undefined) me.advance((now - last) / 1000)
      last = now
      hold(plugins)
      carry(plugins.render3d.THREE as typeof THREE)
    },
    // the look: in a room its own, else the world's indoor one; in no room the world's outdoor one; with
    // useGlobalSettings on, the world's indoor one in every room.
    // Of the place's kit the rooms `rooms.hops` steps out from the camera's room drawn, of its lamps those `lamps.hops`
    // steps out lit, and of both only the areas in `areas.reach`.
    afterTick(plugins: Plugins) {
      if (unplaced) return
      if (!look) return
      const world = settings!
      const room = me.room(plugins)
      look.lay(plugins.render3d.renderer as THREE.WebGLRenderer | undefined, room ? (!global && room.look) || world.indoor : world.outdoor)
      // the areas: the tree searched from the place's top, a branch out of reach dropped whole; what it drops is taken
      // out of the index, and its effects stopped, emitted again when it comes back in reach
      if (areaList.length) {
        const camera = plugins.render3d.camera as THREE.Camera | undefined
        if (camera) {
          eyeAt ??= new (plugins.render3d.THREE as typeof THREE).Vector3()
          camera.getWorldPosition(eyeAt)
          found = reached(areaList, [eyeAt.x, eyeAt.y, eyeAt.z], world.areas.reach)
          const { kept } = found
          came(plugins, drawing.flatMap(d => d.shown?.keep(kept) ?? []))
          for (const a of areaFx) {
            const kept = !!found.kept[a.area]
            if (!kept && !a.gone) {
              a.fx.lit = false
              a.fx.life = a.fx.age
              a.gone = true
            } else if (kept && a.gone) {
              const fx: Effect = plugins.particle3d.emit(a.s.effect, a.s.at, { dir: a.s.dir, life: Infinity })
              fx.cast = a.fx.cast
              fx.lightmap = a.fx.lightmap
              if (a.placed) fx.lit = false
              a.fx = fx
              if (a.placed) a.placed.fx = fx
              if (a.follow) a.follow.fx = fx
              if (a.lamp) a.lamp.fx = fx
              a.gone = false
            }
          }
        }
      }
      const kept = found ? found.kept.map(k => (k ? 1 : 0)).join('') : ''
      if (!rooms.length) {
        for (const d of drawing) d.shown?.show(undefined, 0, [])
        drew(kept)
        return
      }
      const p = [eye!.x, eye!.y, eye!.z]
      const farOf = (reach: number) => rooms.filter(r => distance(r, p) > reach).map(r => r.name)
      const farRooms = farOf(world.rooms.distance)
      came(plugins, drawing.flatMap(d => d.shown?.show(room?.name, world.rooms.hops, farRooms) ?? []))
      drew(`${kept}|${room?.name}|${world.rooms.hops}|${farRooms.join(',')}`)
      if (lightmap && lightmapRead) {
        const file = lightmapRead.file
        // each lamp of a room whose light map holds its light carries its number, once both the lamps and the light
        // maps are in; one the bake leaves out (`unbaked`) is lit live
        if (!lampsMarked && placed.length) {
          lampsMarked = true
          for (const q of placed) {
            const n = q.room === undefined ? -1 : file.rooms.findIndex(r => r.name === q.room)
            const baked = n >= 0 && file.rooms[n].picture && file.rooms[n].lamps > 0 && !plugins.particle3d.lamps(q.fx.name).some(unbaked)
            q.fx.lightmap = baked ? n : -1
          }
        }
        // the rooms drawn, the camera's first, or outdoors the nearest first, handed to the light maps; each given a place fetched, unpacked and laid
        const drawnRooms = (room ? within(rooms, room.name, world.rooms.hops).rooms : nearest(rooms, p).map(r => r.name)).filter(n => !farRooms.includes(n))
        const wanted = drawnRooms.map(n => file.rooms.findIndex(r => r.name === n)).filter(n => n >= 0 && file.rooms[n].picture)
        for (const n of lightmap.want(wanted)) {
          const entry = file.rooms[n]
          pictured++
          plugins.loader.beside(`${lightmapPlace}.lightmap`, entry.picture!).then((bytes: ArrayBuffer | undefined) => {
            if (!bytes) throw new Error(`its picture ${entry.picture} is not there`)
            return unpacking!.unpack(bytes)
          }).then((picture: ArrayBuffer) => {
            if (gone || !lightmap) return
            lightmap.show(n, picture, entry.width, entry.height)
          }).catch((e: Error) => warn({ from: 'world3d', at: `world3d's place ${lightmapPlace}`, what: `the light map of the room ${entry.name} would not load (${e.message}), so the room is drawn without it`, fix: 'bake the place again' })).finally(() => { pictured-- })
        }
      }
      // the lamps, by their own steps and distance
      const far = farOf(world.lamps.distance)
      const near = room && within(rooms, room.name, world.lamps.hops)
      for (const q of placed) {
        q.fx.lit = q.room === undefined
          ? (!near || near.outdoors) && Math.hypot(q.at[0] - p[0], q.at[1] - p[1], q.at[2] - p[2]) <= world.lamps.distance
          : !!near && !far.includes(q.room) && near.rooms.includes(q.room)
      }
      // the lamps of an area out of reach shine no more, whatever the rooms say
      for (const a of areaFx) if (a.gone) a.fx.lit = false
    },
    close(plugins: Plugins) {
      gone = true
      waiting = undefined
      mixer?.stopAllAction()
      if (mesh && whole) {
        plugins.render3d.scene.remove(whole)
        for (const d of drawing) d.mesh.geometry.dispose()
        mixer?.uncacheRoot(whole)
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) (mesh as THREE.SkinnedMesh).skeleton.dispose()
      }
      mesh = undefined
      whole = undefined
      drawing = []
      mixer = undefined
      actions = new Map()
      held = undefined
      posed.clear()
      rests = []
      restsAt = []
      for (const part of hairSkins) part.geometry.dispose()
      hairSkins = []
      grows = []
      areaList = []
      found = undefined
      areaFx = []
      hairAreas = []
      follows = []
      placed = []
      lit = []
      rooms = []
      settings = undefined
      look?.close()
      look = undefined
      sky = undefined
      table?.dispose()
      table = undefined
      data = undefined
      lightmap?.dispose()
      lightmap = undefined
      lightmapRead = undefined
      unpacking?.dispose()
      unpacking = undefined
      lampsMarked = false
    },
  }
  return me
}
