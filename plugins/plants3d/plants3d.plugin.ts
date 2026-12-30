// The browser half of plants3d (`plants3d.sim.ts` holds the sheet, the rows and `world.plants3d`): every plant row of
// the kinds `world.plants3d.kinds` names grown and drawn as its row has it (`laid`): its stems as tubes, its leaves,
// flowers and fruit as cards, each card a picture of the library's off the pages the bake packed.
//
// The sheet, the atlas and the pages are asked of the loader on the first frame, and nothing is drawn until all three
// have landed. A plant is grown and drawn again only when its row's data differs from what it was last drawn from, or
// after `again()`, so a plant nobody changes costs nothing after its first frame. The stems are one mesh, each a tube
// of `stems.sides` sides round its line, as thick as its radius and in its colour at each point, at `stems.rough`. The
// cards: one instanced mesh for each set's `fold`, `curl` and `rough`, each card cut out where its picture's alpha is
// under `world.plants3d.cut`, its colour the page's divided by its alpha (the pages are colour times alpha), both faces
// drawn, laid face up, casting shadows cut the same way; a set `crossed` is drawn that many times round its length. It
// is listed before render3d.
//
// Workers. Every plant is grown, drawn and laid into its arrays off the page, in a pool of `world.plants3d.workers` of
// plants3d's own module workers (`plants3d.worker.ts`, `plants3d.laid.ts`), each handed the sheet and the atlas as
// they landed, and the sheet again after each `again()`. A plant row whose data differs from what it was last laid
// from is asked of the least busy worker, one ask a row in flight: a row that changes again while it is asked is asked
// again when the answer lands, from its data then. Each frame the plants whose answers have landed are written into
// the meshes, every other plant as it was last laid, so a plant changing every frame (held growing) is drawn a frame
// or more behind its row and the page never waits on it. An error in a worker is thrown on the page the frame its
// answer lands. A page with no `Worker` throws.
//
// Shapes. The shapes a plant meets are each `seen` mod's (`world.plants3d.mods.seen`, `plants3d.sim.ts`), read every
// frame off this page's rows; the workers are handed them with the modules that meet them, and when they change every
// plant is asked again, as after `again()`.
//
// Words. The plants are put together from plants3d's words and every `words` mod's (`world.plants3d.mods.words`,
// `plants3d.words.ts`); the workers are handed each mod's module to load.
//
// Grown files. A row whose history starts from one (`origin`, `plants3d.sim.ts`) is asked once the loader has it, and its worker is
// handed it with the row, so the plant is grown on from it instead of from its seed.
//
// Tending. A game shows a player what can be done to a plant, and what doing it would do, with these:
//   parts(row)               each part of the plant `row` that can take a job as it was last drawn, `{ id, symbol, at,
//                            jobs }` (`plants3d.laid.ts`), so a game can draw a handle on every one, or find the one
//                            nearest the mouse, or show nothing
//   affects(row, job, id)    what the job would do given at module `id` of the plant as last drawn: `{ ids }`, the
//                            module given at and every module it would take away or change; or `{ why }`, why the
//                            plant cannot take it there (`refusal`, `plants3d.rules.ts`). It is the job tried on a
//                            copy of the plant, so it is what the server's `tend` will do
//   glow(row, ids, look)     draws those modules of the plant `row` over again in `look`, `{ colour, opacity }`, its
//                            stem pieces and its cards cut as they are drawn, until the next glow; `glow()` draws none.
//                            It follows the plant as it is drawn again.
// A game hands the id to `tend` (`plants3d.sim.ts`) through its own act.
//
// It hands out `cards()` and `stems()`, how many of each it drew last frame; `states(row)`, the states the plant `row`
// was in as it was last drawn; `sheet()`, the sheet as it landed, the
// one object every plant is grown from; `plant(name)`, the plant of that name put together from its words; `again()`, which asks every plant again, after the sheet was changed in place
// (a testbed), each drawn as it was until it lands; and `asked()`, how many plants are asked and not back.
//
// Badges. A scene with `world.plants3d.badges` hangs over each plant a badge for every state it is in and every
// weakness whose count is above 0, side by side, each a 3D thing another plugin makes, turned to the camera, so a
// player sees what a plant is going through without reading anything:
//   items    `{ <name>: <item> }`: the badge of each state or weakness name, in the order the row is laid left to
//            right; a name it does not list is never shown
//   over     metres from the plant's highest point (its stems' and its cards' feet) to the badges' feet
//   spacing  metres between two badges' middles, across and up
//   across   how many badges a line holds; the next goes on a line above it
// The copies come from the plugin `world.plants3d.mods.badges` names, whose `badges(plugins)` (`Badges`) hands
// `ready(item)` and `mesh(item)`, a new object of the item at its own zero, its face toward −z, y up: item3d's
// (`item3d.plants3d.ts`). Each copy is made the first frame its badge shows once its item is ready, kept for its plant
// and name, and taken away when the badge goes or the plant does. They are placed in `afterTick`, after every actor
// has ticked, so they face the camera the seat's actor moved this frame; plants3d is listed before render3d, whose
// `afterTick` draws. No `badges`: none.
import type { Plugins } from '#engine/browser.ts'
import type * as THREE from 'three'
import { origin, type Atlas, type Seen, type Sheet } from './plants3d.sim.ts'
import { mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Answer, Asked, Laid } from './plants3d.laid.ts'
import { gotAt, refusal, tend, timeOf, type Grown } from './plants3d.rules.ts'
import { joined, plantOf, type Delivered, type Words } from './plants3d.words.ts'

// A card's grid: x across from −½ to ½, y along from 0 at its foot to 1 at its tip, the whole bent back `curl` radians
// over its length, its length kept. Each half is turned up `fold`: across by `cos(fold)` in `position`, and up by
// `aFold`, `|x| sin(fold)`, a share of the card's width, which the vertex shader turns into a share of its length with
// the card's `aAspect` (its width over its length), since the card is scaled by its length along its face.
export function cardGeometry(T: typeof THREE, fold: number, curl = 0): THREE.BufferGeometry {
  const rows = curl ? 10 : 4, cols = 4
  const pos: number[] = [], uv: number[] = [], rise: number[] = [], index: number[] = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, x = u - 0.5, v = j / rows, a = curl * v
    const y = curl ? Math.sin(a) / curl : v, z = curl ? -(1 - Math.cos(a)) / curl : 0
    pos.push(x * Math.cos(fold), y, z)
    rise.push(Math.abs(x) * Math.sin(fold))
    uv.push(u, v)
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, d = a + cols + 1, e = d + 1
    index.push(a, b, e, a, e, d)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('aUv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('aFold', new T.Float32BufferAttribute(rise, 1))
  g.setIndex(index)
  // its normals from the folded card, as a square one lies
  const folded = new T.Float32BufferAttribute(pos.map((p, k) => (k % 3 === 2 ? p + rise[(k - 2) / 3] : p)), 3)
  g.setAttribute('position', folded)
  g.computeVertexNormals()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  return g
}

const VERTEX_COMMON = `
attribute vec2 aUv;
attribute vec4 aRect;
attribute float aPage;
attribute float aFold;
attribute float aAspect;
varying vec3 vCard;`
const VERTEX_BEGIN = `
transformed.z += aFold * aAspect;
vCard = vec3(mix(aRect.x, aRect.z, aUv.x), mix(aRect.w, aRect.y, aUv.y), aPage);`
const FRAGMENT_COMMON = `
uniform highp sampler2DArray plantPages;
uniform float plantCut;
varying vec3 vCard;`
const FRAGMENT_PICTURE = `
vec4 plantPicture = texture(plantPages, vCard);
if (plantPicture.a < plantCut) discard;
diffuseColor.rgb *= plantPicture.rgb / plantPicture.a;`

type Shape = { mesh: THREE.InstancedMesh; size: number; geometry: THREE.BufferGeometry; material: THREE.Material; depth: THREE.Material }
// A row as last laid: the data it was laid from (its JSON) and the sheet's version then, and what came back.
type Kept = { key: string; version: number; plant: string; laid: Laid }
type Pooled = { worker: Worker; asked: number }
// What hands plants3d the badges' copies (Badges, above).
export type Badges = (plugins: Plugins) => { ready: (item: string) => boolean; mesh: (item: string) => THREE.Object3D }
// The highest point of a plant as laid: its tube's and its cards' feet.
const topOf = (l: Laid): number => {
  let top = -Infinity
  for (let i = 1; i < l.tube.position.length; i += 3) top = Math.max(top, l.tube.position[i])
  for (const s of Object.values(l.shapes)) for (let i = 0; i < s.count; i++) top = Math.max(top, s.matrix[i * 16 + 13])
  return top
}

export function plants3d() {
  let sheet: Sheet | undefined, atlas: Atlas | undefined, pages: THREE.Texture | undefined
  let loading = false
  let bark: { mesh: THREE.Mesh; material: THREE.Material } | undefined
  // What glows, and the meshes it is drawn with.
  let glowing: { row: number; ids: Set<number>; look: { colour: string; opacity: number } } | undefined
  let lit: THREE.Mesh[] = []
  let render3d: Plugins['render3d'] | undefined
  // The words the plants are put together with, and the sheet's name, once the sheet has landed.
  let words: Words | undefined, sheetName = ''

  let stemCount = 0, drawn = 0
  const uniforms = { plantPages: { value: null as THREE.Texture | null }, plantCut: { value: 0.5 } }
  const kept = new Map<number, Kept>()
  // Each plant's badges as drawn, by name, and its highest point and where it stands as last laid.
  const badged = new Map<number, Map<string, THREE.Object3D>>()
  const tops = new Map<number, { top: number; x: number; z: number }>()
  const shapes = new Map<string, Shape>()
  // The sheet's version, one more each `again()`, and the one the workers were last handed.
  let version = 0, held = -1
  // The shapes as the workers were last handed them, as JSON.
  let solidsKey = ''
  let pool: Pooled[] | undefined
  // Each row asked and not back: the data it was asked with.
  const asking = new Map<number, string>()
  // What came back and is not yet written in, and the first error.
  const back: { row: number; key: string; answer: Answer }[] = []
  let failed: Error | undefined
  let nextTask = 0

  function workers(n: number): Pooled[] {
    if (pool) return pool
    if (typeof Worker === 'undefined') throw new Error('plants3d: this page has no Worker, and every plant is grown in plants3d\'s workers')
    if (!(Number.isInteger(n) && n >= 1)) throw new Error('plants3d: world.plants3d.workers, the workers every plant is grown in, wants a whole number from 1')
    pool = Array.from({ length: n }, () => {
      const worker = new Worker(new URL('./plants3d.worker.ts', import.meta.url), { type: 'module' })
      const on: Pooled = { worker, asked: 0 }
      worker.addEventListener('message', e => {
        const a = (e as MessageEvent).data as Answer
        const t = tasks.get(a.id)
        if (!t) return
        tasks.delete(a.id)
        on.asked--
        asking.delete(t.row)
        if (a.error) failed ??= Object.assign(new Error(a.error.message), { stack: a.error.stack })
        else back.push({ row: t.row, key: t.key, answer: a })
      })
      worker.addEventListener('error', e => { failed ??= new Error(`plants3d's worker failed: ${(e as ErrorEvent).message}`) })
      return on
    })
    return pool
  }
  const tasks = new Map<number, { row: number; key: string }>()

  function ask(row: number, key: string, data: Record<string, any>, steps: number, grown: Grown | undefined) {
    const on = pool!.reduce((a, b) => (b.asked < a.asked ? b : a))
    on.asked++
    const id = nextTask++
    tasks.set(id, { row, key })
    asking.set(row, key)
    on.worker.postMessage({ type: 'lay', id, version, row: data, steps, grown } satisfies Asked)
  }

  const writeStems = (plugins: Plugins, T: typeof THREE, rough: number, laids: Laid[]) => {
    if (!bark) {
      const material = plugins.render3d.dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 }))
      const mesh = new T.Mesh(new T.BufferGeometry(), material)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.name = 'plants3d stems'
      plugins.render3d.scene.add(mesh)
      bark = { mesh, material }
    }
    // every plant's tube one after another, each one's triangles moved past the points before it
    let points = 0, indices = 0
    for (const l of laids) { points += l.tube.position.length / 3; indices += l.tube.index.length }
    const pos = new Float32Array(points * 3), normal = new Float32Array(points * 3), colour = new Float32Array(points * 3), index = new Uint32Array(indices)
    let p = 0, q = 0
    for (const l of laids) {
      const t = l.tube
      pos.set(t.position, p * 3)
      normal.set(t.normal, p * 3)
      colour.set(t.colour, p * 3)
      for (let i = 0; i < t.index.length; i++) index[q + i] = t.index[i] + p
      p += t.position.length / 3
      q += t.index.length
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.BufferAttribute(normal, 3))
    g.setAttribute('color', new T.BufferAttribute(colour, 3))
    g.setIndex(new T.BufferAttribute(index, 1))
    bark.mesh.geometry.dispose()
    bark.mesh.geometry = g
    stemCount = laids.reduce((n, l) => n + l.stems, 0)
  }

  const shapeOf = (plugins: Plugins, key: string, fold: number, curl: number, rough: number, n: number): Shape => {
    const T = plugins.render3d.THREE as typeof THREE
    let s = shapes.get(key)
    if (s && s.size >= n) return s
    const size = Math.max(64, 2 ** Math.ceil(Math.log2(Math.max(1, n))))
    const geometry = s?.geometry ?? cardGeometry(T, fold, curl)
    const material = s?.material ?? plugins.render3d.dress(new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: rough, metalness: 0 }), {
      surface: { uniforms, vertex: { common: VERTEX_COMMON, begin_vertex: VERTEX_BEGIN }, fragment: { common: FRAGMENT_COMMON, map_fragment: FRAGMENT_PICTURE } },
    })
    const depth = s?.depth ?? (() => {
      const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms)
        shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_COMMON}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_BEGIN}`)
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_COMMON}`)
          .replace('#include <map_fragment>', `#include <map_fragment>\nif (texture(plantPages, vCard).a < plantCut) discard;`)
      }
      return m
    })()
    if (s) { plugins.render3d.scene.remove(s.mesh); s.mesh.dispose() }
    geometry.setAttribute('aRect', new T.InstancedBufferAttribute(new Float32Array(size * 4), 4))
    geometry.setAttribute('aPage', new T.InstancedBufferAttribute(new Float32Array(size), 1))
    geometry.setAttribute('aAspect', new T.InstancedBufferAttribute(new Float32Array(size), 1))
    const mesh = new T.InstancedMesh(geometry, material, size)
    mesh.customDepthMaterial = depth
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.name = `plants3d ${key}`
    plugins.render3d.scene.add(mesh)
    s = { mesh, size, geometry, material, depth }
    shapes.set(key, s)
    return s
  }

  // The glowing modules of the glowing plant drawn over it: its tube's triangles whose upper ring is of one of them (each
  // piece of stem is the triangles up to its top ring), and its cards of them, cut and folded as they are drawn.
  function drawGlow() {
    for (const m of lit) { render3d!.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose() }
    lit = []
    const k = glowing && kept.get(glowing.row)
    if (!k || !render3d) return
    const T = render3d.THREE as typeof THREE
    const { ids, look } = glowing!
    const over = (m: THREE.Material) => Object.assign(m, { transparent: true, opacity: look.opacity, depthWrite: false, depthFunc: T.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false })
    const t = k.laid.tube, index: number[] = []
    for (let i = 0; i < t.index.length; i += 3) {
      const top = Math.max(t.index[i], t.index[i + 1], t.index[i + 2])
      if (ids.has(t.ids[top])) index.push(t.index[i], t.index[i + 1], t.index[i + 2])
    }
    if (index.length) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(t.position.slice(), 3))
      g.setIndex(index)
      lit.push(new T.Mesh(g, over(new T.MeshBasicMaterial({ color: look.colour }))))
    }
    for (const s of Object.values(k.laid.shapes)) {
      const which = [...s.ids.keys()].filter(i => ids.has(s.ids[i]))
      if (!which.length) continue
      const g = cardGeometry(T, s.fold, s.curl)
      const pick = (a: Float32Array, n: number) => new T.InstancedBufferAttribute(Float32Array.from(which.flatMap(i => [...a.subarray(i * n, i * n + n)])), n)
      g.setAttribute('aRect', pick(s.rect, 4))
      g.setAttribute('aPage', pick(s.page, 1))
      g.setAttribute('aAspect', pick(s.aspect, 1))
      const m = over(new T.MeshBasicMaterial({ color: look.colour, side: T.DoubleSide }))
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms)
        shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_COMMON}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_BEGIN}`)
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_COMMON}`)
          .replace('#include <map_fragment>', `#include <map_fragment>\nif (texture(plantPages, vCard).a < plantCut) discard;`)
      }
      const mesh = new T.InstancedMesh(g, m, which.length)
      which.forEach((i, n) => mesh.instanceMatrix.array.set(s.matrix.subarray(i * 16, i * 16 + 16), n * 16))
      lit.push(mesh)
    }
    for (const m of lit) { m.frustumCulled = false; m.renderOrder = 1; render3d.scene.add(m) }
  }

  return {
    tick(plugins: Plugins) {
      render3d = plugins.render3d
      const world = plugins.wire.scene.world!
      const p = world.plants3d
      const delivered = modsOf<() => Delivered>(world, 'plants3d', 'words').map(f => f())
      words ??= joined(delivered)
      sheetName = p.sheet
      if (!loading) {
        loading = true
        for (const name of [p.sheet, p.atlas, p.pages]) plugins.loader.load(name)
      }
      sheet ??= plugins.loader.get(p.sheet)
      atlas ??= plugins.loader.get(p.atlas)
      pages ??= plugins.loader.get(p.pages)
      if (!sheet || !atlas || !pages) return
      uniforms.plantPages.value = pages
      uniforms.plantCut.value = p.cut
      if (failed) throw failed

      const pooled = workers(p.workers)
      const seen = modsOf<(plugins: Plugins) => Seen>(world, 'plants3d', 'seen').map(f => f(plugins))
      const solids = seen.flatMap(x => x.solids), urls = seen.map(x => x.url)
      const key = JSON.stringify(solids)
      if (key !== solidsKey) { solidsKey = key; version++ }
      if (held !== version) {
        for (const w of pooled) w.worker.postMessage({ type: 'hold', version, sheet, atlas, sides: p.stems.sides, ground: p.ground, solids, urls, words: delivered.map(d => d.url) } satisfies Asked)
        held = version
      }

      // What came back, kept for its row; an answer from a sheet before this one is let go, and the row asked again.
      let changed = false
      for (const { row, key, answer } of back.splice(0)) {
        if (answer.version !== version || !answer.laid) continue
        const data = JSON.parse(key)
        kept.set(row, { key, version, plant: data.plant, laid: answer.laid })
        tops.set(row, { top: topOf(answer.laid), x: data.pos[0], z: data.pos[2] })
        changed = true
      }

      const kinds: string[] = p.kinds
      const rows = plugins.wire.rows.filter(r => kinds.includes(r.kind))
      const live = new Set<number>()
      for (const row of rows) {
        live.add(row.id)
        if (asking.has(row.id)) continue
        const key = JSON.stringify(row.data)
        const k = kept.get(row.id)
        if (k && k.key === key && k.version === version) continue
        if (!sheet.plants[row.data.plant]) throw new Error(`plants3d: row ${row.id} is the plant ${row.data.plant}, which the sheet ${p.sheet} has not got`)
        // a row that names a grown file is asked once the file has landed
        let grown: Grown | undefined
        const name = origin(row.data)
        if (name !== undefined) {
          grown = plugins.loader.get(name)
          if (!grown) { plugins.loader.load(name); continue }
        }
        ask(row.id, key, row.data, p.stems.steps, grown)
      }
      for (const id of kept.keys()) if (!live.has(id)) { kept.delete(id); tops.delete(id); changed = true }
      if (!changed) return
      if (glowing) drawGlow()

      const T = plugins.render3d.THREE as typeof THREE
      const laids = [...kept.values()].map(k => k.laid)
      writeStems(plugins, T, p.stems.rough, laids)
      const byShape = new Map<string, { fold: number; curl: number; rough: number; count: number }>()
      for (const l of laids) for (const [key, s] of Object.entries(l.shapes)) {
        const b = byShape.get(key)
        if (b) b.count += s.count
        else byShape.set(key, { fold: s.fold, curl: s.curl, rough: s.rough, count: s.count })
      }
      drawn = 0
      for (const [key, s] of shapes) if (!byShape.has(key)) s.mesh.count = 0
      for (const [key, { fold, curl, rough, count }] of byShape) {
        const s = shapeOf(plugins, key, fold, curl, rough, count)
        const rect = s.geometry.getAttribute('aRect') as THREE.InstancedBufferAttribute
        const page = s.geometry.getAttribute('aPage') as THREE.InstancedBufferAttribute
        const aspect = s.geometry.getAttribute('aAspect') as THREE.InstancedBufferAttribute
        let at = 0
        for (const l of laids) {
          const one = l.shapes[key]
          if (!one) continue
          s.mesh.instanceMatrix.array.set(one.matrix, at * 16)
          ;(rect.array as Float32Array).set(one.rect, at * 4)
          ;(page.array as Float32Array).set(one.page, at)
          ;(aspect.array as Float32Array).set(one.aspect, at)
          at += one.count
        }
        s.mesh.count = count
        s.mesh.instanceMatrix.needsUpdate = rect.needsUpdate = page.needsUpdate = aspect.needsUpdate = true
        drawn += count
      }
    },
    afterTick(plugins: Plugins) {
      const world = plugins.wire.scene.world!
      const b = world.plants3d.badges as { items: Record<string, string>; over: number; spacing: number; across: number } | undefined
      if (!b) return
      const order = plugins.wire.scene.plugins!
      if (order.indexOf('render3d') < order.indexOf('plants3d')) throw new Error('plants3d is listed after render3d, which would draw every badge before it is turned')
      const make = mod<Badges>(world, 'plants3d', 'badges')
      if (!make) throw new Error('plants3d: world.plants3d.badges is given, and world.plants3d.mods.badges names no plugin to make them')
      const copies = make(plugins)
      const { scene, camera } = plugins.render3d
      for (const [row, drawnOf] of badged) if (!kept.has(row)) {
        for (const o of drawnOf.values()) scene.remove(o)
        badged.delete(row)
      }
      for (const [row, k] of kept) {
        const { states, counts } = k.laid
        const shown = Object.keys(b.items).filter(n => states.includes(n) || (n !== 'total' && (counts[n] ?? 0) > 0))
        const drawnOf = badged.get(row) ?? new Map<string, THREE.Object3D>()
        badged.set(row, drawnOf)
        for (const [n, o] of drawnOf) if (!shown.includes(n)) { scene.remove(o); drawnOf.delete(n) }
        const at = tops.get(row)!
        const ready = shown.filter(n => drawnOf.has(n) || copies.ready(b.items[n]))
        ready.forEach((n, i) => {
          let o = drawnOf.get(n)
          if (!o) { o = copies.mesh(b.items[n]); drawnOf.set(n, o); scene.add(o) }
          // laid in lines of `across` along the camera's right, each middled on the plant, line on line upward, the
          // face (−z) turned to the camera
          const line = Math.floor(i / b.across), inLine = Math.min(b.across, ready.length - line * b.across)
          const across = (i % b.across - (inLine - 1) / 2) * b.spacing
          o.quaternion.copy(camera.quaternion)
          o.rotateY(Math.PI)
          o.position.set(at.x, at.top + b.over + line * b.spacing, at.z)
          o.position.addScaledVector(new (plugins.render3d.THREE as typeof THREE).Vector3(1, 0, 0).applyQuaternion(camera.quaternion), across)
        })
      }
    },
    cards: () => drawn,
    stems: () => stemCount,
    sheet: () => sheet,
    plant: (name: string) => plantOf(sheet!, sheetName, name, words!),
    again: () => { version++ },
    asked: () => asking.size,
    loading: (): string | undefined => (asking.size ? `${asking.size} plants` : undefined),
    parts: (row: number) => kept.get(row)?.laid.parts ?? [],
    states: (row: number) => kept.get(row)?.laid.states ?? [],
    affects(row: number, job: string, id: number): { ids: number[] } | { why: string } {
      const k = kept.get(row)
      if (!k) return { why: `plant ${row} is not drawn yet` }
      const plant = plantOf(sheet!, sheetName, k.plant, words!)
      const why = refusal(k.laid.str, plant, job, id)
      if (why) return { why }
      const was = JSON.parse(k.key), at = Math.floor(was.age / plant.step + 1e-9) * plant.step
      const after = tend(k.laid.str, plant, job, id, { n: Infinity }, timeOf(plant, at, gotAt(was.got, at), k.laid.counts))
      const left = new Map(after.map(m => [m.id, m]))
      // the module given at, and every one gone or changed
      return { ids: [id, ...k.laid.str.filter(m => m.id >= 0 && m.id !== id && left.get(m.id) !== m).map(m => m.id)] }
    },
    glow(row?: number, ids?: number[], look?: { colour: string; opacity: number }) {
      glowing = row === undefined ? undefined : { row, ids: new Set(ids), look: look! }
      drawGlow()
    },
    close(plugins: Plugins) {
      for (const s of shapes.values()) {
        plugins.render3d?.scene.remove(s.mesh)
        s.mesh.dispose()
        s.geometry.dispose()
        s.material.dispose()
        s.depth.dispose()
      }
      shapes.clear()
      for (const drawnOf of badged.values()) for (const o of drawnOf.values()) plugins.render3d?.scene.remove(o)
      badged.clear()
      tops.clear()
      kept.clear()
      for (const w of pool ?? []) w.worker.terminate()
      pool = undefined
      tasks.clear()
      asking.clear()
      back.length = 0
      held = -1
      solidsKey = ''
      if (bark) {
        plugins.render3d?.scene.remove(bark.mesh)
        bark.mesh.geometry.dispose()
        bark.material.dispose()
        bark = undefined
      }
    },
  }
}
