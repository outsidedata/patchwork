// The undersides imprint3d's contacts are made of: a posed body's sole read off its own skin, a limb, a box, a disc.
import { expect, test } from 'vitest'
import * as THREE from 'three'
import { box, disc, feet, limb } from './imprint3d.shapes.ts'

// A leg: hip 1 m up, ankle 0.1 m up, toes 0.02 m up and 0.2 m ahead, and a boot 0.32 long and 0.1 wide skinned to the
// ankle whose sole is at 0 from 0.07 behind it, but for an arch 0.02 up in the middle third of it.
function leg(scale = 1) {
  const bone = (name: string, at: number[], on?: THREE.Object3D) => { const b = new THREE.Bone(); b.name = name; b.position.set(at[0], at[1], at[2]); on?.add(b); return b }
  const hip = bone('Hips', [0, 1, 0]), ankle = bone('LeftFoot', [0, -0.9, 0], hip), toe = bone('LeftToeBase', [0, -0.08, 0.2], ankle)
  const parts = [[-0.07, 0.03, 0], [0.03, 0.15, 0.02], [0.15, 0.25, 0]].map(([z0, z1, y]) => new THREE.BoxGeometry(0.1, 0.1, z1 - z0).translate(0, y + 0.05, (z0 + z1) / 2))
  const pos = parts.flatMap(g => [...g.toNonIndexed().attributes.position.array]), n = pos.length / 3
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4))
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()), root = new THREE.Group()
  root.add(hip, mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton([hip, ankle, toe]), new THREE.Matrix4())
  root.scale.setScalar(scale)
  root.updateMatrixWorld(true)
  return { root, mesh }
}
const FEET = [{ from: 'LeftFoot', to: 'LeftToeBase' }]

test('a foot\'s contact is its own sole where it stands: as long, as wide, and arched as the boot is', () => {
  const { root, mesh } = leg()
  root.position.set(5, 2, 7)
  root.updateMatrixWorld(true)
  const [c] = feet('b', [mesh], FEET)
  expect(c.plants).toBe(true)
  expect(c.shape.length).toBeCloseTo(0.32, 3)
  expect(c.shape.width).toBeCloseTo(0.1, 3)
  c.from.forEach((v, i) => expect(v).toBeCloseTo([5, 2, 6.93][i], 3))
  c.to.forEach((v, i) => expect(v).toBeCloseTo([5, 2, 7.25][i], 3))
  expect(c.shape.under(0.1, 0)).toBeCloseTo(0, 3)
  expect(c.shape.under(0.5, 0)).toBeCloseTo(0.02, 3)
  expect(c.shape.under(0.9, 0)).toBeCloseTo(0, 3)
})

test('a body drawn at another scale has a sole of that scale, and a bone it has none of is named', () => {
  const { mesh } = leg(2)
  const [c] = feet('b', [mesh], FEET)
  expect(c.shape.length).toBeCloseTo(0.64, 3)
  expect(c.shape.under(0.5, 0)).toBeCloseTo(0.04, 3)
  expect(() => feet('b', [leg().mesh], [{ from: 'Paw', to: 'Claw' }])).toThrow('a foot is said to be the bone Paw, which the body has none of')
})

test('an ankle with no bone over it is named, since nothing says which way is up', () => {
  const { mesh } = leg(), [, ankle] = mesh.skeleton.bones
  mesh.add(ankle)
  expect(() => feet('b', [mesh], FEET)).toThrow('no bone of the body stands over its foot\'s bone LeftFoot')
})

test('a limb is round underneath, lowest along its middle, and runs past its bones by its radius', () => {
  const c = limb('l', [0, 1, 0], [1, 1, 0], 0.1)
  expect(c.from).toEqual([-0.1, 0.9, 0])
  expect(c.to[0]).toBeCloseTo(1.1)
  expect(c.shape.under(0.5, 0)).toBeCloseTo(0)
  expect(c.shape.under(0.5, 0.49)).toBeGreaterThan(0.07)
  expect(c.shape.under(0, 0.4)).toBeUndefined()
})

test('a box stands on the face most nearly under it, and a disc is round', () => {
  const side = Math.SQRT1_2
  const c = box('b', [0, 1, 0], [0, 0, side, side], [2, 0.5, 1])
  expect(c.from[1]).toBeCloseTo(-1)
  expect([c.shape.length, c.shape.width]).toEqual([2, 1])
  expect(disc(0.3).under(0.5, 0)).toBe(0)
  expect(disc(0.3).under(0.02, 0.4)).toBeUndefined()
})
