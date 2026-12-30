import { expect, test } from 'vitest'
import { casting, nearest, roomAt, rooms, within, type Look, type Room } from './world3d.rooms.ts'

const LOOK: Look = { exposure: 1, ambient: { color: '#ffffff', intensity: 0 }, sky: 1, fog: { color: '#ffffff', density: 0 }, grade: { tint: '#ffffff', saturation: 1, contrast: 1 } }

// a room as the rooms file writes it: a box from `low` to `high`, unturned
const room = (name: string, low: number[], high: number[], connected: string[] = [], extra: Partial<Room> = {}): Room => ({
  name, shape: 'box', centre: low.map((v, i) => (v + high[i]) / 2), size: low.map((v, i) => high[i] - v), turn: 0,
  parent: null, depth: 0, outside: false, connected, windows: [], look: LOOK, ...extra,
})

test('a point is in the room whose shape holds it, foot to top, and in none outside', () => {
  const all = rooms({ rooms: [room('hall', [0, 0, 0], [6, 3, 4], ['loft']), room('loft', [0, 3.3, 0], [6, 6, 4], ['hall'])] })
  expect(roomAt(all, [3, 1.6, 2])?.name).toBe('hall')
  expect(roomAt(all, [3, 4.5, 2])?.name).toBe('loft')
  expect(roomAt(all, [7, 1.6, 2])).toBeUndefined()
  expect(roomAt(all, [3, 3.15, 2])).toBeUndefined()
})

test('a point in a room inside a room is in the one of greatest depth', () => {
  const all = rooms({ rooms: [
    room('house', [0, 0, 0], [20, 6, 20]),
    room('wing', [2, 0, 2], [12, 3, 12], [], { parent: 'house', depth: 1 }),
    room('closet', [4, 0, 4], [6, 3, 6], [], { parent: 'wing', depth: 2 }),
  ] })
  expect(roomAt(all, [5, 1, 5])?.name).toBe('closet')
  expect(roomAt(all, [10, 1, 10])?.name).toBe('wing')
  expect(roomAt(all, [15, 1, 15])?.name).toBe('house')
})

test('a turned box holds what lies inside it turned, and a cylinder what lies inside its round', () => {
  // a box 4 long on x and 1 deep on z, turned a quarter about up: it runs along z
  const long = room('long', [-2, 0, -0.5], [2, 3, 0.5], [], { turn: Math.PI / 2 })
  expect(roomAt([long], [0, 1, 1.8])?.name).toBe('long')
  expect(roomAt([long], [1.8, 1, 0])).toBeUndefined()
  const round = room('oven', [-2, 0, -2], [2, 3, 2], [], { shape: 'cylinder' })
  expect(roomAt([round], [1.3, 1, 1.3])?.name).toBe('oven')
  expect(roomAt([round], [1.6, 1, 1.6])).toBeUndefined()
})

test('of each room\'s spawns with a casting lamp, and the outdoors\', the brightest casters cast, the first placed on a tie', () => {
  const at = (room: string | undefined, p: number | undefined) => ({ room, p })
  const placed = [at('hall', 4), at('hall', 9), at('hall', 9), at('loft', 2), at('loft', undefined), at(undefined, 1), at(undefined, 5)]
  const cast = casting(placed, 1, q => q.p)
  expect(placed.map(q => cast.has(q))).toEqual([false, true, false, true, false, false, true])
  expect(casting(placed, 2, q => q.p).size).toBe(5)
})

test('within is the rooms hops steps out over connected, each once, and the outdoors one step past an outside room', () => {
  // a chain a – b – c – d, d outside
  const chain = rooms({ rooms: [
    room('a', [0, 0, 0], [1, 1, 1], ['b']), room('b', [1, 0, 0], [2, 1, 1], ['a', 'c']),
    room('c', [2, 0, 0], [3, 1, 1], ['b', 'd']), room('d', [3, 0, 0], [4, 1, 1], ['c'], { outside: true }),
  ] })
  expect(within(chain, 'a', 0)).toEqual({ rooms: ['a'], outdoors: false })
  expect(within(chain, 'a', 1)).toEqual({ rooms: ['a', 'b'], outdoors: false })
  expect(within(chain, 'a', 2)).toEqual({ rooms: ['a', 'b', 'c'], outdoors: false })
  expect(within(chain, 'a', 3)).toEqual({ rooms: ['a', 'b', 'c', 'd'], outdoors: false })
  expect(within(chain, 'a', 4)).toEqual({ rooms: ['a', 'b', 'c', 'd'], outdoors: true })
  expect(within(chain, 'd', 0)).toEqual({ rooms: ['d'], outdoors: false })
  expect(within(chain, 'd', 1)).toEqual({ rooms: ['d', 'c'], outdoors: true })
  // a loop p – q – r – s – p
  const loop = rooms({ rooms: [
    room('p', [0, 0, 0], [1, 1, 1], ['q', 's']), room('q', [1, 0, 0], [2, 1, 1], ['p', 'r']),
    room('r', [2, 0, 0], [3, 1, 1], ['q', 's']), room('s', [3, 0, 0], [4, 1, 1], ['r', 'p']),
  ] })
  expect(within(loop, 'p', 1).rooms).toEqual(['p', 'q', 's'])
  expect(within(loop, 'p', 2).rooms).toEqual(['p', 'q', 's', 'r'])
  expect(within(loop, 'p', 3).rooms).toEqual(['p', 'q', 's', 'r'])
})

test('the rooms from a point are the nearest first, whatever order the file has them in', () => {
  const at = (name: string, x: number): Room => ({ name, shape: 'box', centre: [x, 1, 0], size: [2, 2, 2], turn: 0, parent: null, depth: 0, outside: false, connected: [], windows: [] })
  expect(nearest([at('far', 20), at('near', 3), at('middle', 9)], [0, 1, 0]).map(r => r.name)).toEqual(['near', 'middle', 'far'])
})
