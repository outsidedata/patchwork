// item3d's mod for lod3d (`addons/scenemanager`'s mods), the page's. A scene with `world.lod3d.mods: { behaviors:
// [..., 'item3d'] }` has every lod3d layer that gives `item` drawn as copies of item3d's items, in supershader3d's looks:
//
//   "crates": { "on": ["land"], "rows": { "crate": { "weight": 3 }, "barrel": {} }, ..., "item": { "shells": 2, "shadow": 40 } }
//
// Each row of such a layer is an item of `world.item3d.items` by its name: a layer of crates and barrels gives the rows
// `crate` and `barrel`, each picked by its weight as any layer's rows are. A row that is no item throws when the layer
// is drawn, naming the layer and the row. `behaviors()` is `{ item }`, lod3d's Drawer for that word. Its numbers:
//   shells   how many of lod3d's rings it draws out to, nearest first; 1 when left out
//   shadow   metres: a shell casts shadows when the shell before it ends inside this (instances3d's `shadow`); every
//            shell casts when left out, as every copy item3d hands out does
//   card     the shell from which, counting the nearest as 0, each row is drawn as its item's LOD card (item3d's
//            `card`: a flat card wearing the item's picture, which the bake writes for an item whose sheet entry says
//            `"lod": true`) in place of the item; left out, every shell draws the item. `"shells": 3, "card": 1` draws
//            the item in the nearest ring and its card in the two past it. A row whose item has no card throws when
//            the layer is drawn, naming the item.
// Any other field throws, naming it.
//
// Each instance stands on its foot: the item's lowest point on the surface at the instance's foot, turned from upright
// `lean` of the way to the surface's normal (the layer's own; where it gives none, the item's foot ring over its
// height, as instances3d stands a model), spun by its spin about that up, let down by its base ring's lift off the
// surface and by `sink` of its height, all times its size. Its grey (`vary`) is not drawn: an item is in its own looks.
//
// An item that stands still is drawn instanced: item3d's `parts`, one InstancedMesh for each call and each row and
// shell, its capacity doubling when full, kept packed as instances leave. An item that moves (a skin, morph targets)
// is a copy `mesh` makes for each instance while its tile is held, its clips playing on it, put on the scene and taken
// off with its tile. Each instanced mesh is never culled and says where its copies stand in `userData.bounds`, the
// sphere round every copy it draws, worked out again each frame a copy arrives or leaves; a moving copy's is item3d's
// own (`mesh`). The hollows lod3d hands each frame (`world.lod3d.mods.hollows`) cut every still copy where it
// lies inside one, as instances3d's meshes are cut; a moving copy whose foot is inside one is hidden.
//
// An item's own effects, hair and cloth (its sidecar's `spawns`, `grows`, `wears`) burn, grow and hang on every copy
// of it a layer draws: a moving copy is one `mesh` made, which item3d follows itself, and the still copies are handed
// to item3d's `carried` as the plugin `lod3d <layer>` each frame they change, so particle3d, hair3d and fabric3d meet
// them where they stand (`item3d.particle3d.ts`, `item3d.hair3d.ts`, `item3d.fabric3d.ts`).
//
// A Drawing is handed back once every row's item is made and supershader3d has the materials it is drawn in, and is
// stale once any of its rows' entries in `world.item3d.items` differs; lod3d asks again each frame until it is handed
// one. item3d is listed in the scene, before render3d.
import type * as THREE from 'three'
import type { Drawer, Hollow, Made, Thing } from '#plugins/lod3d/lod3d.sim.ts'
import type { Call } from '#plugins/supershader3d/supershader3d.plugin.ts'
import type { Carried, Part } from './item3d.plugin.ts'

export type Numbers = { shells?: number; shadow?: number; card?: number }
type Three = typeof THREE
// An item's foot: its lowest point's y, the mean and the farthest reach of its base ring from its up axis, its
// height, and how far it leans along the normal where its layer gives no lean.
type Stand = { low: number; foot: number; edge: number; rise: number; lean: number }
// what a shell's copies of a row are drawn as: the item's parts or its card's, each in its material, and whether
// its copies carry the item's effects, hair and cloth
type As = { parts: Part[]; materials: THREE.Material[]; carries: boolean }
type Slots = { meshes: THREE.InstancedMesh[]; cap: number; count: number; items: Held[]; casts: boolean; as: As }
type Held = { thing: Thing; matrix: Float32Array; slots: Slots; slot: number; key: string }
type Copy = { thing: Thing; object: THREE.Object3D }
type Drawn = { held: Held[]; copies: Copy[] }

const OWN = new Set(['shells', 'shadow', 'card'])

function check(look: Numbers, rings: number[], what: string, world: Record<string, any>) {
  if (typeof look !== 'object' || look === null || Array.isArray(look)) throw new Error(`${what} ${JSON.stringify(look)} is not an item's numbers, { shells?, shadow?, card? }`)
  for (const k of Object.keys(look)) if (!OWN.has(k)) throw new Error(`${what} has ${k}, and an item's numbers are shells, shadow and card`)
  const shells = look.shells ?? 1
  if (!(Number.isInteger(shells) && shells >= 1 && shells <= rings.length)) throw new Error(`${what} shells ${look.shells} is not a whole number of up to ${rings.length} rings`)
  if (look.shadow !== undefined && !(look.shadow >= 0)) throw new Error(`${what} shadow ${look.shadow} is not metres from 0`)
  if (look.card !== undefined && !(Number.isInteger(look.card) && look.card >= 0 && look.card < shells)) throw new Error(`${what} card ${look.card} is not a shell it draws, a whole number from 0 to ${shells - 1}`)
  if (!world.item3d?.items) throw new Error(`${what} draws items of item3d, and the scene gives no world.item3d.items`)
}

// The foot of geometries in the item's own frame (Stand).
function standOf(geometries: THREE.BufferGeometry[]): Stand {
  let low = Infinity, high = -Infinity
  for (const g of geometries) {
    const a = g.getAttribute('position')
    for (let v = 0; v < a.count; v++) { const y = a.getY(v); low = Math.min(low, y); high = Math.max(high, y) }
  }
  if (!Number.isFinite(low)) return { low: 0, foot: 0, edge: 0, rise: 0, lean: 1 }
  const rise = high - low
  let sum = 0, n = 0, edge = 0
  for (const g of geometries) {
    const a = g.getAttribute('position')
    for (let v = 0; v < a.count; v++) {
      if (a.getY(v) - low > 0.1 * rise) continue
      const d = Math.hypot(a.getX(v), a.getZ(v))
      sum += d; n++; edge = Math.max(edge, d)
    }
  }
  const foot = n ? sum / n : 0
  return { low, foot, edge, rise, lean: rise > 0 ? Math.min(1, foot / rise) : 1 }
}

// Where an instance's item stands: the matrix from the item's own frame to the world.
function placed(T: Three, t: Thing, st: Stand, lean: number | undefined): THREE.Matrix4 {
  const by = lean ?? st.lean
  const Y = new T.Vector3(0, 1, 0), N = new T.Vector3(...t.normal).normalize()
  const tilt = new T.Quaternion().slerpQuaternions(new T.Quaternion(), new T.Quaternion().setFromUnitVectors(Y, N), by)
  const up = Y.clone().applyQuaternion(tilt)
  const q = new T.Quaternion().setFromAxisAngle(up, t.spin).multiply(tilt)
  const lift = (st.foot + by * (st.edge - st.foot)) * t.size * Math.sin(Math.acos(Math.max(-1, Math.min(1, up.dot(N)))))
  const pos = new T.Vector3(...t.at).addScaledVector(N, -lift).addScaledVector(up, -t.sink * st.rise * t.size)
  return new T.Matrix4().compose(pos, q, new T.Vector3(t.size, t.size, t.size)).multiply(new T.Matrix4().makeTranslation(0, -st.low, 0))
}

// The hollows as a render3d surface: a fragment inside any of the first `inHollows` boxes is not drawn.
const hollowOf = (cap: number, uniforms: Record<string, THREE.IUniform>) => ({
  uniforms,
  fragment: {
    common: `uniform mat4 inHollow[ ${cap} ];\nuniform int inHollows;`,
    clipping_planes_fragment: [
      `for ( int k = 0; k < ${cap}; k ++ ) {`,
      '  if ( k >= inHollows ) break;',
      '  vec3 q = ( inHollow[ k ] * vec4( vDressWorld, 1.0 ) ).xyz;',
      '  if ( all( lessThanEqual( abs( q ), vec3( 1.0 ) ) ) ) discard;',
      '}',
    ].join('\n'),
  },
})

export function behaviors(): Record<string, Drawer> {
  return {
    item: {
      check,
      shells: (look: Numbers) => look.shells ?? 1,
      draw(look: Numbers, made: Made) {
        const { plugins, layer, name } = made
        const item3d = plugins.item3d
        if (!item3d) throw new Error(`lod3d layer ${name} draws items through item3d, which this scene does not list`)
        const world = plugins.wire.scene.world!
        const items = world.item3d?.items as Record<string, unknown> | undefined
        const rows = Object.keys(layer.rows)
        for (const row of rows) if (!items?.[row]) throw new Error(`lod3d layer ${name} draws its row ${row} as an item, and world.item3d.items has no item ${row}: its items are ${Object.keys(items ?? {}).join(', ') || 'none'}`)
        if (!rows.every(row => item3d.ready(row))) return undefined
        const T: Three = plugins.render3d.THREE
        const scene: THREE.Scene = plugins.render3d.scene
        const shells = look.shells ?? 1
        const by = `lod3d ${name}`
        const own = JSON.stringify(rows.map(row => items![row]))

        // the hollows' boxes, on every material this Drawing makes
        const hollow = made.hollows === undefined ? undefined : { inHollow: { value: Array.from({ length: made.hollows }, () => new T.Matrix4()) }, inHollows: { value: 0 } }
        const materials: THREE.Material[] = []
        const material = (call: Call): THREE.Material | undefined => {
          if (!hollow) return plugins.supershader3d.material(call)
          const m = plugins.supershader3d.surfaced(call, hollowOf(made.hollows!, hollow)) as THREE.Material | undefined
          if (m) materials.push(m)
          return m
        }

        const cardFrom = look.card ?? shells
        // each row's parts as a shell draws them, in the materials each is drawn in, and its foot: a still row's
        // item, and from `card` out every row's card; undefined while supershader3d has not built a material
        const as = (parts: Part[], carries: boolean): As | undefined => {
          const drawn = parts.map(p => material(p.call))
          return drawn.some(m => !m) ? undefined : { parts, materials: drawn as THREE.Material[], carries }
        }
        const still = new Map<string, As>()
        const cards = new Map<string, As>()
        const stands = new Map<string, Stand>()
        // a moving row's first copy, made to read its foot from and handed to the first instance that needs one
        const spare = new Map<string, THREE.Object3D>()
        for (const row of rows) {
          const side = item3d.sidecar(row)
          const carries = side.spawns.length > 0 || side.grows.length > 0 || side.wears.length > 0
          if (!item3d.moves(row)) {
            const parts = item3d.parts(row) as Part[]
            stands.set(row, standOf(parts.map(p => p.geometry)))
            if (cardFrom > 0) {
              const r = as(parts, carries)
              if (!r) { for (const m of materials) m.dispose(); return undefined }
              still.set(row, r)
            }
          }
          if (cardFrom < shells) {
            const r = as(item3d.card(row) as Part[], carries)
            if (!r) { for (const m of materials) m.dispose(); return undefined }
            cards.set(row, r)
          }
        }
        // a moving row's foot, read off its first copy once every material is built
        for (const row of rows) {
          if (!item3d.moves(row)) continue
          const object = item3d.mesh(row) as THREE.Mesh
          spare.set(row, object)
          stands.set(row, standOf([object.geometry]))
        }
        // what a row's copies in a shell are drawn as, instanced; undefined for a moving item's own copies
        const drawnAs = (row: string, shell: number) => (shell >= cardFrom ? cards.get(row) : still.get(row))

        let shown = false
        let gone = false
        const meshes = new Set<THREE.InstancedMesh>()
        const instanced = (row: string, r: As, cap: number, casts: boolean) => {
          return r.parts.map((p, k) => {
            const m = new T.InstancedMesh(p.geometry, r.materials[k], cap)
            m.name = `${by} ${row} ${p.call}`
            m.count = 0
            m.castShadow = casts
            m.receiveShadow = true
            m.frustumCulled = false
            m.userData.moving = true
            m.userData.bounds = new T.Sphere().makeEmpty()
            meshes.add(m)
            if (shown) scene.add(m)
            return m
          })
        }
        // each row's slots, a set a shell it draws instanced
        const slots = new Map<string, (Slots | undefined)[]>()
        for (const row of rows) {
          slots.set(row, Array.from({ length: shells }, (_, k) => {
            const r = drawnAs(row, k)
            if (!r) return undefined
            const cap = Math.max(1, made.slots[k] ?? 64)
            const casts = look.shadow === undefined || (k ? made.rings[k - 1] : 0) < look.shadow
            return { meshes: instanced(row, r, cap, casts), cap, count: 0, items: [], casts, as: r }
          }))
        }
        const grow = (k: Slots, row: string) => {
          k.cap *= 2
          const fresh = instanced(row, k.as, k.cap, k.casts)
          k.meshes.forEach((old, i) => {
            fresh[i].instanceMatrix.array.set(old.instanceMatrix.array)
            fresh[i].count = old.count
            old.removeFromParent()
            meshes.delete(old)
            old.dispose()
          })
          k.meshes = fresh
          for (const m of k.meshes) m.instanceMatrix.needsUpdate = true
        }
        const written = new Set<Slots>()
        // the still copies of items that carry effects, hair or cloth, handed to item3d when they change
        const carried = new Set<Held>()
        let changed = false
        let keys = 0
        const copies = new Set<Copy>()
        const inside = (at: number[], boxes: Hollow[]) => boxes.some(b => {
          const q = new T.Vector3(...at).applyMatrix4(new T.Matrix4().compose(new T.Vector3(...b.at), new T.Quaternion(...b.rot), new T.Vector3(...b.half)).invert())
          return Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1 && Math.abs(q.z) <= 1
        })

        return {
          arrive(things, shell) {
            const drawn: Drawn = { held: [], copies: [] }
            if (shell >= shells) return drawn
            for (const thing of things) {
              const stand = stands.get(thing.row)!
              const k = slots.get(thing.row)![shell]
              if (!k) {
                const object = spare.get(thing.row) ?? (item3d.mesh(thing.row) as THREE.Object3D)
                spare.delete(thing.row)
                object.name = `${by} ${thing.row}`
                object.matrixAutoUpdate = true
                placed(T, thing, stand, layer.lean).decompose(object.position, object.quaternion, object.scale)
                if (shown) scene.add(object)
                const c = { thing, object }
                copies.add(c)
                drawn.copies.push(c)
                continue
              }
              if (k.count === k.cap) grow(k, thing.row)
              const slot = k.count++
              const matrix = Float32Array.from(placed(T, thing, stand, layer.lean).elements)
              for (const mesh of k.meshes) { mesh.instanceMatrix.array.set(matrix, slot * 16); mesh.count = k.count }
              written.add(k)
              const held: Held = { thing, matrix, slots: k, slot, key: `${keys++}` }
              k.items[slot] = held
              drawn.held.push(held)
              if (k.as.carries) { carried.add(held); changed = true }
            }
            return drawn
          },
          leave(drawn) {
            const d = drawn as Drawn
            for (const c of d.copies) { c.object.removeFromParent(); copies.delete(c) }
            for (const held of d.held) {
              if (held.slot < 0) continue
              const k = held.slots
              const last = --k.count
              if (held.slot !== last) {
                const moved = k.items[last]
                for (const m of k.meshes) m.instanceMatrix.array.copyWithin(held.slot * 16, last * 16, last * 16 + 16)
                k.items[held.slot] = moved
                moved.slot = held.slot
              }
              k.items.length = last
              for (const m of k.meshes) m.count = k.count
              written.add(k)
              held.slot = -1
              if (carried.delete(held)) changed = true
            }
          },
          frame(boxes) {
            if (hollow) {
              boxes.forEach((b, k) => hollow.inHollow.value[k].compose(new T.Vector3(...b.at), new T.Quaternion(...b.rot), new T.Vector3(...b.half)).invert())
              hollow.inHollows.value = boxes.length
            }
            for (const c of copies) c.object.visible = !inside(c.thing.at, boxes)
            for (const k of written) for (const m of k.meshes) {
              m.instanceMatrix.needsUpdate = true
              m.computeBoundingSphere()
              ;(m.userData.bounds as THREE.Sphere).copy(m.boundingSphere!).applyMatrix4(m.matrixWorld)
            }
            written.clear()
            if (changed && shown) {
              changed = false
              item3d.carried(by, [...carried].map((h): Carried => ({ key: h.key, item: h.thing.row, matrix: [...h.matrix] })))
            }
          },
          show() {
            if (shown) return
            shown = true
            changed = true
            for (const m of meshes) scene.add(m)
            for (const c of copies) scene.add(c.object)
          },
          stale: () => JSON.stringify(rows.map(row => (plugins.wire.scene.world!.item3d?.items as Record<string, unknown> | undefined)?.[row])) !== own,
          dispose() {
            if (gone) return
            gone = true
            for (const m of meshes) { m.removeFromParent(); m.dispose() }
            meshes.clear()
            for (const c of copies) c.object.removeFromParent()
            copies.clear()
            for (const m of materials) m.dispose()
            if (shown) item3d.carried(by, [])
            carried.clear()
          },
        }
      },
    },
  }
}
