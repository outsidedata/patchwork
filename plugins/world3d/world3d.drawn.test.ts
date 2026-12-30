import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { drawn } from './world3d.drawn.ts'
import type { Room } from './world3d.rooms.ts'

// three rooms in a row along x, each a box 4 m: hall, parlour, closet; the hall touches the outside and is connected
// to the parlour, the parlour to the closet
const LOOK = { exposure: 1, ambient: { color: '#ffffff', intensity: 0 }, sky: 1, fog: { color: '#ffffff', density: 0 }, grade: { tint: '#ffffff', saturation: 1, contrast: 1 } }
const room = (name: string, x: number, connected: string[], outside = false): Room => ({
  name, shape: 'box', centre: [x + 2, 1.5, 2], size: [4, 3, 4], turn: 0, parent: null, depth: 0, outside, connected, windows: [], look: LOOK,
})
const rooms = [room('hall', 0, ['parlour'], true), room('parlour', 4, ['hall', 'closet']), room('closet', 8, ['parlour'])]

// a triangle a metre across at x: three vertices of the thing `row` (-1 for the shell)
const things = [
  { name: 'wall', x: 2, row: -1, group: 0 },
  { name: 'hall chair', x: 1, row: 0, group: 0 },
  { name: 'parlour lamp', x: 5, row: 1, group: 1 },
  { name: 'closet box', x: 9, row: 2, group: 0 },
  { name: 'tree', x: 20, row: 3, group: 1 },
  { name: 'parlour rug', x: 6, row: 4, group: 0 },
]

function place() {
  const pos: number[] = [], info: number[] = []
  const shell = things.filter(t => t.row < 0), kit = things.filter(t => t.row >= 0)
  for (const t of [...shell, ...kit]) for (const dx of [0, 1, 0]) { pos.push(t.x + dx, 1, 1 + (dx ? 0 : 0.5)); info.push(0, Math.max(t.row, 0), 0) }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('lookInfo', new THREE.BufferAttribute(new Float32Array(info), 3))
  const order = [...shell, ...kit]
  const index: number[] = []
  for (const g of [0, 1]) {
    const start = index.length
    order.forEach((t, n) => { if (t.group === g) index.push(n * 3, n * 3 + 1, n * 3 + 2) })
    geo.addGroup(start, index.length - start, g)
  }
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1))
  return { geo, order, kit: { first: shell.length * 3, count: kit.length * 3 } }
}

// the things each group draws now
const drawnNow = (geo: THREE.BufferGeometry, order: typeof things) => {
  const a = geo.getIndex()!.array
  return geo.groups.map(g => {
    const names: string[] = []
    for (let i = g.start; i < g.start + g.count; i += 3) names.push(order[a[i] / 3].name)
    return names.sort()
  })
}

describe('world3d.drawn', () => {
  it('draws the camera room, the rooms it is connected to, the outdoors where it touches the outside, and the shell always', () => {
    const { geo, order, kit } = place()
    const d = drawn(geo, kit, rooms)
    d.show('hall', 1, [])
    expect(drawnNow(geo, order)).toEqual([['hall chair', 'parlour rug', 'wall'], ['parlour lamp', 'tree']])
    d.show('parlour', 1, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'hall chair', 'parlour rug', 'wall'], ['parlour lamp']])
    d.show('closet', 1, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'parlour rug', 'wall'], ['parlour lamp']])
  })

  it('draws the rooms hops steps out over connected, the outdoors one step past an outside room, a new hops at once', () => {
    const { geo, order, kit } = place()
    const d = drawn(geo, kit, rooms)
    d.show('closet', 0, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'wall'], []])
    d.show('closet', 1, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'parlour rug', 'wall'], ['parlour lamp']])
    d.show('closet', 2, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'hall chair', 'parlour rug', 'wall'], ['parlour lamp']])
    d.show('closet', 3, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'hall chair', 'parlour rug', 'wall'], ['parlour lamp', 'tree']])
    d.show('closet', 3, ['hall'])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'parlour rug', 'wall'], ['parlour lamp', 'tree']])
  })

  it('draws everything outdoors, and every triangle is still there to draw again', () => {
    const { geo, order, kit } = place()
    const d = drawn(geo, kit, rooms)
    d.show('closet', 1, [])
    d.show(undefined, 1, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'hall chair', 'parlour rug', 'wall'], ['parlour lamp', 'tree']])
  })

  it('counts what it draws against the whole place, run by run', () => {
    const { geo, kit } = place()
    const d = drawn(geo, kit, rooms)
    expect(d.stats()).toMatchObject({ room: undefined, tris: 6, verts: 18, total: { tris: 6, verts: 18 } })
    d.show('hall', 1, [])
    expect(d.stats()).toEqual({
      room: 'hall',
      runs: [
        { name: 'shell', tris: 1, drawn: true },
        { name: 'outdoors', tris: 1, drawn: true },
        { name: 'hall', tris: 1, drawn: true },
        { name: 'parlour', tris: 2, drawn: true },
        { name: 'closet', tris: 1, drawn: false },
      ],
      tris: 5,
      verts: 15,
      total: { tris: 6, verts: 18 },
    })
    d.show('closet', 1, [])
    expect(d.stats()).toMatchObject({ room: 'closet', tris: 4, verts: 12 })
    expect(d.stats().runs.filter(r => r.drawn).map(r => r.name)).toEqual(['shell', 'parlour', 'closet'])
    d.show(undefined, 1, [])
    expect(d.stats()).toMatchObject({ room: undefined, tris: 6, verts: 18 })
  })

  it('hands back a sphere round each thing the draw has gained, none for what it had already or has lost', () => {
    const { geo, kit } = place()
    const d = drawn(geo, kit, rooms)
    const at = (came: number[][]) => came.map(([x, , , r]) => [x, +r.toFixed(2)])
    // everything is drawn before the first show, so it gains nothing
    expect(d.show('hall', 1, [])).toEqual([])
    // the closet's box comes in, the hall's chair and the tree go
    expect(at(d.show('closet', 1, []))).toEqual([[9.5, 0.56]])
    expect(d.show('closet', 1, [])).toEqual([])
    expect(at(d.show(undefined, 1, [])).sort((a, b) => a[0] - b[0])).toEqual([[1.5, 0.56], [20.5, 0.56]])
  })

  it('counts a vertex two drawn triangles share once', () => {
    const { geo, kit } = place()
    // the hall chair's triangle reaches the wall's first vertex (0) in place of its own second (4); the shell draws it too
    const index = geo.getIndex()!.array as Uint32Array
    index[index.indexOf(4)] = 0
    const d = drawn(geo, kit, rooms)
    expect(d.stats().total).toEqual({ tris: 6, verts: 17 })
    d.show('hall', 1, [])
    expect(d.stats().verts).toBe(14)
  })

  // the things in two areas under the place's top: the hall and the wall in area 1, the parlour, the closet and the tree
  // in area 2; the rooms decide as they do, and an area not kept takes all of its triangles away, the wall's too
  const areaOf = (name: string) => (['wall', 'hall chair'].includes(name) ? 1 : 2)
  const withAreas = () => {
    const p = place()
    const of = new Float32Array(p.order.length * 3)
    p.order.forEach((t, n) => of.fill(areaOf(t.name), n * 3, n * 3 + 3))
    return { ...p, areas: { of, count: 3 } }
  }

  it('hands back a sphere round each area come back into the draw', () => {
    const { geo, kit, areas } = withAreas()
    const d = drawn(geo, kit, rooms, areas)
    expect(d.keep(Uint8Array.from([1, 1, 0]))).toEqual([])
    const [[x, , , r], ...more] = d.keep(Uint8Array.from([1, 1, 1]))
    // the parlour's lamp at 5 to the tree's end at 21
    expect([x, more]).toEqual([13, []])
    expect(r).toBeCloseTo(Math.hypot(16, 0.5) / 2)
  })

  it('draws with every area kept just as the rooms alone draw', () => {
    const { geo, order, kit, areas } = withAreas()
    const d = drawn(geo, kit, rooms, areas)
    d.show('closet', 1, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'parlour rug'], ['parlour lamp']].map((g, n) => n ? g : [...g, 'wall'].sort()))
    d.show(undefined, 1, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'hall chair', 'parlour rug', 'wall'], ['parlour lamp', 'tree']])
  })

  it('draws nothing of an area not kept, its shell neither, and the rooms decide the rest as before', () => {
    const { geo, order, kit, areas } = withAreas()
    const d = drawn(geo, kit, rooms, areas)
    d.show(undefined, 1, [])
    d.keep(Uint8Array.from([1, 0, 1]))
    expect(drawnNow(geo, order)).toEqual([['closet box', 'parlour rug'], ['parlour lamp', 'tree']])
    d.show('closet', 1, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'parlour rug'], ['parlour lamp']])
    d.keep(Uint8Array.from([1, 1, 0]))
    expect(drawnNow(geo, order)).toEqual([['wall'], []])
    d.keep(Uint8Array.from([1, 1, 1]))
    expect(drawnNow(geo, order)).toEqual([['closet box', 'parlour rug', 'wall'], ['parlour lamp']])
  })

  it('draws a place with no rooms and no kit by its areas alone', () => {
    const { geo, order, areas } = withAreas()
    const d = drawn(geo, undefined, [], areas)
    d.show(undefined, 0, [])
    expect(drawnNow(geo, order)).toEqual([['closet box', 'hall chair', 'parlour rug', 'wall'], ['parlour lamp', 'tree']])
    d.keep(Uint8Array.from([1, 1, 0]))
    expect(drawnNow(geo, order)).toEqual([['hall chair', 'wall'], []])
  })

  it('uploads only what it wrote, and nothing when the room is the same', () => {
    const { geo, kit } = place()
    const d = drawn(geo, kit, rooms)
    d.show('closet', 1, [])
    const index = geo.getIndex()!
    expect(index.updateRanges).toEqual([{ start: 0, count: 9 }, { start: 12, count: 3 }])
    const version = index.version
    d.show('closet', 1, [])
    expect(index.version).toBe(version)
  })
})
