// item3d's mod for lod3d on three in node: the real item3d, ticked until its items are made from the glb of
// supershader3d's fixture (`crate` and `lamp` stand still, `lamp` burning a flame; `fan` is skinned and moves),
// handed a supershader3d of two materials, and the `item` Drawing handed a layer's things as lod3d hands them.
import { expect, test } from 'vitest'
import * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Layer, Made, Thing } from '#plugins/lod3d/lod3d.sim.ts'
import type { Looks } from '#plugins/supershader3d/supershader3d.plugin.ts'
import { glbOf, made as fixture } from '#plugins/supershader3d/supershader3d.glb.fixture.ts'
import { item3d, type Sidecar } from './item3d.plugin.ts'
import { behaviors, type Numbers } from './item3d.lod3d.ts'

const LOOKS = {
  materials: [
    { name: 'stone', look: 'stone', call: 'solid', colour: [0.5, 0.5, 0.5] },
    { name: 'slate', look: 'slate', call: 'relief', colour: [0.2, 0.2, 0.3] },
  ],
} as unknown as Looks
const side = (item: string, clips: Sidecar['clips'], more: Partial<Sidecar> = {}): Sidecar => ({ item, kind: 'test', keys: {}, materials: ['stone', 'slate'], clips, spawns: [], grows: [], wears: [], guns: null, ...more })
function still({ card = false } = {}) {
  const it = fixture({ skinned: false, card })
  for (const mesh of it.gltf.meshes) {
    delete mesh.weights
    delete mesh.extras
    for (const p of mesh.primitives) delete p.targets
  }
  return it
}
const FILES: Record<string, unknown> = {
  'crate-glb': { bytes: glbOf(still()) },
  'crate-item': side('crate', { things: [] }),
  'lamp-glb': { bytes: glbOf(still()) },
  'lamp-item': side('lamp', { things: [] }, { spawns: [{ effect: 'lamp/flame', at: [0, 0.5, 0], dir: [0, 1, 0] }] }),
  'fan-glb': { bytes: glbOf(fixture()) },
  'fan-item': side('fan', { things: [{ thing: 'fan', kind: 'fan', clips: { spin: { about: 'turns', how: 'bones', start: 'on', loop: true, seconds: 1 / 3, animation: 'fan spin' } } }] }),
  'juniper-glb': { bytes: glbOf(still({ card: true })) },
  'juniper-item': side('juniper', { things: [] }),
  'mill-glb': { bytes: glbOf(fixture({ card: true })) },
  'mill-item': side('mill', { things: [{ thing: 'mill', kind: 'mill', clips: { spin: { about: 'turns', how: 'bones', start: 'on', loop: true, seconds: 1 / 3, animation: 'fan spin' } } }] }),
}

async function page() {
  const scene = new THREE.Scene()
  const materials = { solid: new THREE.MeshBasicMaterial(), relief: new THREE.MeshBasicMaterial() } as Record<string, THREE.Material>
  const surfaced: { call: string; surface: { uniforms: Record<string, { value: unknown }>; fragment: Record<string, string> } }[] = []
  let looks: Looks | undefined
  const world: Record<string, any> = { item3d: { items: { crate: { glb: 'crate-glb', file: 'crate-item' }, lamp: { glb: 'lamp-glb', file: 'lamp-item' }, fan: { glb: 'fan-glb', file: 'fan-item' }, juniper: { glb: 'juniper-glb', file: 'juniper-item' }, mill: { glb: 'mill-glb', file: 'mill-item' } } } }
  const plugins = {
    wire: { rows: [], scene: { plugins: ['loader', 'supershader3d', 'item3d', 'lod3d', 'render3d'], prefabs: { engine: { dt: 1 / 60 } }, world } },
    render3d: { THREE, scene },
    loader: { load: async (name: string) => FILES[name], get: (name: string) => FILES[name], ready: (name: string) => name in FILES, onWritten: () => {} },
    supershader3d: {
      looks: () => looks,
      material: (call: string) => materials[call],
      surfaced: (call: string, surface: (typeof surfaced)[number]['surface']) => { surfaced.push({ call, surface }); return new THREE.MeshBasicMaterial() },
      idOf: (name: string) => looks!.materials.findIndex(m => m.name === name),
    },
  } as unknown as Plugins
  const me = item3d()
  plugins.item3d = me
  const tick = async () => { await new Promise(r => setTimeout(r, 0)); me.tick(plugins) }
  await tick()
  const before = plugins
  looks = LOOKS
  await tick()
  return { plugins: before, scene, world, surfaced, me, tick }
}

const layer = (rows: string[]) => ({ on: ['land'], rows: Object.fromEntries(rows.map(r => [r, {}])), cell: 10, seed: 1, density: 1, size: [1, 0] }) as Layer
const made = (plugins: Plugins, rows: string[], hollows?: number): Made => ({ name: 'yard', layer: layer(rows), rings: [50, 200], plugins, slots: [2, 2], ...(hollows !== undefined && { hollows }) })
const thing = (row: string, x: number, more: Partial<Thing> = {}): Thing => ({ row, at: [x, 1, 0], normal: [0, 1, 0], size: 1, spin: 0, tint: 1, sink: 0, surface: 'land', u: x, v: 0, ...more })
const instanced = (scene: THREE.Scene) => scene.children.filter((o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh)
const { item } = behaviors()
const draw = (look: Numbers, m: Made) => item.draw(look, m)
// the lowest world y of an instanced mesh's copy in a slot
function lowest(m: THREE.InstancedMesh, slot: number) {
  const matrix = new THREE.Matrix4().fromArray(m.instanceMatrix.array, slot * 16)
  const a = m.geometry.getAttribute('position')
  let low = Infinity
  for (let v = 0; v < a.count; v++) low = Math.min(low, new THREE.Vector3().fromBufferAttribute(a, v).applyMatrix4(matrix).y)
  return low
}

test('the item word checks its numbers against lod3d\'s rings and draws as many shells as it gives', () => {
  const world = { item3d: { items: {} } }
  expect(() => item.check({}, [50, 200], 'w', world)).not.toThrow()
  expect(item.shells({})).toBe(1)
  expect(item.shells({ shells: 2 })).toBe(2)
  expect(() => item.check({ shells: 3 }, [50, 200], 'w', world)).toThrow('w shells 3 is not a whole number of up to 2 rings')
  expect(() => item.check({ shadow: -1 }, [50], 'w', world)).toThrow('w shadow -1 is not metres from 0')
  expect(() => item.check({ item: 'crate' } as Numbers, [50], 'w', world)).toThrow('w has item, and an item\'s numbers are shells, shadow and card')
  expect(() => item.check({ shells: 2, card: 2 }, [50, 200], 'w', world)).toThrow('w card 2 is not a shell it draws, a whole number from 0 to 1')
  expect(() => item.check({}, [50], 'w', {})).toThrow('w draws items of item3d, and the scene gives no world.item3d.items')
})

test('a row that is no item throws naming the layer and the row; nothing is drawn until every row\'s item is made', async () => {
  const p = await page()
  expect(() => draw({}, made(p.plugins, ['crate', 'anvil']))).toThrow('lod3d layer yard draws its row anvil as an item, and world.item3d.items has no item anvil: its items are crate, lamp, fan')
  const bare = { ...p.plugins, item3d: undefined } as unknown as Plugins
  expect(() => draw({}, made(bare, ['crate']))).toThrow('lod3d layer yard draws items through item3d, which this scene does not list')
  const fresh = item3d()
  const early = { ...p.plugins, item3d: fresh } as unknown as Plugins
  await new Promise(r => setTimeout(r, 0))
  fresh.tick(early)
  expect(draw({}, made(early, ['crate']))).toBeUndefined()
})

test('a still item is drawn instanced, a mesh a call and shell, in supershader3d\'s materials, on its foot, off the scene until shown', async () => {
  const p = await page()
  const d = draw({ shells: 2, shadow: 60 }, made(p.plugins, ['crate']))!
  d.arrive([thing('crate', 0), thing('crate', 3)], 0)
  d.arrive([thing('crate', 100)], 1)
  d.frame([])
  expect(instanced(p.scene)).toEqual([])
  d.show()
  const meshes = instanced(p.scene)
  expect(meshes.map(m => [m.name, m.count, m.castShadow])).toEqual([
    ['lod3d yard crate solid', 2, true], ['lod3d yard crate relief', 2, true],
    ['lod3d yard crate solid', 1, true], ['lod3d yard crate relief', 1, true],
  ])
  expect(meshes[0].material).toBe(p.plugins.supershader3d.material('solid'))
  expect(meshes[1].material).toBe(p.plugins.supershader3d.material('relief'))
  // the geometry is item3d's own parts, shared, never copied
  expect(meshes[0].geometry).toBe(p.me.parts('crate')[0].geometry)
  // every copy stands with its lowest point on the surface at its foot, y = 1
  const low = Math.min(lowest(meshes[0], 1), lowest(meshes[1], 1))
  expect(low).toBeCloseTo(1, 6)
  expect(new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(meshes[0].instanceMatrix.array, 16)).x).toBeCloseTo(3, 6)
  const tight = await page()
  const t = draw({ shells: 2, shadow: 40 }, made(tight.plugins, ['crate']))!
  t.show()
  expect(instanced(tight.scene).map(m => m.castShadow)).toEqual([true, true, false, false])
})

test('from its card shell out a row is drawn as its item\'s LOD card, instanced even for an item that moves; an item with no card throws', async () => {
  const p = await page()
  const d = draw({ shells: 2, card: 1 }, made(p.plugins, ['juniper', 'mill']))!
  d.show()
  d.arrive([thing('juniper', 0), thing('mill', 1)], 0)
  d.arrive([thing('juniper', 100), thing('mill', 120)], 1)
  d.frame([])
  const meshes = instanced(p.scene).filter(m => m.count)
  const card = p.me.card('juniper')[0].geometry, mill = p.me.card('mill')[0].geometry
  expect(meshes.map(m => m.geometry === card ? 'juniper card' : m.geometry === mill ? 'mill card' : m.name)).toEqual(['lod3d yard juniper solid', 'lod3d yard juniper relief', 'juniper card', 'mill card'])
  // the near mill is its own copy, its clip playing; the far one only its card
  expect(p.scene.children.filter(o => o.name === 'lod3d yard mill').length).toBe(1)
  const q = await page()
  expect(() => draw({ shells: 2, card: 1 }, made(q.plugins, ['crate']))).toThrow('item3d: the item crate has no LOD card: give it "lod": true in the items sheet and bake it again')
})

test('size, spin and sink stand a copy as lod3d placed it', async () => {
  const p = await page()
  const d = draw({}, made(p.plugins, ['crate']))!
  d.show()
  d.arrive([thing('crate', 0, { size: 2, spin: Math.PI / 2, sink: 0.5 })], 0)
  const [m] = instanced(p.scene)
  const matrix = new THREE.Matrix4().fromArray(m.instanceMatrix.array, 0)
  const pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
  matrix.decompose(pos, q, s)
  expect(s.toArray().map(v => +v.toFixed(6))).toEqual([2, 2, 2])
  expect(new THREE.Euler().setFromQuaternion(q).y).toBeCloseTo(Math.PI / 2, 6)
  // half its height pushed into the ground
  const parts = p.me.parts('crate')
  const box = new THREE.Box3()
  for (const part of parts) { part.geometry.computeBoundingBox(); box.union(part.geometry.boundingBox!) }
  const rise = box.max.y - box.min.y
  expect(Math.min(...instanced(p.scene).slice(0, 2).map(x => lowest(x, 0)))).toBeCloseTo(1 - 0.5 * rise * 2, 6)
})

test('leaving keeps a shell packed, and a shell full to its capacity grows keeping every copy', async () => {
  const p = await page()
  const d = draw({}, made(p.plugins, ['crate']))!
  d.show()
  const a = d.arrive([thing('crate', 0), thing('crate', 1)], 0)
  d.arrive([thing('crate', 2)], 0)
  const before = instanced(p.scene)[0]
  expect(before.instanceMatrix.count).toBe(4)
  d.leave(a)
  d.frame([])
  const [m] = instanced(p.scene)
  expect(m.count).toBe(1)
  expect(new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(m.instanceMatrix.array, 0)).x).toBeCloseTo(2, 6)
  d.arrive(Array.from({ length: 4 }, (_, k) => thing('crate', 10 + k)), 0)
  d.frame([])
  const grown = instanced(p.scene)
  expect(grown.length).toBe(2)
  expect(grown[0]).not.toBe(before)
  expect([grown[0].count, grown[0].instanceMatrix.count]).toEqual([5, 8])
  expect(new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(grown[0].instanceMatrix.array, 4 * 16)).x).toBeCloseTo(13, 6)
  expect(before.parent).toBeNull()
})

test('a moving item is a copy mesh() makes for each instance, its clip playing, on the scene with its tile and hidden in a hollow', async () => {
  const p = await page()
  const d = draw({}, made(p.plugins, ['fan']))!
  const drawn = d.arrive([thing('fan', 0), thing('fan', 5)], 0)
  const copies = () => p.scene.children.filter(o => o.name === 'lod3d yard fan')
  expect(copies()).toEqual([])
  d.show()
  const [a, b] = copies()
  expect([a, b].map(o => (o as THREE.SkinnedMesh).isSkinnedMesh)).toEqual([true, true])
  expect(b.position.x).toBeCloseTo(5, 6)
  // the spin plays on it as item3d ticks
  const bone = (a as THREE.SkinnedMesh).skeleton.bones[1]
  const turn = bone.quaternion.clone()
  await p.tick()
  expect(bone.quaternion.equals(turn)).toBe(false)
  d.frame([{ at: [5, 1, 0], rot: [0, 0, 0, 1], half: [1, 1, 1] }])
  expect([a.visible, b.visible]).toEqual([true, false])
  d.leave(drawn)
  expect(copies()).toEqual([])
})

test('a still copy of an item that burns is handed to item3d as carried, its flame where the copy stands, and let go when it leaves', async () => {
  const p = await page()
  const d = draw({}, made(p.plugins, ['lamp']))!
  d.show()
  const drawn = d.arrive([thing('lamp', 4)], 0)
  expect(p.me.sources()).toEqual([])
  d.frame([])
  const [s] = p.me.sources()
  expect([s.effect, s.on, s.of]).toEqual(['lamp/flame', 'item', 'lamp'])
  const [m] = instanced(p.scene)
  const at = new THREE.Vector3(0, 0.5, 0).applyMatrix4(new THREE.Matrix4().fromArray(m.instanceMatrix.array, 0))
  expect(s.at.map(v => +v.toFixed(6))).toEqual(at.toArray().map(v => +v.toFixed(6)))
  d.leave(drawn)
  d.frame([])
  expect(p.me.sources()).toEqual([])
})

test('hollows reach every material made, as many boxes as were handed, each the inverse of its box', async () => {
  const p = await page()
  const d = draw({}, made(p.plugins, ['crate'], 2))!
  d.frame([{ at: [1, 2, 3], rot: [0, 0, 0, 1], half: [2, 2, 2] }])
  expect(p.surfaced.map(s => s.call)).toEqual(['solid', 'relief'])
  const box = new THREE.Matrix4().compose(new THREE.Vector3(1, 2, 3), new THREE.Quaternion(), new THREE.Vector3(2, 2, 2)).invert()
  for (const { surface } of p.surfaced) {
    const u = surface.uniforms as { inHollow: { value: THREE.Matrix4[] }; inHollows: { value: number } }
    expect(u.inHollows.value).toBe(1)
    expect(u.inHollow.value.length).toBe(2)
    expect(u.inHollow.value[0].equals(box)).toBe(true)
    expect(surface.fragment.clipping_planes_fragment).toContain('discard')
  }
})

test('a Drawing is stale once a row\'s entry of world.item3d.items differs; dispose takes everything off the scene', async () => {
  const p = await page()
  const d = draw({}, made(p.plugins, ['crate', 'fan']))!
  d.show()
  d.arrive([thing('crate', 0), thing('fan', 1)], 0)
  expect(d.stale()).toBe(false)
  p.world.item3d.items.lamp = { glb: 'lamp-glb', file: 'crate-item' }
  expect(d.stale()).toBe(false)
  p.world.item3d.items.crate.glb = 'lamp-glb'
  expect(d.stale()).toBe(true)
  d.dispose()
  expect(p.scene.children).toEqual([])
})
