// guns3d's aim frame, the frame a holder's gun stands in: the body's turn pitched by its aim, which no clip's turn of
// a bone is part of (`aimFrame` is handed no bone, only the bone's place), so a walk's or a run's swing of the shoulder
// moves the gun and never turns it. The rest of the plugin is drawn by anim, item3d and render3d on a page and is
// looked at in the game's dev page.
import { expect, test } from 'vitest'
import * as THREE from 'three'
import { aimFrame } from './guns3d.plugin.ts'

const turned = (m: THREE.Matrix4, v: number[]) => new THREE.Vector3(...v).transformDirection(m)
const yaw = (r: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r)

test('a body facing +z aiming level has x its left, y up and z forward', () => {
  const m = aimFrame(THREE, yaw(0), new THREE.Vector3(1, 2, 3), 0)
  expect(turned(m, [0, 0, 1]).toArray()).toEqual([0, 0, 1])
  expect(turned(m, [0, 1, 0]).toArray()).toEqual([0, 1, 0])
  expect(turned(m, [1, 0, 0]).toArray()).toEqual([1, 0, 0])
  expect(new THREE.Vector3().setFromMatrixPosition(m).toArray()).toEqual([1, 2, 3])
})

test('the frame turns with the body: a body turned a quarter turn about y faces +x', () => {
  const m = aimFrame(THREE, yaw(Math.PI / 2), new THREE.Vector3(), 0)
  const forward = turned(m, [0, 0, 1])
  expect(forward.x).toBeCloseTo(1)
  expect(forward.y).toBeCloseTo(0)
  expect(forward.z).toBeCloseTo(0)
})

test('a positive aim lifts forward, as anim lifts the muzzle of what the hands hold', () => {
  const pitch = 0.3
  const forward = turned(aimFrame(THREE, yaw(0), new THREE.Vector3(), pitch), [0, 0, 1])
  expect(forward.y).toBeCloseTo(Math.sin(pitch))
  expect(forward.z).toBeCloseTo(Math.cos(pitch))
  expect(forward.x).toBeCloseTo(0)
})

test('a positive aim on a turned body lifts forward and keeps the way it faces', () => {
  const pitch = -0.5, facing = 1.1
  const forward = turned(aimFrame(THREE, yaw(facing), new THREE.Vector3(), pitch), [0, 0, 1])
  expect(forward.y).toBeCloseTo(Math.sin(pitch))
  expect(Math.atan2(forward.x, forward.z)).toBeCloseTo(facing)
})
