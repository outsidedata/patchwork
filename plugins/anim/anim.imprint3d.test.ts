// anim's bodies for imprint3d: the feet of one that stands, the limbs of one that lies limp.
import { expect, test } from 'vitest'
import * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { contacts } from './anim.imprint3d.ts'

const bone = (name: string, at: number[]) => { const b = new THREE.Bone(); b.name = name; b.position.set(at[0], at[1], at[2]); return b }
function page(limp: boolean, feet = true) {
  const hip = bone('Hips', [0, 1, 0]), ankle = bone('LeftFoot', [0, -0.9, 0]), toe = bone('LeftToeBase', [0, -0.08, 0.2])
  hip.add(ankle)
  ankle.add(toe)
  const g = new THREE.BoxGeometry(0.1, 0.1, 0.3).translate(0, 0.05, 0.1), n = g.attributes.position.count
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4))
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()), root = new THREE.Group()
  root.add(hip, mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton([hip, ankle, toe]), new THREE.Matrix4())
  const reads = { pos: 'pos', yaw: 'yaw', vel: 'vel', grounded: 'grounded', limp: 'limp' }
  const kind = { reads, capsules: [{ from: 'Hips', to: 'LeftFoot', radius: 0.1 }], ...(feet && { feet: [{ from: 'LeftFoot', to: 'LeftToeBase' }] }) }
  return {
    wire: { rows: [{ id: 7, kind: 'bot', data: { limp } }], scene: { world: { anim: { kinds: { bot: kind } } } } },
    anim: { model: () => root, socket: (_id: number, name: string) => [hip, ankle, toe].find(b => b.name.endsWith(name)) },
  } as unknown as Plugins
}

test('a standing body gives its feet, planted, and a limp one its limbs, lying', () => {
  const [foot, ...rest] = contacts(page(false))
  expect(rest).toHaveLength(0)
  expect(foot.key).toBe('anim 7 foot 0')
  expect(foot.plants).toBe(true)
  expect(foot.shape.length).toBeCloseTo(0.3, 3)
  const lying = contacts(page(true))
  expect(lying.map(c => c.key)).toEqual(['anim 7 0'])
  expect(lying[0].plants).toBeUndefined()
  expect(lying[0].to[1]).toBeCloseTo(0)
})

test('named with no kind that has feet, it says so', () => {
  expect(() => contacts(page(false, false))).toThrow('no kind of world.anim.kinds gives its feet')
})
