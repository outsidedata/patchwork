// The page half of dismember3d, handed a body of a kind it draws: a model of two bones, hips and a head over it,
// and a skin of a triangle on each, as anim hands it. The test reads where each labelled mesh says it is.
import { expect, test } from 'vitest'
import * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { dismember3d } from './dismember3d.plugin.ts'

test('a labelled mesh is never culled and says where it is in userData.bounds each afterTick, every vertex inside as the body crawls, and a model out of its scene is forgotten', () => {
  const scene = new THREE.Scene(), model = new THREE.Group()
  scene.add(model)
  const hips = new THREE.Bone(), head = new THREE.Bone()
  hips.name = 'mixamorigHips'
  head.name = 'mixamorigHead'
  hips.position.set(0, 1, 0)
  head.position.set(0, 0.6, 0)
  hips.add(head)
  model.add(hips)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 1, 0.1, 0.2, 1, 0.1, 0, 1.2, 0.1, -0.1, 1.6, 0.1, 0.1, 1.6, 0.1, 0, 1.8, 0.1], 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(6).fill([1, 0, 0, 0]).flat(), 4))
  g.setIndex([0, 1, 2, 3, 4, 5])
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial())
  model.add(mesh)
  model.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton([hips, head]))
  const plugins = {
    wire: { rows: [{ id: 1, kind: 'farmer', data: {} }], scene: { world: { dismember3d: { kinds: { farmer: {} } } }, plugins: ['anim', 'dismember3d'] } },
    anim: { model: (id: number) => (id === 1 ? model : undefined) },
    render3d: { THREE, scene },
  } as unknown as Plugins
  const me = dismember3d()
  // every vertex where three draws it (the renderer brings the scene's matrices up to date first) inside the sphere
  const inside = () => {
    const bounds = mesh.userData.bounds as THREE.Sphere, v = new THREE.Vector3()
    scene.updateMatrixWorld()
    mesh.skeleton.update()
    for (let i = 0; i < 6; i++) {
      mesh.applyBoneTransform(i, v.fromBufferAttribute(g.getAttribute('position'), i)).applyMatrix4(mesh.matrixWorld)
      expect(bounds.containsPoint(v)).toBe(true)
    }
    return bounds
  }
  me.tick(plugins)
  me.afterTick(plugins)
  expect(mesh.frustumCulled).toBe(false)
  // the bones 0.6 apart, grown by the farthest corner, 0.224 from the hips
  expect(inside().radius).toBeCloseTo(0.3 + Math.hypot(0.2, 0.1), 6)
  // the body crawls three metres off, lying down, its head turned
  model.position.set(3, 0, 0)
  hips.rotation.x = -Math.PI / 2
  head.rotation.y = 1
  me.afterTick(plugins)
  expect(inside().center.x).toBeCloseTo(3, 6)
  // taken out of its scene, forgotten: moved again, its sphere stays where it was
  scene.remove(model)
  const was = (mesh.userData.bounds as THREE.Sphere).clone()
  model.position.set(-5, 0, 0)
  me.afterTick(plugins)
  expect(mesh.userData.bounds).toEqual(was)
})
