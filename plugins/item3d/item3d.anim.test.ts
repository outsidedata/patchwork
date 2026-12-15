// item3d's mods for anim and motion3d: the sheet's holds and capsules handed as a kind's props and capsules.
import { expect, test } from 'vitest'
import type { Plugins } from '#engine/browser.ts'
import * as THREE from 'three'
import { capsules, models, props } from './item3d.anim.ts'
import { capsules as capsulesOfMotion, props as propsOfMotion } from './item3d.motion3d.ts'

const wrench = { item: 'wrench', bone: 'RightHand', at: [0, 0.1, 0], turn: [0, 90, 0] }
const sword = { model: 'sword', bone: 'LeftHand', at: [0, 0, 0], turn: [0, 0, 0] }
const tube = { from: 'Hips', to: 'Spine2', radius: 0.15 }
const bodies = {
  worker: { holds: [wrench, sword] },
  guard: { capsules: [tube] },
  soldier: { holds: [{ item: 'skullcap', place: 'head', at: [0, 0, 0], turn: [0, 0, 0] }] },
}
const plugins = { item3d: { bodies: () => bodies } } as unknown as Plugins

test('a kind is handed the holds of the sheet\'s body of its name as its props, the sheet\'s own list, and its capsules', () => {
  for (const [p, c] of [[props, capsules], [propsOfMotion, capsulesOfMotion]] as const) {
    expect(p(plugins).held('worker')).toBe(bodies.worker.holds)
    expect(p(plugins).held('guard')).toEqual([])
    expect(p(plugins).held('nobody')).toEqual([])
    expect(c(plugins)('guard')).toBe(bodies.guard.capsules)
    expect(c(plugins)('worker')).toEqual([])
  }
})

test('a kind whose body is an item is handed a new object of it, turned half round in a group of its own to face +z, and the item\'s own clips', () => {
  const made: THREE.Object3D[] = []
  const clips = [new THREE.AnimationClip('trot', 1, [])]
  const asked = { item3d: { ready: (item: string) => item === 'alligator', mesh: () => { const o = new THREE.Object3D(); made.push(o); return o }, clips: (item: string) => (item === 'alligator' ? clips : []) }, render3d: { THREE } } as unknown as Plugins
  const m = models(asked)
  expect(m.ready('alligator')).toBe(true)
  expect(m.ready('heron')).toBe(false)
  const a = m.make('alligator'), b = m.make('alligator')
  expect(a.animations).toBe(clips)
  expect(a.scene.children).toEqual([made[0]])
  expect(b.scene.children).toEqual([made[1]])
  // the item's nose, −z in its own frame, faces +z in the group's
  const nose = new THREE.Vector3(0, 0, -1).applyQuaternion(made[0].quaternion)
  expect(nose.z).toBeCloseTo(1)
  expect(nose.x).toBeCloseTo(0)
})

test('a body that holds on a place is crowd3d\'s, and a plugin that hangs props on bones is refused it', () => {
  expect(() => props(plugins).held('soldier')).toThrow('item3d: the body soldier holds skullcap on the place head, and anim draws soldier and hangs a prop on a bone')
  expect(() => propsOfMotion(plugins).held('soldier')).toThrow('and motion3d draws soldier and hangs a prop on a bone')
})
