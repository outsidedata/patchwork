import { describe, expect, it } from 'vitest'
import { warnings } from '#addons/warnings/warnings.addon.ts'
import { build, hit } from './world3d.bvh.ts'
import * as THREE from 'three'
import { DataUtils } from 'three'
import { dilate, lampsOf, picture, roomsOfTriangles } from './world3d.lightbake.ts'
import type { Room } from './world3d.rooms.ts'

// what each warning `run` put on the stack says (`addons/warnings`), the stack emptied first
const said = (run: () => unknown) => { warnings().length = 0; const got = run(); return { got, what: warnings().map(w => w.what) } }

describe('the BVH', () => {
  it('finds the nearest triangle every ray meets, as testing every triangle does', () => {
    let seed = 7
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const count = 400
    const positions = new Float32Array(count * 9)
    for (let t = 0; t < count; t++) {
      const c = [r() * 10, r() * 10, r() * 10]
      for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) positions[t * 9 + v * 3 + k] = c[k] + (r() - 0.5)
    }
    const index = Uint32Array.from({ length: count * 3 }, (_, i) => i)
    const bvh = build(positions, index)
    const every = { nodes: new Float32Array([-1e9, -1e9, -1e9, 0, 1e9, 1e9, 1e9, count]), order: Uint32Array.from({ length: count }, (_, i) => i) }
    let met = 0
    for (let i = 0; i < 300; i++) {
      const from = [r() * 10, r() * 10, r() * 10]
      // half the rays aimed at a triangle's middle, so most meet one
      const t = Math.floor(r() * count)
      const d = i % 2 ? [r() - 0.5, r() - 0.5, r() - 0.5] : [0, 1, 2].map(k => (positions[t * 9 + k] + positions[t * 9 + 3 + k] + positions[t * 9 + 6 + k]) / 3 - from[k]), l = Math.hypot(...d)
      const dir = d.map(x => x / l)
      const a = hit(bvh, positions, index, from, dir, 100), b = hit(every, positions, index, from, dir, 100)
      expect(a?.triangle).toBe(b?.triangle)
      if (a) met++
    }
    expect(met).toBeGreaterThan(150)
  })
})

// two boxes side by side along x, a wall at x = 0 between them
const room = (name: string, x: number): Room => ({ name, shape: 'box', centre: [x, 1, 0], size: [2, 2, 2], turn: 0, parent: null, depth: 0, outside: false, connected: [], windows: [] })
const rooms = [room('west', -1), room('east', 1)]

describe('the lamps', () => {
  it('stand at the spawn and the lamp\'s at, their tint in linear light times their intensity, in the room of the spawn\'s point', () => {
    const lamps = lampsOf({
      effects: { glow: [{ lamp: { at: [0, 0.5, 0], tint: 0xff0000, intensity: 2, distance: 3, decay: 2, near: 0.1 } }, { n: 1 }] },
      spawns: [{ effect: 'glow', at: [1, 1, 0] }, { effect: 'glow', at: [9, 1, 0] }],
    }, rooms)
    expect(lamps).toEqual([
      { at: [1, 1.5, 0], colour: [2, 0, 0], distance: 3, decay: 2, near: 0.1, room: 1 },
      { at: [9, 1.5, 0], colour: [2, 0, 0], distance: 3, decay: 2, near: 0.1, room: -1 },
    ])
  })
  it('are those of the effects an effect is made of too, each moved by where its effect stands in it', () => {
    const lamps = lampsOf({
      effects: { glow: [{ lamp: { at: [0, 0.5, 0], tint: 0xff0000, intensity: 2, distance: 3, decay: 2 } }], fire: [{ effect: 'glow', at: [0, 1, 0] }, { n: 1 }] },
      spawns: [{ effect: 'fire', at: [1, 0, 0] }],
    }, rooms)
    expect(lamps).toEqual([{ at: [1, 1.5, 0], colour: [2, 0, 0], distance: 3, decay: 2, near: 0.5, room: 1 }])
  })
  it('are lit as the page lights them: nothing nearer than 0.5 m stops the light of one that gives no near, and one that flickers is at the middle of its flicker', () => {
    const lamps = lampsOf({ effects: { lantern: [{ lamp: { tint: 0xff0000, intensity: 4, distance: 9, decay: 2, flicker: 0.5 } }] }, spawns: [{ effect: 'lantern', at: [1, 1, 0] }] }, rooms)
    const page = new THREE.PointLight()
    expect(lamps).toEqual([{ at: [1, 1, 0], colour: [3, 0, 0], distance: 9, decay: 2, near: page.shadow.camera.near, room: 1 }])
  })
  it('leave a spot lamp out, which the bake does not light, with a warning', () => {
    expect(said(() => lampsOf({ effects: { s: [{ lamp: { intensity: 1, distance: 1, decay: 2, spot: { angle: 1, penumbra: 0 } } }] }, spawns: [{ effect: 's', at: [0, 0, 0] }] }, rooms)))
      .toEqual({ got: [], what: ['world3d\'s light bake: the effect s has a spot lamp, and the bake lights point lamps, so that lamp is not baked'] })
  })
})

describe('the rooms of the triangles', () => {
  it('give each face of the wall between two rooms to the room it looks into, and an outside face to none', () => {
    // the wall's two faces at x = 0, one looking west and one east, and a face at the east room's far side looking out
    const position = Float32Array.from([0, 0, -1, 0, 2, 0, 0, 0, 1, 0, 0, -1, 0, 2, 0, 0, 0, 1, 2, 0, -1, 2, 2, 0, 2, 0, 1])
    const normal = Float32Array.from([-1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0])
    const index = Uint32Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect([...roomsOfTriangles(position, normal, index, rooms, 0.05)]).toEqual([0, 1, -1])
  })
})

describe('the filling', () => {
  it('gives an empty texel beside full ones their mean', () => {
    const v = new Float32Array([1, 0, 3, 0]), full = new Uint8Array([1, 0, 1, 0])
    dilate(v, full, 4, 1, 1, 1)
    expect([...v]).toEqual([1, 2, 3, 3])
    expect([...full]).toEqual([1, 1, 1, 1])
  })
})

describe('the picture written', () => {
  it('lays a room\'s light and occlusion in the corner of the largest room\'s picture as half floats, nought past it, read back as written', () => {
    // a room of 2x1: light (1.5, 0.25, 70000) occlusion 0.5, and light (-1, 0, 3) occlusion 2
    const values = new Float32Array([1.5, 0.25, 70000, 0.5, -1, 0, 3, 2])
    const out = picture(values, 2, 1, 3, 2)
    expect(out.length).toBe(3 * 2 * 4)
    const back = [...out].map(h => DataUtils.fromHalfFloat(h))
    expect(back.slice(0, 8)).toEqual([1.5, 0.25, 65504, 0.5, 0, 0, 3, 1])
    expect(back.slice(8).every(v => v === 0)).toBe(true)
  })
  it('throws for a room larger than the picture', () => {
    expect(() => picture(new Float32Array(16), 2, 2, 1, 4)).toThrow('world3d\'s light bake: a room\'s picture of 2x2 is larger than 1x4')
  })
})
