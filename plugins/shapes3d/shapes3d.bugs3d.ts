// shapes3d's mod for bugs3d (`addons/scenemanager`'s mods): shapes3d's shapes as what bugs land on. A scene with
// `world.bugs3d.mods: { perches: ['shapes3d'], behaviors: ['shapes3d'] }` lets every bug land on its shapes.
//
// `perches(w)` is every shape of the truth (`shapes`, which leaves out the spaces) as `{ <word>: { … } }`.
//
// `behaviors()`, each word's `spot(shape, u, v)`: a point of the face a bug lands on, for two numbers from 0 to 1, and
// the way out of it there:
//   box         its top, `u` across and `v` along it, turned by `yaw`.
//   cylinder    its top, `u` the share of its area from the middle out and `v` the way round.
//   plane       its face, `u` across and `v` along its length, up its `slope`.
//   hyperplane  its face, `u` across and `v` along it, turned by `rot`.
// and its `meet(shape, from, dir, far)`: where a web's thread from `from` along unit `dir` first meets it within
// `far`, and the face's way out there, a web's hold: `lineBox`, hitscan3d's `cylinder` (its sides and both ends),
// `linePlane` and `lineHyperplane`, none of them grown.
//
// `guides(w)` is every `point` of the `points` of a shapes3d kind whose `data` gives a `bugs3d` block, `{ at }`, in
// the world: the points a bug whose `flight.toward` is `guides` flies to. `paths(w)` is every `line` and `spline` of
// such a kind, `{ points }`, its places in the world in order: the ways a swarm's `trail` follows. A point is in its
// shape's own frame (metres: x across, y up from its foot, z along its length), moved and turned with its row, as
// crowd3d's paths are (`shapes3d.crowd3d.ts`). A kind laid down only for its points lists no `activities`, `[]`, so it
// stands in nothing's way.
import type { Row, W } from '#engine/engine.ts'
import type { Behavior, Guide, Solid, V } from '#plugins/bugs3d/bugs3d.sim.ts'
import * as math from '#plugins/math/math.sim.ts'
import { cylinder as lineCylinder } from '#plugins/hitscan3d/hitscan3d.sim.ts'
import { lineBox, lineHyperplane, linePlane, rotate, shapes, type Box, type Cylinder, type Hyperplane, type Kind, type Plane } from './shapes3d.sim.ts'

// Across and along the ground for a turn of `yaw`: across is (cos yaw, 0, −sin yaw), along (sin yaw, 0, cos yaw), as
// shapes3d lays a box and a plane.
const across = (yaw: number): V => [math.cos(yaw), 0, -math.sin(yaw)]
const lengthOf = (yaw: number): V => [math.sin(yaw), 0, math.cos(yaw)]
const at = (o: number[], a: number[], x: number, b: number[], z: number, up = 0): V => [o[0] + a[0] * x + b[0] * z, o[1] + up + a[1] * x + b[1] * z, o[2] + a[2] * x + b[2] * z]

const box: Behavior = {
  meet: (b: Box, from, dir, far) => lineBox(b, from, dir, far, 0),
  spot: (b: Box, u, v) => ({ at: at(b.pos, across(b.yaw), (u - 0.5) * b.size[0], lengthOf(b.yaw), (v - 0.5) * b.size[2], b.size[1]), normal: [0, 1, 0] }),
}

const cylinder: Behavior = {
  meet: (c: Cylinder, from, dir, far) => lineCylinder(from, dir, far, c.pos, c.radius, c.pos[1], c.pos[1] + c.height),
  spot(c: Cylinder, u, v) {
    const r = c.radius * Math.sqrt(u), a = 2 * Math.PI * v
    return { at: [c.pos[0] + r * math.cos(a), c.pos[1] + c.height, c.pos[2] + r * math.sin(a)], normal: [0, 1, 0] }
  },
}

const plane: Behavior = {
  meet: (p: Plane, from, dir, far) => linePlane(p, from, dir, far, 0),
  spot(pl: Plane, u, v) {
    const t = math.atan(pl.slope), ct = math.cos(t), st = math.sin(t), z = lengthOf(pl.yaw)
    const along: V = [z[0] * ct, st, z[2] * ct], n: V = [-z[0] * st, ct, -z[2] * st]
    return { at: at(pl.pos, across(pl.yaw), (u - 0.5) * pl.size[0], along, ((v - 0.5) * pl.size[1]) / ct), normal: n }
  },
}

const hyperplane: Behavior = {
  meet: (h: Hyperplane, from, dir, far) => lineHyperplane(h, from, dir, far, 0),
  spot: (h: Hyperplane, u, v) => ({
    at: at(h.pos, rotate(h.rot, [1, 0, 0]), (u - 0.5) * h.size[0], rotate(h.rot, [0, 0, 1]), (v - 0.5) * h.size[1]),
    normal: rotate(h.rot, [0, 1, 0]) as V,
  }),
}

export const behaviors = (): Record<string, Behavior> => ({ box, cylinder, plane, hyperplane })

export const perches = (w: W): Solid[] => shapes(w).map(p => ({ [p.word]: p.shape[p.word] }))

// A place of the shape's own frame in the world, by its row's place and yaw.
function toWorld(row: Row, p: number[]): V {
  const yaw = row.data.yaw ?? 0
  const c = math.cos(yaw), sn = math.sin(yaw)
  const [x, y, z] = row.data.pos
  return [x + p[0] * c + p[2] * sn, y + p[1], z - p[0] * sn + p[2] * c]
}

// Every point of every row of a kind whose `data` gives a `bugs3d` block.
function marked(w: W): { row: Row; point: Record<string, any> }[] {
  const kinds = (w.world.shapes3d?.kinds ?? {}) as Record<string, Kind>
  const out: { row: Row; point: Record<string, any> }[] = []
  for (const [kind, k] of Object.entries(kinds)) {
    if (!(k.data as { bugs3d?: unknown } | undefined)?.bugs3d) continue
    for (const row of w.all(kind)) for (const point of Object.values(k.points ?? {})) out.push({ row, point })
  }
  return out
}

export const guides = (w: W): Guide[] => marked(w).filter(m => m.point.point).map(m => ({ at: toWorld(m.row, m.point.point.at) }))

export const paths = (w: W): { points: V[] }[] =>
  marked(w).flatMap(m => (m.point.line ? [[m.point.line.from, m.point.line.to]] : m.point.spline ? [m.point.spline.points] : []).map(ps => ({ points: ps.map((p: number[]) => toWorld(m.row, p)) })))
