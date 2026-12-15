// decal3d's `mark` look word for guns3d, run as guns3d runs a look word's `shot` for each round, on a real
// decal3d over a three.js scene of a wall and a floor: each round marks the face its line ended on, by
// what it met.
import { beforeAll, expect, test } from 'vitest'
import * as THREE from 'three'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Drawn } from '#plugins/guns3d/guns3d.plugin.ts'
import type { Fired } from '#plugins/guns3d/guns3d.sim.ts'
import { decal3d } from './decal3d.plugin.ts'
import { behaviors } from './decal3d.guns3d.ts'

const looks = {
  hole: { map: 'hole', size: [0.1, 0.1], deep: 0.1, angle: 80, spin: 0, colour: '#ffffff', life: 0, fade: 0, lift: 0.001 },
  dust: { map: 'hole', size: [0.3, 0.3], deep: 0.1, angle: 80, spin: 0, colour: '#806040', life: 0, fade: 0, lift: 0.001 },
}
const world = { decal3d: { looks: 'marks', most: 20, mods: { words: ['render3d'], behaviors: ['render3d'] } } }
beforeAll(async () => { await prepare({}, [], world) })

function yard() {
  const scene = new THREE.Scene()
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), new THREE.MeshStandardMaterial())
  wall.position.set(0, 2, -5)
  wall.name = 'wall'
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial())
  floor.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
  floor.name = 'floor'
  scene.add(wall, floor)
  const plugins: any = {
    wire: { n: 1, between: 1, rows: [], scene: { world, plugins: ['loader', 'decal3d', 'render3d'], prefabs: { engine: { dt: 1 / 60 } } } },
    render3d: { THREE, scene, dress: (m: THREE.Material) => m },
    loader: { on: (_: string, f: (it: any) => void) => f(looks), onWritten: () => {}, get: () => new THREE.Texture(), ready: () => true, load: async () => {} },
  }
  plugins.decal3d = decal3d()
  plugins.decal3d.tick(plugins)
  const drawn = (numbers: Record<string, string>) => ({ plugins, name: 'm4a1', numbers } as unknown as Drawn)
  return { plugins, drawn }
}

const round = (id: number, to: number[], normal: number[] | null, what: string | null): Fired =>
  ({ id, age: 0, move: 'shot', from: [0, 1.5, 0], dir: [0, 0, -1], to, normal, what })

test('each round marks the face its line ended on, with the look the word names for what it met', () => {
  const { plugins, drawn } = yard()
  const { mark } = behaviors()
  const l = drawn({ solid: 'hole', ground: 'dust' })
  mark.shot!(l, round(1, [1, 1.5, -5], [0, 0, 1], 'solid'))
  mark.shot!(l, round(2, [2, 0, -3], [0, 1, 0], 'ground'))
  const marks = plugins.decal3d.drawn()
  expect(marks.map((m: any) => [m.look, m.mesh.parent.name])).toEqual([['hole', 'wall'], ['dust', 'floor']])
})

test('a round that met nothing, or a thing the word names no look for, marks nothing', () => {
  const { plugins, drawn } = yard()
  const { mark } = behaviors()
  const l = drawn({ solid: 'hole' })
  mark.shot!(l, round(1, [0, 1.5, -40], null, null))
  mark.shot!(l, round(2, [2, 0, -3], [0, 1, 0], 'ground'))
  mark.shot!(l, round(3, [0, 1.2, -5], [0, 0, 1], 'body'))
  expect(plugins.decal3d.marks()).toBe(0)
})

test('a word naming something other than a look, or a scene with no decal3d, throws naming the gun', () => {
  const { plugins, drawn } = yard()
  const { mark } = behaviors()
  expect(() => mark.shot!(drawn({ solid: 3 as unknown as string }), round(1, [1, 1.5, -5], [0, 0, 1], 'solid'))).toThrow("decal3d: the gun m4a1's mark word names 3 for solid")
  delete plugins.decal3d
  expect(() => mark.shot!(drawn({ solid: 'hole' }), round(1, [1, 1.5, -5], [0, 0, 1], 'solid'))).toThrow("decal3d: the gun m4a1's look word mark presses through decal3d, which this scene does not list")
})
