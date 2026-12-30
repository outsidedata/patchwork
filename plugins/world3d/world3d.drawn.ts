// The part of a place drawn while render3d's camera stands in one of its rooms (`world3d.rooms.ts`): the room, the rooms
// it opens into, and the outdoors when it opens out, and nothing else of the kit. The place stays one mesh in its calls
// (`supershader3d.glb.ts`, `assemble`); what changes is which of its triangles its index holds.
//
// `drawn(geo, kit, rooms)` is handed the place's geometry, the kit mesh's vertices among its own (`first`, `count`),
// and the rooms. Each kit thing (a vertex's `lookInfo` y, its thing's row) stands in the room that holds the middle of
// its box, the deepest (`roomAt`), or outdoors in none. Within each call's group the triangles are put in runs: first
// every triangle not of the kit (the solids, the coverings, the timber), which is always drawn, then the outdoors' kit,
// then each room's, a triangle going with its first vertex's thing. `show(room, hops, far)` writes into each group the
// runs of that room (by name, undefined outdoors): outdoors every run; in a room, the run of every room `hops` steps or
// fewer from it over `connected`, and the outdoors' when one fewer than `hops` steps from it is `outside` (`within`,
// `world3d.rooms.ts`; the scene's `world.world3d.rooms.hops`); but never the run of a room of `far` (the rooms past the
// scene's `world.world3d.rooms.distance` from the camera); and sets the group's count to what it wrote, uploading only
// that. Asked for the room, the hops and the far rooms it last showed, it does nothing. It hands back where the draw has
// gained something, `[x, y, z, r]` spheres: one round each kit thing of a run it did not draw before. `stats()` is what the last `show` drew and what
// the whole place holds (`Stats`).
//
// The areas (`world3d.areas.ts`), a second culling, apart from the rooms': handed `areas`, each vertex's area (`of`)
// and how many areas there are, each group's triangles are put first by their area, a triangle going with its first
// vertex's, then in each area by the runs above. `keep(kept)` says which areas are drawn (`kept[n]` 1 for area n),
// and the index holds a run of an area only when its area is kept and `show` draws the run. Neither changes what the
// other decides. With no `areas` the place is one area, always kept. With no kit every triangle is the shell's. `keep`
// hands back a sphere round each area it did not keep before.
import type * as THREE from 'three'
import { roomAt, within, type Room } from './world3d.rooms.ts'

// each vertex's area, and how many areas there are
export type Areas = { of: ArrayLike<number>; count: number }

// a triangle's run: SHELL never culled, OUTDOORS the kit in no room, then each room's by its number + FIRST
const SHELL = 0
const OUTDOORS = 1
const FIRST = 2

// What the culling draws: the room shown (undefined outdoors), each run (the shell, the outdoors, each room by name) with
// its triangles and whether it is drawn, the triangles and the distinct vertices the draw reaches now, and the whole
// place's triangles and vertices.
export type Stats = {
  room: string | undefined
  runs: { name: string; tris: number; drawn: boolean }[]
  tris: number
  verts: number
  total: { tris: number; verts: number }
}

export function drawn(geo: THREE.BufferGeometry, kit: { first: number; count: number } | undefined, rooms: Room[], areas?: Areas) {
  const pos = geo.getAttribute('position')
  const info = geo.getAttribute('lookInfo')
  const index = geo.getIndex()!
  const out = index.array as Uint32Array

  // each kit thing's box, by its row
  const box = new Map<number, number[]>()
  const first = kit?.first ?? 0, last = kit ? kit.first + kit.count : 0
  for (let v = first; v < last; v++) {
    const row = info.getY(v)
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v)
    const b = box.get(row)
    if (!b) { box.set(row, [x, y, z, x, y, z]); continue }
    if (x < b[0]) b[0] = x
    if (y < b[1]) b[1] = y
    if (z < b[2]) b[2] = z
    if (x > b[3]) b[3] = x
    if (y > b[4]) b[4] = y
    if (z > b[5]) b[5] = z
  }
  const number = new Map(rooms.map((r, n) => [r.name, n]))
  const runOf = new Map<number, number>()
  // a sphere round each kit thing, by its run, and round each area
  const round = (b: number[]) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2]
  const things = new Map<number, number[][]>()
  for (const [row, b] of box) {
    const r = roomAt(rooms, [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2])
    const k = r ? FIRST + number.get(r.name)! : OUTDOORS
    runOf.set(row, k)
    things.set(k, [...(things.get(k) ?? []), round(b)])
  }
  const runs = FIRST + rooms.length
  const run = (v: number) => (v < first || v >= last ? SHELL : runOf.get(info.getY(v))!)
  const places = areas?.count ?? 1
  const areaOf = (v: number) => (areas ? Math.round(areas.of[v]) : 0)
  const areaBox = Array.from({ length: places }, () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
  if (areas) for (let v = 0; v < pos.count; v++) {
    const b = areaBox[areaOf(v)], at = [pos.getX(v), pos.getY(v), pos.getZ(v)]
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], at[k]); b[k + 3] = Math.max(b[k + 3], at[k]) }
  }

  // every group's triangles put in their areas, and in each area in its runs; each group's cells, one for each area and
  // run that holds any, in that order, [start, count] in the full order
  const full = new Uint32Array(out.length)
  type Cell = { area: number; run: number; start: number; count: number }
  const spans = geo.groups.map(g => {
    const count = new Map<number, number>()
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const c = areaOf(out[i]) * runs + run(out[i])
      count.set(c, (count.get(c) ?? 0) + 3)
    }
    const cells: Cell[] = []
    const put = new Map<number, number>()
    let at = g.start
    for (const c of [...count.keys()].sort((a, b) => a - b)) {
      cells.push({ area: Math.floor(c / runs), run: c % runs, start: at, count: count.get(c)! })
      put.set(c, at)
      at += count.get(c)!
    }
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const c = areaOf(out[i]) * runs + run(out[i])
      const p = put.get(c)!
      full[p] = out[i]; full[p + 1] = out[i + 1]; full[p + 2] = out[i + 2]
      put.set(c, p + 3)
    }
    return cells
  })
  out.set(full)
  index.needsUpdate = true

  // a room's runs, `hops` steps out: the shell, every room within them, the outdoors where they reach it
  const seen = (room: string, hops: number) => {
    const w = within(rooms, room, hops)
    return [SHELL, ...w.rooms.map(n => FIRST + number.get(n)!), ...(w.outdoors ? [OUTDOORS] : [])]
  }
  const every = Array.from({ length: runs }, (_, k) => k)

  // what is counted: each run's triangles over every group, and the vertices the index reaches, all of it and what is drawn
  const names = ['shell', 'outdoors', ...rooms.map(r => r.name)]
  const trisOf = every.map(k => spans.reduce((n, cells) => cells.reduce((m, c) => m + (c.run === k ? c.count : 0), n), 0) / 3)
  const marked = new Uint8Array(pos.count)
  const reached = (from: Uint32Array, ranges: [number, number][]) => {
    marked.fill(0)
    let n = 0
    for (const [start, count] of ranges) for (let i = start; i < start + count; i++) if (!marked[from[i]]) { marked[from[i]] = 1; n++ }
    return n
  }
  const total = { tris: out.length / 3, verts: reached(full, [[0, out.length]]) }
  let counted: Stats = { room: undefined, runs: names.map((name, k) => ({ name, tris: trisOf[k], drawn: true })), tris: total.tris, verts: total.verts, total }

  // what the rooms draw: the room, the hops and the far rooms last shown, one string, and the runs they draw
  let shown: string | null = null
  let room: string | undefined
  const which = new Uint8Array(runs).fill(1)
  // what the areas draw: each area kept, all of them until `keep` says
  const kept = new Uint8Array(places).fill(1)
  // the index written again: each group's cells whose area is kept and whose run is drawn
  const write = () => {
    index.clearUpdateRanges()
    geo.groups.forEach((g, n) => {
      let at = g.start
      for (const c of spans[n]) {
        if (!kept[c.area] || !which[c.run]) continue
        out.set(full.subarray(c.start, c.start + c.count), at)
        at += c.count
      }
      g.count = at - g.start
      if (g.count) index.addUpdateRange(g.start, g.count)
    })
    index.needsUpdate = true
    const ranges = geo.groups.map((g): [number, number] => [g.start, g.count])
    counted = {
      room,
      runs: names.map((name, k) => ({ name, tris: trisOf[k], drawn: !!which[k] })),
      tris: geo.groups.reduce((n, g) => n + g.count, 0) / 3,
      verts: reached(out, ranges),
      total,
    }
  }
  return {
    // what the last `show` and `keep` drew, and what the whole place holds
    stats: (): Stats => counted,
    show(at: string | undefined, hops: number, far: string[]): number[][] {
      const key = [at ?? '', hops, ...far].join('\n')
      if (key === shown) return []
      shown = key
      room = at
      const gone = far.map(n => FIRST + number.get(n)!)
      const runsShown = (at === undefined ? every : seen(at, hops)).filter(k => !gone.includes(k))
      const came = runsShown.filter(k => !which[k]).flatMap(k => things.get(k) ?? [])
      which.fill(0)
      for (const k of runsShown) which[k] = 1
      write()
      return came
    },
    // the areas drawn, `now[n]` 1 for area n
    keep(now: Uint8Array): number[][] {
      let same = true
      for (let n = 0; n < places; n++) if (now[n] !== kept[n]) { same = false; break }
      if (same) return []
      const came = areaBox.filter((b, n) => now[n] && !kept[n] && b[0] <= b[3]).map(round)
      kept.set(now)
      write()
      return came
    },
  }
}
