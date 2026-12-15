// shapes3d's mod for plants3d (`addons/scenemanager`'s mods): shapes3d's shapes as what plants grow on. A scene with
// `world.plants3d.mods: { solids: ['shapes3d'], seen: ['shapes3d'], behaviors: ['shapes3d'] }` keeps every plant out of
// its shapes, and a plant whose sheet asks for it clings to them, seeks them and senses them (`plants3d.turtle.ts`).
//
// `solids(w)` is every shape of the truth (`shapes`, which leaves out the spaces) as `{ id, word, shape }`, its row's id
// (a shapes file's counting down from −1), its word and its numbers, a plane's and
// a hyperplane's with its kind's look's `thick`; `seen(plugins)` the same off the rows this page holds, where each one's
// last step left it, with this module's url, which plants3d's workers load for its `behaviors()`.
//
// `behaviors()`, each word's `near(shape, p)`: the nearest point of its surface to `p`, the surface's way out there, and
// how far, below 0 inside it; and `shift(shape, by)`, the shape moved by `by`, its `pos` moved:
//   box         the box, its foot's middle at `pos`, turned by `yaw`.
//   cylinder    upright, its foot's middle at `pos`, its side, its top and its foot.
//   plane, hyperplane   the slab its look's `thick` deep under its surface, as solids draws it and box3d stands it.
// A plane's or a hyperplane's kind with no look's `thick` throws, naming the kind.
import type { Row, W } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import type { Behavior, Seen, Solid } from '#plugins/plants3d/plants3d.sim.ts'
import * as math from '#plugins/math/math.sim.ts'
import { rotate, shapes, type Box, type Cylinder, type Hyperplane, type Kind, type Plane } from './shapes3d.sim.ts'

type V = [number, number, number]
// This module, which plants3d's workers load to meet the shapes. It names its own file as a `new URL`, so the static
// site's bundle finds it as a task of a worker and writes it as a file.
const HERE = new URL('./shapes3d.plants3d.ts', import.meta.url).href

const add = (a: number[], b: number[], s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// A box turned any way: its middle, its three axes (unit, square) and its half size along each.
type Oriented = { mid: number[]; axes: number[][]; half: number[] }

function nearOriented(o: Oriented, p: number[]) {
  const d = add(p, o.mid, -1)
  const q = o.axes.map(a => dot(d, a))
  const toWorld = (l: number[]): V => add(add(add(o.mid, o.axes[0], l[0]), o.axes[1], l[1]), o.axes[2], l[2])
  const dirWorld = (l: number[]): V => add(add(scale3(o.axes[0], l[0]), o.axes[1], l[1]), o.axes[2], l[2])
  const c = q.map((v, k) => Math.max(-o.half[k], Math.min(o.half[k], v)))
  const out = q.map((v, k) => v - c[k])
  const gap = math.hypot(out[0], out[1], out[2])
  if (gap > 0) return { at: toWorld(c), normal: dirWorld(out.map(v => v / gap)), gap }
  // inside: out through the nearest face
  let k = 0
  for (let j = 1; j < 3; j++) if (o.half[j] - Math.abs(q[j]) < o.half[k] - Math.abs(q[k])) k = j
  const sign = q[k] < 0 ? -1 : 1
  const at = q.slice()
  at[k] = sign * o.half[k]
  const n = [0, 0, 0]
  n[k] = sign
  return { at: toWorld(at), normal: dirWorld(n), gap: -(o.half[k] - Math.abs(q[k])) }
}
const scale3 = (a: number[], s: number): V => [a[0] * s, a[1] * s, a[2] * s]

// Across and along the ground for a turn of `yaw`: across is (cos yaw, 0, −sin yaw), along (sin yaw, 0, cos yaw).
const across = (yaw: number): V => [math.cos(yaw), 0, -math.sin(yaw)]
const lengthOf = (yaw: number): V => [math.sin(yaw), 0, math.cos(yaw)]

// A slab `thick` deep under a surface: its middle, its axes and its half size.
function slab(mid: number[], x: number[], n: number[], z: number[], sx: number, sz: number, thick: number): Oriented {
  return { mid: add(mid, n, -thick / 2), axes: [x, n, z], half: [sx / 2, thick / 2, sz / 2] }
}

// Every word's shape stands at its `pos`, so each moves by moving it.
const shift = (shape: { pos: number[] }, by: number[]) => ({ ...shape, pos: add(shape.pos, by) })

const box: Behavior = {
  shift,
  near: (b: Box, p) => nearOriented({ mid: add(b.pos, [0, b.size[1] / 2, 0]), axes: [across(b.yaw), [0, 1, 0], lengthOf(b.yaw)], half: b.size.map(v => v / 2) }, p),
}

const plane: Behavior = {
  shift,
  near(pl: Plane & { thick: number }, p) {
    const t = math.atan(pl.slope), ct = math.cos(t), st = math.sin(t), z = lengthOf(pl.yaw)
    const along: V = [z[0] * ct, st, z[2] * ct], n: V = [-z[0] * st, ct, -z[2] * st]
    return nearOriented(slab(pl.pos, across(pl.yaw), n, along, pl.size[0], pl.size[1] / ct, pl.thick), p)
  },
}

const hyperplane: Behavior = {
  shift,
  near: (h: Hyperplane & { thick: number }, p) =>
    nearOriented(slab(h.pos, rotate(h.rot, [1, 0, 0]), rotate(h.rot, [0, 1, 0]), rotate(h.rot, [0, 0, 1]), h.size[0], h.size[1], h.thick), p),
}

const cylinder: Behavior = {
  shift,
  near(c: Cylinder, p) {
    const dx = p[0] - c.pos[0], dz = p[2] - c.pos[2], y = p[1] - c.pos[1]
    const rr = math.hypot(dx, dz)
    const u: V = rr > 1e-9 ? [dx / rr, 0, dz / rr] : [1, 0, 0]
    const r = Math.min(rr, c.radius), cy = Math.max(0, Math.min(c.height, y))
    const or = rr - r, oy = y - cy
    const gap = math.hypot(or, oy)
    if (gap > 0) {
      const at = add(add(c.pos, u, r), [0, cy, 0])
      return { at, normal: scale3(add(p, at, -1), 1 / gap), gap }
    }
    // inside: out through the nearest of its side, its top and its foot
    const side = c.radius - rr, top = c.height - y, foot = y
    if (side <= top && side <= foot) return { at: add(add(c.pos, u, c.radius), [0, y, 0]), normal: u, gap: -side }
    if (top <= foot) return { at: [p[0], c.pos[1] + c.height, p[2]], normal: [0, 1, 0], gap: -top }
    return { at: [p[0], c.pos[1], p[2]], normal: [0, -1, 0], gap: -foot }
  },
}

export const behaviors = (): Record<string, Behavior> => ({ box, cylinder, plane, hyperplane })

function solidsOf(w: W): Solid[] {
  const kinds = (w.world.shapes3d?.kinds ?? {}) as Record<string, Kind>
  return shapes(w).map(p => {
    const shape = p.shape[p.word]
    if (p.word !== 'plane' && p.word !== 'hyperplane') return { id: p.id, word: p.word, shape }
    const thick = kinds[p.kind]?.look?.thick
    if (thick === undefined) throw new Error(`shapes3d kind ${p.kind} is a ${p.word}, which a plant meets as the slab solids draws of its look's thick, and it gives no look with thick`)
    return { id: p.id, word: p.word, shape: { ...shape, thick } }
  })
}

export const solids = (w: W): Solid[] => solidsOf(w)

export function seen(plugins: Plugins): Seen {
  const wire = plugins.wire
  const w = {
    world: wire.scene.world ?? {},
    all: (kind: string) => wire.rows.filter(r => r.kind === kind),
    get: (id: number) => wire.rows.find(r => r.id === id),
    find: (kind: string, pred: (r: Row) => boolean = () => true) => wire.rows.find(r => r.kind === kind && pred(r)),
  } as unknown as W
  return { solids: solidsOf(w), url: HERE }
}
