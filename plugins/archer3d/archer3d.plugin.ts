// The browser half of archer3d: each archer's bow bent as far as it is drawn, and every arrow, on the string, in the air
// and standing in what it hit. `archer3d.sim.ts` says what the archery file and an archer's `bow` hold.
//
// Each frame, in its `afterTick`, once the body has been posed in the tick:
//   the bow      the copy of the item in the archer's hands (`archer3d.motion3d.ts`), handed by the `body` mod's plugin
//                (`carried`), posed by its `bend` clip through item3d's `pose`: bent as `bent` says while it is drawn,
//                straight the moment an arrow is let go, and let down over `bend.over` seconds when a draw is dropped.
//                Its `string` empty goes from `relaxed` to `full` as it bends.
//   the string   an arrow with its tail at that empty, lying the way the bow shoots, from `arrow.from` seconds into a
//                draw until it is let go or the draw is dropped
//   the air      an arrow for every round the `rounds` mod hands that an archer of this page let go, along its way, its
//                tip where the round is, or, until the round has gone the arrow's length, its tail where it was let go
//   the mark     where such a round met something, the arrow left standing, its tip `arrow.sink` metres on along its
//                way, for `arrow.stand` seconds of the scene's steps. A page that comes later draws none of the ones
//                that hit before it came.
// An arrow is a copy of the bow's `arrow.model`, dressed by render3d and casting a shadow; none is drawn until the
// loader has it. Each is an object of its own, made where it is first drawn, so none is drawn on its way from one place
// to another.
//
// The mods, `world.archer3d.mods`: `rounds(plugins)`, `{ from, n, pos, way, gone, hit }[]`, the arrows in the air and those
// that have just met something, each the row that let it go, its count, where it is, the unit way it goes, how many metres
// it is from where it was let go and whether it has hit (`volley3d.archer3d.ts`); and `carried(plugins, row, item)`, the copy of an item in the row's hands
// (`motion3d.archer3d.ts`). The scene names each.
//
// The order. Listed after item3d and after the plugin whose `rounds` it draws, both of which have placed theirs by its
// `afterTick`; before the plugin that plays the body, which takes its bow from it; and before render3d. Another order
// throws. `close` takes every arrow away.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { ahead, listed, mod, provided } from '#addons/scenemanager/scenemanager.addon.ts'
import { bent, bowOf, inItem, type Bow, type Now, type State } from './archer3d.sim.ts'

export type Round = { from: number; n: number; pos: number[]; way: number[]; gone: number; hit: boolean }
export type Rounds = (plugins: Plugins) => Round[]
export type Carried = (plugins: Plugins, row: Row, item: string) => THREE.Object3D | undefined

// What an archer's bow showed: the state it was in, how far it was bent, and how far as that state began.
type Shown = { state: State; k: number; from: number; nocked?: THREE.Object3D }
type Standing = { object: THREE.Object3D; till: number }

export function archer3d() {
  const bows = new Map<number, Shown>()
  const flying = new Map<string, THREE.Object3D>()
  const standing = new Map<string, Standing>()
  const dressed = new Set<THREE.Material>()
  const known = new Set<Bow>()
  let checked = false

  function check(plugins: Plugins) {
    const { scene } = plugins.wire
    for (const name of ['rounds', 'carried']) if (!scene.world?.archer3d?.mods?.[name]) throw new Error(`archer3d: the scene names no world.archer3d.mods.${name}`)
    ahead(scene, 'archer3d', 'rounds')
    provided(scene, 'archer3d', 'carried')
    const order = listed(scene), at = order.indexOf('archer3d')
    if (!order.includes('item3d') || order.indexOf('item3d') > at) throw new Error('archer3d is listed after item3d, whose bows it bends')
    if (!order.includes('render3d') || order.indexOf('render3d') < at) throw new Error('archer3d is listed before render3d, which draws its arrows')
    checked = true
  }

  // A bow's arrow's model, its item and its clip, each there; one that is not throws, naming the bow and the field. The
  // clip is looked for once the item is made.
  function know(plugins: Plugins, name: string, bow: Bow) {
    if (known.has(bow)) return
    if (!plugins.loader.catalogued(bow.arrow.model)) throw new Error(`archer3d: the bow ${name}'s arrow.model names ${bow.arrow.model}, which the loader's catalogue has not`)
    let made: boolean
    try {
      made = plugins.item3d.ready(bow.item)
    } catch (e) {
      throw new Error(`archer3d: the bow ${name}'s item names ${bow.item}: ${(e as Error).message}`)
    }
    if (!made) return
    const things: { clips: Record<string, unknown> }[] = plugins.item3d.sidecar(bow.item).clips.things ?? []
    if (!things.some(t => bow.bend.clip in t.clips)) throw new Error(`archer3d: the bow ${name}'s bend.clip names ${bow.bend.clip}, which the item ${bow.item} has not`)
    known.add(bow)
  }

  // A new arrow of the bow's in the scene, or undefined while the loader has not its model.
  function arrow(plugins: Plugins, bow: Bow): THREE.Object3D | undefined {
    const { loader, render3d } = plugins
    if (!loader.ready(bow.arrow.model)) return undefined
    const object: THREE.Object3D = loader.model(bow.arrow.model).scene
    if (!object.getObjectByName('tip')) throw new Error(`archer3d: the arrow ${bow.arrow.model} has no empty tip`)
    object.traverse(o => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = mesh.receiveShadow = true
      const m = mesh.material as THREE.Material
      if (!dressed.has(m)) render3d.dress(m)
      dressed.add(m)
    })
    render3d.scene.add(object)
    return object
  }

  const longOf = (object: THREE.Object3D) => -object.getObjectByName('tip')!.position.z

  // An arrow laid with its tip `on` metres past `at`, along the unit `way`.
  function lay(plugins: Plugins, object: THREE.Object3D, at: number[], way: number[], on: number) {
    const T: typeof THREE = plugins.render3d.THREE
    const along = new T.Vector3().fromArray(way)
    object.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), along)
    object.position.fromArray(at).addScaledVector(along, on - longOf(object))
  }

  function hold(plugins: Plugins, row: Row, b: Now) {
    const bow = bowOf(plugins.wire, b.name)
    know(plugins, b.name, bow)
    const was = bows.get(row.id) ?? { state: b.state, k: 0, from: 0 }
    const from = b.state === was.state ? was.from : was.k
    const k = b.state === 'loose' ? 0 : Math.max(bent(bow, b), from - b.t / bow.bend.over)
    const shown: Shown = { state: b.state, k, from, nocked: was.nocked }
    bows.set(row.id, shown)
    const object = mod<Carried>(plugins.wire.scene.world!, 'archer3d', 'carried')!(plugins, row, bow.item)
    const nocked = b.state === 'drawn' || (b.state === 'draw' && b.t >= bow.arrow.from)
    if (object) {
      plugins.item3d.pose(object, [{ clip: bow.bend.clip, t: k * bow.bend.seconds }])
      const string = object.getObjectByName('string')!
      const { relaxed, full } = bow.string
      string.position.fromArray(inItem(relaxed.map((v, i) => v + (full[i] - v) * k)))
      if (nocked) {
        shown.nocked ??= arrow(plugins, bow)
        if (shown.nocked) {
          object.updateWorldMatrix(true, true)
          string.getWorldPosition(shown.nocked.position)
          object.getWorldQuaternion(shown.nocked.quaternion)
        }
      }
    }
    if (!object || !nocked) {
      shown.nocked?.removeFromParent()
      shown.nocked = undefined
    }
  }

  return {
    afterTick(plugins: Plugins) {
      if (!checked) check(plugins)
      const { wire } = plugins
      const archers = new Map<number, Row>()
      for (const r of wire.rows as Row[]) if (typeof r.data.bow?.state === 'string') archers.set(r.id, r)
      for (const row of archers.values()) hold(plugins, row, row.data.bow)
      for (const [id, b] of bows) if (!archers.has(id)) { b.nocked?.removeFromParent(); bows.delete(id) }

      const seen = new Set<string>(), live = new Set<string>()
      for (const r of mod<Rounds>(wire.scene.world!, 'archer3d', 'rounds')!(plugins)) {
        const row = archers.get(r.from), key = `${r.from}.${r.n}`
        live.add(key)
        if (!row || standing.has(key)) continue
        const bow = bowOf(wire, row.data.bow.name)
        const object = flying.get(key) ?? arrow(plugins, bow)
        if (!object) continue
        flying.set(key, object)
        lay(plugins, object, r.pos, r.way, r.hit ? bow.arrow.sink : Math.max(0, longOf(object) - r.gone))
        if (r.hit) {
          flying.delete(key)
          object.userData.teleport = true
          standing.set(key, { object, till: wire.n + bow.arrow.stand / wire.scene.prefabs.engine.dt })
        } else seen.add(key)
      }
      for (const [key, object] of flying) if (!seen.has(key)) { object.removeFromParent(); flying.delete(key) }
      for (const [key, s] of standing) {
        if (wire.n < s.till) continue
        s.object.removeFromParent()
        // kept until its round is gone, so it is not laid again
        if (!live.has(key)) standing.delete(key)
      }
    },
    // The arrows this page draws now, for a readout or a test.
    arrows() {
      return {
        nocked: [...bows.values()].flatMap(b => (b.nocked ? [b.nocked] : [])),
        flying: [...flying.values()],
        standing: [...standing.values()].map(s => s.object).filter(o => o.parent),
      }
    },
    close() {
      for (const b of bows.values()) b.nocked?.removeFromParent()
      for (const o of flying.values()) o.removeFromParent()
      for (const s of standing.values()) s.object.removeFromParent()
      bows.clear()
      flying.clear()
      standing.clear()
    },
  }
}
