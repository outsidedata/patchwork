// The browser half of ragdoll3d, handed a scene of its own whose `world.ragdoll3d` the test edits as
// a dev page's panel does, in place. The scene names no mods, so a frame whose numbers pass their check throws
// that it names no `model`; a frame whose numbers were checked again and are out of shape throws
// naming the number. Which of the two a frame throws says whether the numbers were checked again.
import { expect, test } from 'vitest'
import * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { PHYSICS } from './ragdoll3d.sim.ts'
import type { Numbers } from './ragdoll3d.plugin.ts'
import { ragdoll3d } from './ragdoll3d.plugin.ts'

const NUMBERS: Numbers = {
  kinds: ['dummy'],
  bones: {
    hips: 'Hips', spine: 'Spine2', head: 'Head', armL: 'LeftArm', forearmL: 'LeftForeArm', handL: 'LeftHand',
    armR: 'RightArm', forearmR: 'RightForeArm', handR: 'RightHand', uplegL: 'LeftUpLeg', legL: 'LeftLeg', footL: 'LeftFoot',
    uplegR: 'RightUpLeg', legR: 'RightLeg', footR: 'RightFoot',
  },
  damp: 0.98, iter: 6, sweeps: 30, radius: 0.06, vmax: 0.5, friction: 0.4, spread: 0.3,
  limits: { elbow: [0, 160], knee: [0, 160], spine: [0, 60], hip: [0, 150], shoulder: [0, 170] },
  still: 0.001, calm: 30, settle: 4,
}
const NO_MODEL = 'ragdoll3d lays its bodies on the model a mod hands it, and the scene names none in world.ragdoll3d.mods.model'

function page() {
  const world: Record<string, any> = { ragdoll3d: structuredClone(NUMBERS) }
  const plugins = { wire: { rows: [], scene: { world, plugins: ['ragdoll3d'], prefabs: { engine: { dt: 1 / 60 } } } } } as unknown as Plugins
  const me = ragdoll3d()
  return { world, tick: () => me.tick(plugins) }
}

test('world.ragdoll3d is checked again when it changes in place deep inside it, as a dev page\'s panel changes it, and a fresh copy is checked as it stands', () => {
  const { world, tick } = page()
  expect(tick).toThrow(NO_MODEL)
  expect(tick).toThrow(NO_MODEL)
  // The same object, a limit deep inside it made out of shape: the next frame throws naming it.
  world.ragdoll3d.limits.knee[1] = 200
  expect(tick).toThrow('ragdoll3d limits.knee must be [least, most] degrees, 0 ≤ least ≤ most ≤ 180')
  world.ragdoll3d.limits.knee[1] = 160
  expect(tick).toThrow(NO_MODEL)
  // A fresh copy of the same numbers passes; one of it made out of shape in place throws.
  world.ragdoll3d = structuredClone(world.ragdoll3d)
  expect(tick).toThrow(NO_MODEL)
  world.ragdoll3d.bones.head = ''
  expect(tick).toThrow('ragdoll3d bones gives no suffix for head')
})

test('in the physics mode, a limp body\'s skinned meshes stop being culled and each says where it is in userData.bounds, every vertex inside, as the body is thrown', () => {
  // A rig of the bones the physics mode turns, each a bone row's body where it stands, and a skin of a vertex a
  // tenth of a metre off each bone.
  const at: Record<string, [number, number, number]> = {
    Hips: [0, 1, 0], Head: [0, 1.6, 0], LeftArm: [0.2, 1.4, 0], LeftForeArm: [0.45, 1.4, 0], LeftHand: [0.7, 1.4, 0],
    RightArm: [-0.2, 1.4, 0], RightForeArm: [-0.45, 1.4, 0], RightHand: [-0.7, 1.4, 0], LeftUpLeg: [0.1, 0.9, 0],
    LeftLeg: [0.1, 0.5, 0], LeftFoot: [0.1, 0.1, 0], RightUpLeg: [-0.1, 0.9, 0], RightLeg: [-0.1, 0.5, 0], RightFoot: [-0.1, 0.1, 0],
  }
  const parentOf: Record<string, string> = Object.fromEntries(PHYSICS.joints.map(j => [PHYSICS.bones[j.child].model, PHYSICS.bones[j.parent].model]))
  const scene = new THREE.Scene(), model = new THREE.Group()
  scene.add(model)
  const bones = new Map<string, THREE.Bone>()
  for (const name of Object.keys(at)) { const b = new THREE.Bone(); b.name = name; bones.set(name, b) }
  for (const [name, b] of bones) {
    const up = parentOf[name]
    const p = up ? at[up] : [0, 0, 0]
    b.position.set(at[name][0] - p[0], at[name][1] - p[1], at[name][2] - p[2])
    ;(up ? bones.get(up)! : model).add(b)
  }
  const list = [...bones.values()]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(b => [at[b.name][0], at[b.name][1], at[b.name][2] + 0.1]), 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(list.flatMap((_, k) => [k, 0, 0, 0]), 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(list.flatMap(() => [1, 0, 0, 0]), 4))
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial())
  model.add(mesh)
  model.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(list))
  const rows: { id: number; kind: string; data: Record<string, any> }[] = [{ id: 1, kind: 'dummy', data: { limp: true, ragdoll: {} } }]
  let id = 100
  for (const [name, b] of Object.entries(PHYSICS.bones)) {
    rows[0].data.ragdoll[name] = ++id
    rows.push({ id, kind: 'bone', data: { pos: [...at[b.model]], rot: [0, 0, 0, 1] } })
  }
  const world = { ragdoll3d: { kinds: ['dummy'], physics: true } }
  const plugins = {
    wire: { rows, scene: { world, plugins: ['anim', 'ragdoll3d'], prefabs: { engine: { dt: 1 / 60 } } } },
    anim: { model: (row: number) => (row === 1 ? model : undefined) },
    render3d: { THREE, scene },
  } as unknown as Plugins
  const me = ragdoll3d()
  // every vertex where three draws it (the renderer brings the scene's matrices up to date first) inside the sphere
  const inside = () => {
    const bounds = mesh.userData.bounds as THREE.Sphere, v = new THREE.Vector3()
    scene.updateMatrixWorld()
    mesh.skeleton.update()
    for (let i = 0; i < list.length; i++) {
      mesh.applyBoneTransform(i, v.fromBufferAttribute(g.getAttribute('position'), i)).applyMatrix4(mesh.matrixWorld)
      expect(bounds.containsPoint(v)).toBe(true)
    }
    return bounds
  }
  me.tick(plugins)
  me.afterTick(plugins)
  expect(mesh.frustumCulled).toBe(false)
  expect(inside().center.x).toBeCloseTo(0, 6)
  // the body thrown four metres off and the torso turned on its side, the left arm swung up
  const torso = rows.find(r => r.id === rows[0].data.ragdoll.torso)!
  torso.data.pos = [4, 0.3, 0]
  torso.data.rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2).toArray()
  rows.find(r => r.id === rows[0].data.ragdoll.armL)!.data.rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1).toArray()
  me.tick(plugins)
  me.afterTick(plugins)
  expect(inside().center.x).toBeGreaterThan(3)
  // taken out of the scene, it is forgotten: thrown again, its sphere stays where it was
  scene.remove(model)
  const was = (mesh.userData.bounds as THREE.Sphere).clone()
  torso.data.pos = [-6, 0.3, 0]
  me.tick(plugins)
  me.afterTick(plugins)
  expect(mesh.userData.bounds).toEqual(was)
})
