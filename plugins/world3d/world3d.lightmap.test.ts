import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { attributes, lightmaps, read, split, type LightmapFile } from './world3d.lightmap.ts'
import type { Unpacked } from '#plugins/supershader3d/supershader3d.glb.ts'

// a bin of the parts given, in order, and the json naming them
const lightmap = (meshes: LightmapFile['meshes'], parts: Record<string, ArrayBufferView>, rooms: LightmapFile['rooms'] = [{ name: 'hall', width: 8, height: 8, lamps: 1, picture: 'p.0.bin' }]) => {
  const at: Record<string, [number, number]> = {}
  let off = 0
  const chunks: Uint8Array[] = []
  for (const [k, a] of Object.entries(parts)) {
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
    const pad = (4 - (off % 4)) % 4
    chunks.push(new Uint8Array(pad)); off += pad
    at[k] = [off, b.byteLength]; chunks.push(b); off += b.byteLength
  }
  const bytes = new Uint8Array(off)
  let o = 0
  for (const c of chunks) { bytes.set(c, o); o += c.length }
  return read({ version: 3, width: 8, height: 8, meshes, rooms, parts: at }, bytes)
}
const town = (): Unpacked => ({
  info: { courses: [], vertex: { meshes: ['walls', 'kit'], attributes: {}, defaults: {} } },
  animations: [],
  meshes: [
    { name: 'walls', count: 3, index: Uint32Array.from([0, 1, 2]), inputs: { position: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]) } },
    { name: 'kit', count: 2, index: Uint32Array.from([0, 1, 1]), inputs: { position: Float32Array.from([5, 5, 5, 6, 6, 6]) } },
  ],
})

describe('the light maps on the page', () => {
  // walls: one triangle in room 0 on two new vertices and one glb vertex's copy; kit: its own triangle in no room
  const file = () => lightmap([{ name: 'walls', count: 6 }, { name: 'kit', count: 2 }], {
    'walls.xref': Uint32Array.from([0, 1, 2]), 'walls.index': Uint32Array.from([3, 4, 5]), 'walls.uv': Uint16Array.from([0, 0, 65535, 0, 0, 65535]), 'walls.room': Uint8Array.from([0, 0, 0]),
    'kit.xref': new Uint32Array(0), 'kit.index': Uint32Array.from([0, 1, 1]), 'kit.uv': new Uint16Array(0), 'kit.room': new Uint8Array(0),
  })
  it('splits each mesh as the bake did: the glb\'s vertices, then the rooms\', each the glb vertex its xref names', () => {
    const t = town(), b = file()
    split(t, b)
    expect(t.meshes[0].count).toBe(6)
    expect([...t.meshes[0].inputs.position]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0])
    expect([...t.meshes[0].index]).toEqual([3, 4, 5])
    expect(t.meshes[1].count).toBe(2)
  })
  it('gives the rooms\' vertices their picture coordinate and room, and the glb\'s room -1', () => {
    const t = town(), b = file()
    split(t, b)
    const a = attributes(THREE, t, b)
    expect([...a.lightmapUv.array]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 65535, 0, 0, 65535, 0, 0, 0, 0])
    expect(a.lightmapUv.normalized).toBe(true)
    expect([...a.lightmapRoom.array]).toEqual([-1, -1, -1, 0, 0, 0, -1, -1])
  })
  it('gives each vertex the bake made the joints, weights and morph targets of the glb vertex its xref names', () => {
    const t = town()
    t.meshes[0].joints = Float32Array.from([0, 0, 0, 0, 1, 0, 0, 0, 2, 3, 0, 0])
    t.meshes[0].weights = Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0])
    t.meshes[0].targets = [{ position: Float32Array.from([0, 0, 0, 0, 0, 0, 0, 0, 9]), normal: Float32Array.from([0, 0, 0, 0, 0, 0, 0, 1, 0]) }]
    const b = lightmap([{ name: 'walls', count: 5 }, { name: 'kit', count: 2 }], {
      'walls.xref': Uint32Array.from([2, 1]), 'walls.index': Uint32Array.from([0, 3, 4]), 'walls.uv': Uint16Array.from([0, 0, 65535, 0]), 'walls.room': Uint8Array.from([0, 0]),
      'kit.xref': new Uint32Array(0), 'kit.index': Uint32Array.from([0, 1, 1]), 'kit.uv': new Uint16Array(0), 'kit.room': new Uint8Array(0),
    })
    split(t, b)
    const w = t.meshes[0]
    expect([...w.joints!]).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 2, 3, 0, 0, 2, 3, 0, 0, 1, 0, 0, 0])
    expect([...w.weights!]).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0, 0.5, 0.5, 0, 0, 1, 0, 0, 0])
    expect([...w.targets![0].position]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 9, 0, 0, 9, 0, 0, 0])
    expect([...w.targets![0].normal!]).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0])
  })
  it('refuses light maps of any version but 3, to be baked again', () => {
    expect(() => read({ version: 2, meshes: [], rooms: [], parts: {} } as unknown as LightmapFile, new Uint8Array(0))).toThrow('world3d: the light maps were baked as version 2, and the page reads version 3; bake the place again')
  })
  it('scales each vertex\'s coordinate into the corner its room\'s picture takes of the largest\'s', () => {
    const t = town()
    const b = lightmap([{ name: 'walls', count: 6 }, { name: 'kit', count: 2 }], {
      'walls.xref': Uint32Array.from([0, 1, 2]), 'walls.index': Uint32Array.from([3, 4, 5]), 'walls.uv': Uint16Array.from([0, 0, 65535, 0, 0, 65535]), 'walls.room': Uint8Array.from([1, 1, 1]),
      'kit.xref': new Uint32Array(0), 'kit.index': Uint32Array.from([0, 1, 1]), 'kit.uv': new Uint16Array(0), 'kit.room': new Uint8Array(0),
    }, [{ name: 'hall', width: 8, height: 8, lamps: 1, picture: 'p.0.bin' }, { name: 'nook', width: 4, height: 2, lamps: 0, picture: 'p.1.bin' }])
    split(t, b)
    const a = attributes(THREE, t, b)
    expect([...a.lightmapUv.array].slice(6, 12)).toEqual([0, 0, 32768, 0, 0, 16384])
  })
  it('throws for a mesh the glb has not', () => {
    const b = lightmap([{ name: 'roof', count: 0 }], {})
    expect(() => split(town(), b)).toThrow(/roof/)
  })
})

describe('the rooms held on the GPU', () => {
  const half = (n: number) => new Uint16Array(n).fill(THREE.DataUtils.toHalfFloat(0.5)).buffer
  it('holds the rooms wanted while layers last, and fetches a room wanted again never again while it is held', () => {
    const l = lightmaps(THREE, 2, 4, 4)
    expect(l.want([3, 5])).toEqual([3, 5])
    expect(l.want([5, 3])).toEqual([])
    expect(l.shown()).toEqual([])
    l.show(3, half(64), 2, 4)
    expect(l.shown()).toEqual([3])
    const u = l.surface.uniforms!
    expect(u.uW3Rooms.value).toEqual([3, -1])
    expect((u.uW3Size.value as THREE.Vector2[])[0].toArray()).toEqual([0.5, 1])
    expect([...(u.uW3Lightmaps.value as THREE.DataArrayTexture).layerUpdates]).toEqual([0])
  })
  it('gives a room past the layers the place of the room longest undrawn, never one wanted this frame', () => {
    const l = lightmaps(THREE, 2, 4, 4)
    l.want([1, 2])
    l.show(1, half(64), 4, 4); l.show(2, half(64), 4, 4)
    l.want([2])
    // 1 longest undrawn: its layer goes to 7, which draws once its picture lands; 2, wanted this frame, stays
    expect(l.want([2, 7])).toEqual([7])
    expect(l.shown()).toEqual([2])
    // with every layer wanted this frame, a third room is not held
    expect(l.want([2, 7, 9])).toEqual([])
    // nor is one further down the list let go for one before it
    const four = lightmaps(THREE, 4, 4, 4)
    four.want([1, 2, 3, 4])
    for (const n of [1, 2, 3, 4]) four.show(n, half(64), 4, 4)
    expect(four.want([0, 1, 2, 3])).toEqual([0])
    expect(four.shown().sort()).toEqual([1, 2, 3])
    // a room let go before its picture landed is passed over when it does
    l.show(1, half(64), 4, 4)
    expect(l.shown()).toEqual([2])
  })
  it('stops the page for a picture of another size, and for kept of nought', () => {
    expect(() => lightmaps(THREE, 1, 4, 4).show(0, half(8), 4, 4)).toThrow('world3d: the light map of room 0 is 16 bytes, and 4x4 half floats four a texel is 128; bake the place again')
    expect(() => lightmaps(THREE, 0, 4, 4)).toThrow('world3d: the world file\'s lightmap kept is 0, and it is the rooms held at once, a whole number of 1 or more')
  })
})
