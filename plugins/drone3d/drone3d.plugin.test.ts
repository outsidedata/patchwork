// drone3d's page half, on a three.js scene and rows this test writes, its drones drawn by item3d's mod: the model stands
// with its middle where the drone is and turned as it is, the camera at its lens, and another name is another model. A drone with a
// gimbal is seen through that, and its drawn gimbal turns with the view. A plane is seen from its lens and never drawn.
import { expect, test } from 'vitest'
import * as THREE from 'three'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { drone3d } from './drone3d.plugin.ts'

test('the drone is drawn where it is, the camera at its lens tilted up from its nose, and a new name draws the new one', async () => {
  const camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene()
  const me = drone3d()
  const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.4, 1.1, 0.8, 'YXZ'))
  const row = { id: 7, kind: 'player', data: { drone: 'racer', pos: [3, 20, -5], rot: rot.toArray() } }
  const world = { drone3d: { mods: { items: 'item3d' }, drones: {
    racer: { camera: 30, cg: [0, 0.03, 0], eye: [0, 0.04, -0.08] }, whoop: { camera: 20, cg: [0, 0.01, 0], eye: [0, 0.03, -0.02] },
  } } }
  await prepare({}, [], world)
  const item3d = { ready: () => true, mesh: (item: string) => Object.assign(new THREE.Object3D(), { name: item }) }
  const frame = () => me.tick({ wire: { rows: [row], scene: { world } }, item3d, render3d: { scene, camera, claimed: () => undefined } } as never)
  const close = (got: THREE.Vector3, want: number[]) => got.toArray().forEach((g, i) => expect(g).toBeCloseTo(want[i], 9))
  me.follow(7)
  frame()
  expect(scene.children.map(o => o.name)).toEqual(['racer'])
  scene.updateMatrixWorld()
  close(scene.children[0].localToWorld(new THREE.Vector3(0, 0.03, 0)), [3, 20, -5])
  close(scene.children[0].worldToLocal(camera.position.clone()), [0, 0.04, -0.08])
  // In the drone's own body: its nose is −Z, and the picture is 30° above it with the drone's right as its right.
  const inBody = (v: THREE.Vector3) => v.applyQuaternion(camera.quaternion).applyQuaternion(rot.clone().invert())
  close(inBody(new THREE.Vector3(0, 0, -1)), [0, 0.5, -Math.sqrt(3) / 2])
  close(inBody(new THREE.Vector3(1, 0, 0)), [1, 0, 0])
  row.data.drone = 'whoop'
  frame()
  expect(scene.children.map(o => o.name)).toEqual(['whoop'])
})

test('a drone with a gimbal is seen through its lens, the horizon level however the drone leans, and its drawn camera turned the same way', async () => {
  const camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene()
  const bones = Array.from({ length: 4 }, () => new THREE.Bone())
  bones.slice(1).forEach((b, i) => bones[i].add(b))
  const drone = new THREE.SkinnedMesh()
  drone.add(bones[0])
  drone.bind(new THREE.Skeleton(bones))
  // The kit's own joints: the pan about its top, the roll about its nose and the tilt about its right.
  const joints = [{ bone: 'pan', joint: 1, axis: [0, 1, 0] }, { bone: 'roll', joint: 2, axis: [0, 0, -1] }, { bone: 'tilt', joint: 3, axis: [1, 0, 0] }]
  const item3d = { ready: () => true, mesh: () => drone, sidecar: () => ({ clips: { joints } }) }
  const world = { drone3d: { mods: { items: 'item3d' }, drones: { cinema: { camera: 0, cg: [0, 0.28, 0], eye: [0, 0, 0], gimbal: { rate: 90, at: [0, 0.09, -0.09], lens: 0.08 } } } } }
  await prepare({}, [], world)
  const row = { id: 7, kind: 'player', data: { drone: 'cinema', pos: [3, 20, -5], rot: [0, 0, 0, 1], aim: [0, 0] } }
  const me = drone3d()
  me.follow(7, [0, 0, 0])
  for (const lean of [[0, 0, 0], [-0.45, 1.1, 0], [0, 4, 0.45], [-0.4, -2, -0.4]]) for (const aim of [[0, 0], [130, -30], [-400, 40], [70, -85]]) {
    row.data.rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean[0], lean[1], lean[2], 'YXZ')).toArray()
    row.data.aim = aim
    me.tick({ wire: { rows: [row], scene: { world } }, item3d, render3d: { THREE, scene, camera, claimed: () => undefined } } as never)
    scene.updateMatrixWorld(true)
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    expect(right.y).toBeCloseTo(0, 9)
    expect((Math.atan2(-right.z, right.x) * 180) / Math.PI).toBeCloseTo(((aim[0] + 540) % 360) - 180, 6)
    expect(ahead.y).toBeCloseTo(Math.sin((aim[1] * Math.PI) / 180), 9)
    const lens = drone.localToWorld(new THREE.Vector3(0, 0.09, -0.09)).addScaledVector(ahead, 0.08)
    expect(camera.position.distanceTo(lens)).toBeLessThan(1e-9)
    expect(bones[3].getWorldQuaternion(new THREE.Quaternion()).angleTo(camera.quaternion)).toBeLessThan(1e-6)
  }
})

test('a plane is seen from its own lens and not drawn, and a drone that becomes one is not drawn from then on', async () => {
  const camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene()
  const world = { drone3d: { mods: { items: 'item3d' }, drones: { racer: { camera: 30, cg: [0, 0, 0], eye: [0, 0, 0] } }, planes: { wing: { camera: 10, cg: [0, 0, 0], eye: [0, 0.03, -0.2] } } } }
  await prepare({}, [], world)
  const items = ['racer'] // item3d throws when asked for an item it has not
  const item3d = { ready: (item: string) => { if (!items.includes(item)) throw new Error(item); return true }, mesh: () => new THREE.Object3D() }
  const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 1.1, 0.8, 'YXZ'))
  const row = { id: 7, kind: 'player', data: { drone: 'racer', pos: [3, 20, -5], rot: rot.toArray() } }
  const me = drone3d()
  me.follow(7, [0, 0, 0])
  const frame = () => me.tick({ wire: { rows: [row], scene: { world } }, item3d, render3d: { THREE, scene, camera, claimed: () => undefined } } as never)
  frame()
  expect(scene.children.length).toBe(1)
  row.data.drone = 'wing'
  frame()
  expect(scene.children.length).toBe(0)
  const lens = new THREE.Vector3(0, 0.03, -0.2).applyQuaternion(rot).add(new THREE.Vector3(3, 20, -5))
  expect(camera.position.distanceTo(lens)).toBeLessThan(1e-9)
  expect((camera.quaternion.angleTo(rot) * 180) / Math.PI).toBeCloseTo(10, 6)
})
