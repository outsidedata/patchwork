// decal3d: marks pressed into what the page draws, a bullet's hole, a scorch, a splash of paint, each cut
// out of the very triangles of the thing it lands on, so it lies on a corner, a curve, a bump of the
// land or a moving body as that thing does, and goes where it goes. It has no row, no prefab and no
// server half: a mark is what this page alone draws, and no rule reads one. One of these per client.
//
// `stamp(look, at, normal, { spin?, scale? })` presses a mark of the look named into whatever the page
// draws at `at` [x, y, z], metres, whose face there turns toward `normal` (it need not be unit), and
// hands back its id, or undefined when nothing that takes marks is there, or before the looks file and
// the look's pictures have landed. `spin` turns it that many radians about the press, in place of the
// look's random turn; `scale` multiplies its size, in place of the look's random one. What is at `at`
// is found by a ray along −`normal`, from the look's `deep` metres out to as far in, through every
// visible thing of render3d's scene, each asked by itself: the nearest thing it meets whose word has a
// behavior. `marks()` is how many are
// drawn; `clear()` takes every one away. `up` [x, y, z], in place of `spin`, turns it so its top lies along `up`
// as far as `up` lies across the press: a picture hung square in its frame.
//
// Standing marks. The plugins `world.decal3d.mods.sources` names, each exporting `sources(plugins)` → `{ key, look,
// at, normal, up? }[]`, are asked once a frame, after the tick, for the marks that stand then (item3d's: the
// pictures its items hang, `item3d.decal3d.ts`). Each key handed back is pressed once, at its size (scale 1) and turned
// by its `up`, or not turned at all, and asked again every frame until it is; one no longer handed back is taken away.
// A standing mark counts toward `most` like any other.
//
// Words. decal3d never knows what it marks. A drawn thing's word is its own `userData.decal`, a string
// (terrain3d's rings carry `land`), or, where it carries none, the first word the plugins
// `world.decal3d.mods.words` names give it, in the list's order, each exporting `words(object)` → a
// word, or undefined for a thing it does not know (render3d's: `Mesh`, `SkinnedMesh`, `InstancedMesh`,
// from three's own `isMesh`, `isSkinnedMesh`, `isInstancedMesh`). decal3d keeps a table from word to
// behavior, delivered by the plugins `world.decal3d.mods.behaviors` names, each exporting `behaviors()`,
// `{ <word>: Behavior }`, laid over the last in the list's order; a later one's word takes the place of
// an earlier one's. It has no word of its own. A thing with no word takes no mark, and the ray passes
// through it (a sky's points, a line, a mark itself, whose `userData.decal` is false); a thing the ray
// meets whose word nothing delivered is a mistake in the scene, and throws naming the thing, the word
// and `world.decal3d.mods.behaviors`. A
// Behavior is `{ cut(hit, box, look, plugins) → Piece | undefined }`: `hit` the thing the ray met,
// `{ object, instance?, point }`, `box` the mark's box (`decal3d.cut.ts`), `look` its numbers; the Piece
// is the mark's triangles, `cut` (made with `cut` of `decal3d.cut.ts`), `hang`, the object it is added
// under, its corners in that object's frame, and for a skin `skin`, `{ skeleton, bindMatrix }`, which it
// is bound to as a SkinnedMesh; `follow(mesh)`, when given, is run each frame in this plugin's
// afterTick, and a false from it takes the mark away. A mark whose `hang` has left render3d's scene is
// taken away too. render3d delivers `Mesh`, `SkinnedMesh` and `InstancedMesh` and names them
// (`render3d.decal3d.ts`); terrain3d delivers `land`, which its rings carry (`terrain3d.decal3d.ts`). A
// scene that marks what three draws says `world.decal3d.mods: { words: ['render3d'], behaviors:
// ['render3d', 'terrain3d'] }`, and lists each plugin it names.
//
// `world.decal3d`:
//   looks   the name of a `json` entry of the scene's loader catalogue: `{ <look>: Look }`
//   most    the most marks drawn at once; the oldest goes when one more is pressed
// A Look:
//   map       a `texture` entry of the catalogue: the picture, its alpha the mark's shape
//   normal    a `texture` entry with `space: 'linear'`, a normal map laid with it; left out, none
//   size      [across, up] metres
//   scale     [least, most]: each mark's size times a number between, chosen per mark; left out, 1
//   deep      metres the box reaches each way along the press: what is cut, and how far the ray looks
//   angle     degrees: the steepest a face may turn from the press and still be marked
//   spin      degrees: each mark turned at random up to that far either way about the press
//   colour    the picture's tint, `#rrggbb`
//   roughness, metalness   the mark's surface (0.9 and 0 when left out)
//   opacity   0 to 1 (1 when left out)
//   life      seconds a mark is drawn, 0 for as long as `most` leaves it
//   fade      seconds at the end of its life over which it fades out
//   lift      metres each corner stands off the surface along its normal, so it is drawn over it
// A field of `world.decal3d` or of a look decal3d does not know throws, naming it, as does a look
// missing a field it needs. The looks file written again (the loader's `onWritten`) is read again, and
// marks pressed after are of the looks as they now are.
//
// The clock. A mark's age is counted by the steps' clock, the moment drawn, `(n − 1 + between) × dt`,
// so a fade is smooth at any display's rate. Which way a mark is turned and how big it is are chosen
// by the page, from the mark's own count, the same each time the page plays.
//
// Each mark is a mesh of its look's material, dressed by render3d, so the sky's light, the wet, the
// snow and the lamps reach it; it takes shadows, casts none, writes no depth, and its fading is its
// corners' alpha, so every mark of a look is one material. It is drawn as its thing is drawn, between
// the steps, for it hangs from it.
//
// The order. Listed before render3d, which draws in its afterTick, and after every plugin that draws
// what is marked and moves it in its own afterTick (instances3d, solids, anim), so `follow` reads where
// they put it this frame; a plugin that presses marks in its afterTick (guns3d, volley3d) is listed
// before it. A scene that lists it after render3d, or without render3d or loader, throws.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { listed, modsOf, provided } from '#addons/scenemanager/scenemanager.addon.ts'
import { boxOf, type Box, type Cut } from './decal3d.cut.ts'

export type Look = {
  map: string; normal?: string; size: number[]; scale?: number[]; deep: number; angle: number; spin: number
  colour: string; roughness?: number; metalness?: number; opacity?: number; life: number; fade: number; lift: number
}
export type Hit = { object: THREE.Object3D; instance?: number; point: number[] }
export type Piece = {
  cut: Cut
  hang: THREE.Object3D
  skin?: { skeleton: THREE.Skeleton; bindMatrix: THREE.Matrix4 }
  follow?(mesh: THREE.Object3D): boolean
}
export type Behavior = { cut(hit: Hit, box: Box, look: Look, plugins: Plugins): Piece | undefined }
export type Behaviors = Record<string, Behavior>
// A `sources` mod: the marks that stand this frame, each pressed once while its key is handed back and taken away the
// frame it is not.
export type Mark0 = { key: string; look: string; at: number[]; normal: number[]; up?: number[] }
export type Sources = (plugins: Plugins) => readonly Mark0[]
// A `words` mod: the word of a drawn thing the plugin knows, or undefined for one it does not.
export type Words = (object: THREE.Object3D) => string | undefined

const WORLD = ['looks', 'most', 'mods']
const LOOK = ['map', 'normal', 'size', 'scale', 'deep', 'angle', 'spin', 'colour', 'roughness', 'metalness', 'opacity', 'life', 'fade', 'lift']
const NEEDS = ['map', 'size', 'deep', 'angle', 'spin', 'colour', 'life', 'fade', 'lift']

const dot3 = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// A number from 0 to 1, the same for the same seed (mulberry32).
export function roll(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// The looks file checked: every look's fields known, the ones it needs there.
export function checkLooks(looks: Record<string, Look>) {
  for (const [name, l] of Object.entries(looks)) {
    for (const k of Object.keys(l)) if (!LOOK.includes(k)) throw new Error(`decal3d's look ${name} has ${k}, which decal3d does not know`)
    for (const k of NEEDS) if ((l as any)[k] === undefined) throw new Error(`decal3d's look ${name} gives no ${k}`)
    if (!Array.isArray(l.size) || l.size.length !== 2 || !l.size.every(v => v > 0)) throw new Error(`decal3d's look ${name} has size ${JSON.stringify(l.size)}, and a size is [across, up], metres above 0`)
    if (l.scale && (l.scale.length !== 2 || !(l.scale[0] > 0) || l.scale[1] < l.scale[0])) throw new Error(`decal3d's look ${name} has scale ${JSON.stringify(l.scale)}, and a scale is [least, most], above 0`)
    if (!(l.deep > 0)) throw new Error(`decal3d's look ${name} has deep ${l.deep}, and the box reaches more than 0 metres`)
    if (!(l.angle > 0 && l.angle <= 90)) throw new Error(`decal3d's look ${name} has angle ${l.angle}, and it is degrees above 0 and up to 90`)
    if (l.life < 0 || l.fade < 0 || (l.life > 0 && l.fade > l.life)) throw new Error(`decal3d's look ${name} has life ${l.life} and fade ${l.fade}: neither below 0, and the fade within the life`)
  }
}

type Mark = { id: number; look: string; mesh: THREE.Mesh; piece: Piece; born: number; alpha: number }

export function decal3d() {
  let table: Behaviors | undefined
  let words: Words[] = []
  let sources: Sources[] = []
  // each standing mark a `sources` mod hands back, by its key: the mark's id once pressed
  const standing = new Map<string, number>()
  let looks: Record<string, Look> | undefined
  let watching = false
  const materials = new Map<string, THREE.MeshStandardMaterial>()
  let marks: Mark[] = []
  let count = 0
  let plugins: Plugins | undefined
  let checked = false

  const numbersOf = (p: Plugins) => {
    const n = p.wire.scene.world?.decal3d
    if (!n) throw new Error('decal3d presses marks, and the scene gives no world.decal3d')
    for (const k of Object.keys(n)) if (!WORLD.includes(k)) throw new Error(`world.decal3d has ${k}, which decal3d does not know`)
    if (typeof n.looks !== 'string') throw new Error('world.decal3d gives no looks: the name of the json entry of its looks')
    if (!(Number.isInteger(n.most) && n.most > 0)) throw new Error(`world.decal3d has most ${n.most}, and it is a whole number above 0`)
    return n as { looks: string; most: number }
  }

  // The moment drawn, in seconds.
  const now = (p: Plugins) => (p.wire.n - 1 + (p.wire.between ?? 1)) * p.wire.scene.prefabs.engine.dt

  function begin(p: Plugins) {
    if (checked) return
    const scene = p.wire.scene
    const order = listed(scene)
    if (!p.render3d) throw new Error('decal3d draws through render3d, which this scene does not name')
    if (!p.loader) throw new Error('decal3d reads its looks through loader, which this scene does not name')
    if (order.indexOf('render3d') < order.indexOf('decal3d')) throw new Error('decal3d is listed after render3d, which would draw its marks a frame late')
    provided(scene, 'decal3d', 'behaviors')
    provided(scene, 'decal3d', 'words')
    provided(scene, 'decal3d', 'sources')
    table = {}
    for (const m of modsOf<() => Behaviors>(scene.world!, 'decal3d', 'behaviors')) Object.assign(table, m())
    words = modsOf<Words>(scene.world!, 'decal3d', 'words')
    sources = modsOf<Sources>(scene.world!, 'decal3d', 'sources')
    checked = true
  }

  // A drawn thing's word: its own `userData.decal`, none where that is false, else the first a `words`
  // mod names it by.
  function wordOf(o: THREE.Object3D): string | undefined {
    const own = o.userData.decal
    if (own === false) return undefined
    if (typeof own === 'string') return own
    for (const w of words) {
      const word = w(o)
      if (word !== undefined) return word
    }
    return undefined
  }

  function watch(p: Plugins) {
    if (watching) return
    watching = true
    const { looks: name } = numbersOf(p)
    p.loader.on(name, (it: Record<string, Look>) => { checkLooks(it); looks = it })
    p.loader.onWritten(name, () => {
      const it = p.loader.get(name) as Record<string, Look>
      checkLooks(it)
      looks = it
      for (const m of materials.values()) m.dispose()
      materials.clear()
    })
  }

  // A look's material, once its pictures have landed.
  function materialOf(p: Plugins, name: string, l: Look): THREE.MeshStandardMaterial | undefined {
    const had = materials.get(name)
    if (had) return had
    const pictures = [l.map, ...(l.normal ? [l.normal] : [])]
    for (const pic of pictures) if (!p.loader.ready(pic)) { p.loader.load(pic); return undefined }
    const T = p.render3d.THREE as typeof THREE
    const m = new T.MeshStandardMaterial({
      map: p.loader.get(l.map), normalMap: l.normal ? p.loader.get(l.normal) : null,
      color: l.colour, roughness: l.roughness ?? 0.9, metalness: l.metalness ?? 0,
      transparent: true, opacity: l.opacity ?? 1, depthWrite: false, vertexColors: true,
    })
    m.name = `decal3d ${name}`
    p.render3d.dress(m)
    materials.set(name, m)
    return m
  }

  // Whether an object stands in the scene.
  const inScene = (o: THREE.Object3D, scene: THREE.Object3D) => {
    for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x === scene) return true
    return false
  }

  function drop(m: Mark) {
    m.mesh.removeFromParent()
    m.mesh.geometry.dispose()
  }

  const me = {
    tick(p: Plugins) {
      plugins = p
      begin(p)
      watch(p)
    },
    afterTick(p: Plugins) {
      if (!checked) return
      // the marks the sources hand back: each new one pressed (asked again each frame until it is), each gone taken away
      if (sources.length && looks) {
        const asked = new Set<string>()
        for (const src of sources) for (const m of src(p)) {
          asked.add(m.key)
          const id = standing.get(m.key)
          if (id !== undefined && marks.some(x => x.id === id)) continue
          const made = me.stamp(m.look, m.at, m.normal, { up: m.up, spin: m.up ? undefined : 0, scale: 1 })
          if (made !== undefined) standing.set(m.key, made)
          else standing.delete(m.key)
        }
        for (const [key, id] of standing) {
          if (asked.has(key)) continue
          standing.delete(key)
          const i = marks.findIndex(x => x.id === id)
          if (i >= 0) { drop(marks[i]); marks.splice(i, 1) }
        }
      }
      const t = now(p)
      const scene = p.render3d.scene as THREE.Scene
      const kept: Mark[] = []
      for (const m of marks) {
        const l = looks?.[m.look]
        const age = t - m.born
        const gone = !inScene(m.piece.hang, scene) || (m.piece.follow && !m.piece.follow(m.mesh)) || (l && l.life > 0 && age >= l.life)
        if (gone) { drop(m); continue }
        const alpha = l && l.life > 0 && l.fade > 0 ? Math.min(1, Math.max(0, (l.life - age) / l.fade)) : 1
        if (alpha !== m.alpha) {
          const c = m.mesh.geometry.getAttribute('color') as THREE.BufferAttribute
          for (let i = 0; i < c.count; i++) c.setW(i, alpha)
          c.needsUpdate = true
          m.alpha = alpha
        }
        kept.push(m)
      }
      marks = kept
    },
    // Whether the looks file has landed.
    ready(): boolean { return !!looks },
    stamp(look: string, at: number[], normal: number[], opts: { spin?: number; scale?: number; up?: number[] } = {}): number | undefined {
      const p = plugins
      if (!p || !table || !looks) return undefined
      const l = looks[look]
      if (!l) throw new Error(`decal3d is asked a mark of the look ${look}, which its looks file has not: ${Object.keys(looks).join(', ')}`)
      const material = materialOf(p, look, l)
      if (!material) return undefined
      const T = p.render3d.THREE as typeof THREE
      const id = ++count
      const nl = Math.hypot(normal[0], normal[1], normal[2])
      if (!(nl > 0)) throw new Error(`decal3d is asked a mark of the look ${look} along no normal`)
      const n = normal.map(x => x / nl)
      const scale = opts.scale ?? (l.scale ? l.scale[0] + (l.scale[1] - l.scale[0]) * roll(id * 2) : 1)
      // `up`: turned so the mark's top lies along it, as far as it lies across the press
      const level = opts.up ? boxOf(at, [-n[0], -n[1], -n[2]], [1, 1], 1, 0) : undefined
      const spin = level ? Math.atan2(-dot3(opts.up!, level.right), dot3(opts.up!, level.up))
        : opts.spin ?? ((roll(id * 2 + 1) * 2 - 1) * l.spin * Math.PI) / 180
      const box = boxOf(at, [-n[0], -n[1], -n[2]], [l.size[0] * scale, l.size[1] * scale], l.deep, spin)
      // what is there: the nearest thing along the press, from deep out to deep in, that takes marks
      const scene = p.render3d.scene as THREE.Scene
      scene.updateMatrixWorld()
      const ray = new T.Raycaster(new T.Vector3(at[0] + n[0] * l.deep, at[1] + n[1] * l.deep, at[2] + n[2] * l.deep), new T.Vector3(-n[0], -n[1], -n[2]), 0, l.deep * 2)
      // a sprite is hit-tested against the camera it faces, and throws without one
      ray.camera = p.render3d.camera
      // each visible thing asked by itself, since three answers for an instanced mesh with a scratch mesh
      // of its own in place of the instanced mesh
      const met: { o: THREE.Object3D; hit: THREE.Intersection }[] = []
      const hits: THREE.Intersection[] = []
      scene.traverseVisible(o => {
        hits.length = 0
        o.raycast(ray, hits)
        for (const hit of hits) met.push({ o, hit })
      })
      met.sort((a, b) => a.hit.distance - b.hit.distance)
      for (const { o, hit } of met) {
        const word = wordOf(o)
        if (word === undefined) continue
        const behavior = table[word]
        if (!behavior) throw new Error(`decal3d has no behavior for ${o.name || 'a thing'}, of the word ${word}: no plugin world.decal3d.mods.behaviors names delivers it`)
        const piece = behavior.cut({ object: o, instance: hit.instanceId, point: hit.point.toArray() }, box, l, p)
        if (!piece || piece.cut.count === 0) return undefined
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(piece.cut.position, 3))
        g.setAttribute('normal', new T.Float32BufferAttribute(piece.cut.normal, 3))
        g.setAttribute('uv', new T.Float32BufferAttribute(piece.cut.uv, 2))
        g.setAttribute('color', new T.Float32BufferAttribute(new Array(piece.cut.count * 4).fill(1), 4))
        let mesh: THREE.Mesh
        if (piece.skin) {
          g.setAttribute('skinIndex', new T.Uint16BufferAttribute(piece.cut.skinIndex!, 4))
          g.setAttribute('skinWeight', new T.Float32BufferAttribute(piece.cut.skinWeight!, 4))
          const s = new T.SkinnedMesh(g, material)
          s.bind(piece.skin.skeleton, piece.skin.bindMatrix)
          mesh = s
        } else mesh = new T.Mesh(g, material)
        mesh.userData.decal = false
        mesh.name = `decal3d ${look} ${id}`
        mesh.receiveShadow = true
        mesh.castShadow = false
        mesh.renderOrder = 1
        piece.hang.add(mesh)
        piece.follow?.(mesh)
        marks.push({ id, look, mesh, piece, born: now(p), alpha: 1 })
        const { most } = numbersOf(p)
        while (marks.length > most) drop(marks.shift()!)
        return id
      }
      return undefined
    },
    marks(): number { return marks.length },
    // Each mark drawn: its id, its look and its mesh, oldest first.
    drawn(): { id: number; look: string; mesh: THREE.Mesh }[] { return marks.map(({ id, look, mesh }) => ({ id, look, mesh })) },
    clear() {
      for (const m of marks) drop(m)
      marks = []
    },
    close() {
      for (const m of marks) drop(m)
      marks = []
      for (const m of materials.values()) m.dispose()
      materials.clear()
    },
  }
  return me
}
