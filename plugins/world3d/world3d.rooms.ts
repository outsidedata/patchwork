// world3d's rooms: each room of a place a pro-ng shape, a box or a cylinder, which the camera is either in or not.
// A place a stronghold solver builds has a rooms file (stronghold's `build-visibility-tree.mjs`), the catalogue entry
// `<place>.rooms`, a flat list:
//   { rooms: [{ name, shape, centre, size, turn, parent, depth, outside, connected, windows, look? }] }
// its points in three's axes. A room's `shape` is `box` or `cylinder`; `centre` its middle, foot to top; `size` its
// width (x), height (y) and depth (z) before it is turned, a cylinder's width and depth its two diameters; `turn` how far
// it is turned about up, radians. `parent` is the room whose shape it sits inside, null in none, and `depth` how many
// rooms' shapes it sits inside. `connected` is every room the walk crosses into from it, each listed from both rooms;
// `outside` true when it has a window or a way out to no room. `windows` is each window of its shape (`Window`), none
// when it has none; a room without the list throws. `look` is its postprocessing while the camera is in it
// (`Look`), from the indoor `w3d_lighting` point its solver stood in it; a room with none takes the world file's
// `indoor` (`world3d.sim.ts`). A room is named by its whole name (`sun room/building`), since two solvers' rooms may share a name. Outside
// is no room: a point in no room's shape is outside.
//
// `rooms(file)` is every room of the file. `roomAt(rooms, p)` is the room the point p stands in, of every room whose shape holds it the
// one of greatest depth, or undefined outside every one. `within(rooms, from, hops)` is the rooms `hops` steps or fewer
// over `connected` from the room `from`, and whether the outdoors is among them: the rooms world3d draws (the world
// file's `rooms.hops`), or whose lamps it lights (its `lamps.hops`), while the camera stands in `from`.
import { warn } from '#addons/warnings/warnings.addon.ts'

export type Look = {
  exposure: number
  ambient: { color: string; intensity: number }
  sky: number
  fog: { color: string; density: number }
  grade: { tint: string; saturation: number; contrast: number }
}
export type Room = {
  name: string
  shape: 'box' | 'cylinder'
  centre: number[]
  size: number[]
  turn: number
  parent: string | null
  depth: number
  outside: boolean
  connected: string[]
  windows: Window[]
  look?: Look
}
// A window of a room, where its hole is cut: `centre` its middle, halfway through its wall; `size` its width and height,
// metres; `facing` the unit way out of its wall, to the outside.
export type Window = { centre: number[]; size: number[]; facing: number[] }

// Every room of the file, each room it is connected to and its parent one of the file's, each connection listed back.
// A rooms file that does not hold together (a room with no windows list, a parent or a connection that is no room of
// it, a connection not listed back) is a warning (`addons/warnings`), and the place has no rooms.
export function rooms(file: { rooms: Room[] }): Room[] {
  const named = new Map(file.rooms.map(r => [r.name, r]))
  const wrong = (r: Room): string | undefined => {
    if (!Array.isArray(r.windows)) return `the room ${r.name} of the rooms file has no windows list`
    if (r.parent !== null && !named.has(r.parent)) return `the room ${r.name} of the rooms file sits in ${r.parent}, which is no room of it`
    for (const n of r.connected) {
      const to = named.get(n)
      if (!to) return `the room ${r.name} of the rooms file is connected to ${n}, which is no room of it`
      if (!to.connected.includes(r.name)) return `the room ${r.name} of the rooms file is connected to ${n}, which does not list it back`
    }
  }
  for (const r of file.rooms) {
    const what = wrong(r)
    if (what) {
      warn({ from: 'world3d', what: `${what}, so the place has no rooms`, fix: 'bake the place again' })
      return []
    }
  }
  return file.rooms
}

// Whether p stands in the room's shape: between its foot and its top, and within its footprint turned by its turn.
export function holds(r: Room, p: number[]): boolean {
  const half = r.size[1] / 2
  if (p[1] < r.centre[1] - half || p[1] > r.centre[1] + half) return false
  // p in the shape's own axes: turned back by its turn about up (three turns x toward -z)
  const dx = p[0] - r.centre[0], dz = p[2] - r.centre[2]
  const c = Math.cos(r.turn), s = Math.sin(r.turn)
  const u = dx * c - dz * s
  const v = dx * s + dz * c
  const a = r.size[0] / 2, b = r.size[2] / 2
  if (r.shape === 'cylinder') return (u / a) ** 2 + (v / b) ** 2 <= 1
  return Math.abs(u) <= a && Math.abs(v) <= b
}

// How far p stands from the room's box, metres (a cylinder's box, as shadow3d's room part fits it), 0 in it: the straight line
// to the box's nearest point, its turn taken back as `holds` takes it.
export function distance(r: Room, p: number[]): number {
  const dx = p[0] - r.centre[0], dz = p[2] - r.centre[2]
  const c = Math.cos(r.turn), s = Math.sin(r.turn)
  const u = Math.max(Math.abs(dx * c - dz * s) - r.size[0] / 2, 0)
  const v = Math.max(Math.abs(dx * s + dz * c) - r.size[2] / 2, 0)
  const y = Math.max(Math.abs(p[1] - r.centre[1]) - r.size[1] / 2, 0)
  return Math.hypot(u, y, v)
}

// The rooms, the one whose box stands nearest p first.
export const nearest = (all: Room[], p: number[]): Room[] =>
  all.map(r => ({ r, d: distance(r, p) })).sort((a, b) => a.d - b.d).map(({ r }) => r)

// The one room p is in: of every room whose shape holds it, the deepest, so a room inside a room is the inner one.
export function roomAt(all: Room[], p: number[]): Room | undefined {
  let best: Room | undefined
  for (const r of all) if (holds(r, p) && (!best || r.depth > best.depth)) best = r
  return best
}

// The rooms `hops` steps or fewer over `connected` from the room `from`, `from` first, each once, in the order the
// steps reach them: 0 steps `from` alone, 1 it and the rooms it is connected to, 2 those and the rooms they are
// connected to, and so on. The outdoors is one step past a room that is `outside`, so it is among them when a room
// fewer than `hops` steps from `from` is outside.
export function within(all: Room[], from: string, hops: number): { rooms: string[]; outdoors: boolean } {
  const named = new Map(all.map(r => [r.name, r]))
  const reached = [from]
  let edge = [from]
  let outdoors = false
  for (let step = 0; step < hops && edge.length; step++) {
    const next: string[] = []
    for (const n of edge) {
      const r = named.get(n)!
      if (r.outside) outdoors = true
      for (const c of r.connected) if (!reached.includes(c)) { reached.push(c); next.push(c) }
    }
    edge = next
  }
  return { rooms: reached, outdoors }
}

// The spawns whose lamps cast, of every spawn placed: in each room, and in the outdoors as one more, the first `casters`
// of those with a lamp that casts, brightest first (`power`, the most of its casting lamps' intensity × distance,
// undefined for a spawn with none), the first placed on a tie.
export function casting<T extends { room: string | undefined }>(placed: T[], casters: number, power: (q: T) => number | undefined): Set<T> {
  const groups = new Map<string | undefined, { q: T; p: number; i: number }[]>()
  placed.forEach((q, i) => {
    const p = power(q)
    if (p === undefined) return
    const g = groups.get(q.room) ?? []
    g.push({ q, p, i })
    groups.set(q.room, g)
  })
  const cast = new Set<T>()
  for (const g of groups.values()) {
    g.sort((a, b) => b.p - a.p || a.i - b.i)
    for (const { q } of g.slice(0, casters)) cast.add(q)
  }
  return cast
}
