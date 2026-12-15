// clothing3d: every piece every body wears is one SkinnedMesh in the looks' materials. Two bodies of the same
// two-bone skeleton wear a garment whose glb binds it scaled and moved; the one mesh holds both bodies' cloth,
// one group for the solid call, and each vertex lands where three puts the garment bound to that body's own
// bones; a hidden body's cloth is drawn nowhere; a list that changes builds the mesh again; and it waits
// for the looks and the models, and throws on a material the scene does not name.
import { beforeAll, expect, test } from 'vitest'
import * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row, Scene } from '#engine/engine.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { clothing3d } from './clothing3d.plugin.ts'

// A skeleton of two bones, hips and a spine a metre over it, under a root.
function skeleton() {
  const hips = new THREE.Bone(); hips.name = 'hips'
  const spine = new THREE.Bone(); spine.name = 'spine'; spine.position.set(0, 1, 0)
  hips.add(spine)
  return { hips, spine }
}

// A body: its root at `at`, its bones.
function body(at: [number, number, number]) {
  const root = new THREE.Group()
  root.position.set(...at)
  const { hips, spine } = skeleton()
  root.add(hips)
  return { root, hips, spine }
}

// The garment's glb as the loader hands it: a skinned mesh of four vertices, two on each bone, its own
// bones, bound by a matrix that scales and moves it, its material named `Cloth`.
function garment() {
  const scene = new THREE.Group()
  const { hips, spine } = skeleton()
  scene.add(hips)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 2, 0, 1, 2, 0], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4))
  g.setIndex([0, 1, 2, 2, 1, 3])
  const material = new THREE.MeshStandardMaterial({ name: 'Cloth' })
  const mesh = new THREE.SkinnedMesh(g, material)
  scene.add(mesh)
  scene.updateMatrixWorld(true)
  const bind = new THREE.Matrix4().compose(new THREE.Vector3(0, 0.1, 0), new THREE.Quaternion(), new THREE.Vector3(0.5, 0.5, 0.5))
  const sk = new THREE.Skeleton([hips, spine])
  mesh.bind(sk, bind)
  return { scene, mesh }
}

const solid = new THREE.MeshPhysicalMaterial()
const world = {
  clothing3d: {
    models: { coat: { Cloth: { look: 'wool', uvScale: 2 } } },
    mods: { bodies: ['anim'], looks: 'supershader3d' },
  },
}
const scene: Scene = { world, plugins: ['anim', 'supershader3d', 'clothing3d', 'render3d'], prefabs: {}, actors: [] } as unknown as Scene

beforeAll(() => prepare({}, [], world))

// The page's plugins: anim's bodies by row id, supershader3d's looks file once `landed`, the loader's models.
function page() {
  const roots = new Map<number, THREE.Object3D>()
  const rows: Row[] = []
  const models = new Map<string, { scene: THREE.Object3D }>()
  const three = new THREE.Scene()
  const state = { landed: true, asked: [] as string[] }
  const plugins = {
    wire: { scene, rows },
    anim: { model: (id: number) => roots.get(id) },
    supershader3d: {
      idOf: (name: string) => (state.landed && name === 'wool' ? 3 : undefined),
      callOf: (name: string) => (state.landed && name === 'wool' ? 'solid' : undefined),
      material: (call: string) => (state.landed && call === 'solid' ? solid : undefined),
    },
    loader: {
      ready: (name: string) => models.has(name),
      load: (name: string) => { state.asked.push(name); return new Promise(() => {}) },
      model: (name: string) => models.get(name),
    },
    render3d: { THREE, scene: three },
  } as unknown as Plugins
  return { plugins, roots, rows, models, three, state }
}

const row = (id: number, clothing: string[]): Row => ({ id, kind: 'person', data: { clothing } }) as unknown as Row

// Where three puts a vertex of the garment bound to a body's own bones, as clothing3d bound it before.
function reference(g: ReturnType<typeof garment>, b: ReturnType<typeof body>, v: number) {
  const copy = new THREE.SkinnedMesh(g.mesh.geometry, g.mesh.material)
  b.root.add(copy)
  copy.bind(new THREE.Skeleton([b.hips, b.spine], g.mesh.skeleton.boneInverses), g.mesh.bindMatrix)
  b.root.updateMatrixWorld(true)
  copy.skeleton.update()
  const p = copy.applyBoneTransform(v, new THREE.Vector3().fromBufferAttribute(g.mesh.geometry.getAttribute('position'), v)).applyMatrix4(copy.matrixWorld)
  copy.removeFromParent()
  return p
}

// Where the one mesh puts its vertex `v`.
function drawn(mesh: THREE.SkinnedMesh, v: number) {
  mesh.skeleton.update()
  return mesh.applyBoneTransform(v, new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), v))
}

test('two bodies\' garments are one mesh, one group, each vertex where three puts it on its own body', () => {
  const { plugins, roots, rows, models, three } = page()
  const g = garment()
  models.set('coat', g)
  const a = body([0, 0, 0]), b = body([5, 0, 2])
  three.add(a.root, b.root)
  roots.set(1, a.root); roots.set(2, b.root)
  rows.push(row(1, ['coat']), row(2, ['coat']))
  const c = clothing3d()
  c.tick(plugins)
  const meshes = three.children.filter(o => (o as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[]
  expect(meshes.length).toBe(1)
  const mesh = c.mesh()!
  expect(meshes[0]).toBe(mesh)
  expect(mesh.geometry.getAttribute('position').count).toBe(8)
  expect(mesh.geometry.groups).toEqual([{ start: 0, count: 12, materialIndex: 0 }])
  expect(mesh.material).toEqual([solid])
  expect(mesh.skeleton.bones).toEqual([a.hips, a.spine, b.hips, b.spine])
  expect([...mesh.geometry.getAttribute('lookId').array]).toEqual(new Array(8).fill(3))
  expect([...mesh.geometry.getAttribute('lookInfo').array].slice(0, 3)).toEqual([3, 1, 0])
  expect([...mesh.geometry.getAttribute('lookInfo').array].slice(12, 15)).toEqual([3, 2, 0])
  expect([...mesh.geometry.getAttribute('uv').array].slice(4, 8)).toEqual([0, 2, 2, 2])

  // each body posed its own way: its spine bent, and the second turned about its hips
  a.spine.rotation.z = 0.7
  b.hips.rotation.y = 1.2
  b.spine.position.y = 1.3
  three.updateMatrixWorld(true)
  for (let v = 0; v < 4; v++) {
    expect(drawn(mesh, v).distanceTo(reference(g, a, v))).toBeLessThan(1e-5)
    expect(drawn(mesh, v + 4).distanceTo(reference(g, b, v))).toBeLessThan(1e-5)
  }
  // where the clothes are: every vertex of both bodies inside the mesh's sphere
  c.afterTick(plugins)
  const bounds = mesh.userData.bounds as THREE.Sphere
  for (let v = 0; v < 8; v++) expect(bounds.containsPoint(drawn(mesh, v))).toBe(true)
  expect(bounds.radius).toBeLessThan(5)
})

test('a hidden body\'s cloth is drawn nowhere, and shown again when it is', () => {
  const { plugins, roots, rows, models, three } = page()
  models.set('coat', garment())
  const a = body([0, 0, 0]), b = body([5, 0, 2])
  three.add(a.root, b.root)
  roots.set(1, a.root); roots.set(2, b.root)
  rows.push(row(1, ['coat']), row(2, ['coat']))
  const c = clothing3d()
  c.tick(plugins)
  b.root.visible = false
  c.tick(plugins)
  three.updateMatrixWorld(true)
  const mesh = c.mesh()!
  // the matrices the GPU is handed: the second body's run, bones 2 and 3, nothing; the first's as three made them
  const run = (k: number) => [...mesh.skeleton.boneMatrices.slice(k * 16, k * 16 + 16)]
  mesh.skeleton.update()
  expect(run(2)).toEqual(new Array(16).fill(0))
  expect(run(3)).toEqual(new Array(16).fill(0))
  expect(run(0)).toEqual(new THREE.Matrix4().multiplyMatrices(a.hips.matrixWorld, mesh.skeleton.boneInverses[0]).toArray())
  // the sphere round the first body alone, the hidden one five metres off outside it; none with neither shown
  c.afterTick(plugins)
  const bounds = mesh.userData.bounds as THREE.Sphere
  for (let v = 0; v < 4; v++) expect(bounds.containsPoint(drawn(mesh, v))).toBe(true)
  expect(bounds.containsPoint(b.hips.getWorldPosition(new THREE.Vector3()))).toBe(false)
  a.root.visible = false
  c.tick(plugins)
  c.afterTick(plugins)
  expect(bounds.isEmpty()).toBe(true)
  a.root.visible = true
  b.root.visible = true
  c.tick(plugins)
  mesh.skeleton.update()
  expect(run(2)).toEqual(new THREE.Matrix4().multiplyMatrices(b.hips.matrixWorld, mesh.skeleton.boneInverses[2]).toArray())
})

test('a list that changes, or a body that goes, builds the mesh again of what is worn', () => {
  const { plugins, roots, rows, models, three } = page()
  models.set('coat', garment())
  const a = body([0, 0, 0]), b = body([5, 0, 2])
  three.add(a.root, b.root)
  roots.set(1, a.root); roots.set(2, b.root)
  rows.push(row(1, ['coat']), row(2, ['coat']))
  const c = clothing3d()
  c.tick(plugins)
  const first = c.mesh()!
  c.tick(plugins)
  expect(c.mesh()).toBe(first)
  rows[0].data.clothing = []
  c.tick(plugins)
  expect(first.parent).toBeNull()
  expect(c.mesh()!.skeleton.bones).toEqual([b.hips, b.spine])
  roots.delete(2)
  c.tick(plugins)
  expect(c.mesh()).toBeUndefined()
  expect(three.children.filter(o => o.name === 'clothing3d')).toEqual([])
})

test('it waits for the looks and the models, asking the loader once, and close takes the mesh out', () => {
  const { plugins, roots, rows, models, three, state } = page()
  const a = body([0, 0, 0])
  three.add(a.root)
  roots.set(1, a.root)
  rows.push(row(1, ['coat']))
  state.landed = false
  const c = clothing3d()
  c.tick(plugins)
  c.tick(plugins)
  expect(c.mesh()).toBeUndefined()
  models.set('coat', garment())
  c.tick(plugins)
  expect(c.mesh()).toBeUndefined()
  state.landed = true
  c.tick(plugins)
  expect(c.mesh()).toBeDefined()
  c.close()
  expect(c.mesh()).toBeUndefined()
  expect(three.children.filter(o => o.name === 'clothing3d')).toEqual([])
})

test('a garment material the scene does not name throws, naming the model and the material', () => {
  const { plugins, roots, rows, models, three } = page()
  const g = garment()
  ;(g.mesh.material as THREE.Material).name = 'Lining'
  models.set('coat', g)
  const a = body([0, 0, 0])
  three.add(a.root)
  roots.set(1, a.root)
  rows.push(row(1, ['coat']))
  expect(() => clothing3d().tick(plugins)).toThrow('coat\'s material Lining has no entry in world.clothing3d.models.coat; it has Cloth')
})
