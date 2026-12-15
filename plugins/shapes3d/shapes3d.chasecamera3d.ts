// shapes3d's mod for chasecamera3d (`addons/scenemanager`'s mods), the page's. A scene with `world.chasecamera3d.mods:
// { reach: ['shapes3d'] }` keeps chasecamera3d's eye out of shapes3d's shapes. The ground is terrain3d's, its own mod.
//
// `reach(plugins, from, dir, far, k)` is how far along the unit `dir` from `from`, within `far`, a ball of `k.radius`
// metres stands before it touches a shape: chasecamera3d's eye is that ball, on an arm out from its pivot. It reads the
// shapes off the rows this page holds, and the files `world.shapes3d.shapes` names, as the page's other shapes3d mods do,
// and meets each by its word's own behavior, the line met by the shape taken `k.radius` wider:
//   box         `lineBox`, grown on every side.
//   cylinder    hitscan3d's `cylinder`, wider and longer at both ends.
//   plane, hyperplane   a surface with no thickness, `linePlane` and `lineHyperplane` on the surface taken `k.radius` off
//               toward the side the line starts on, its edges `k.radius` wider; a start nearer than that is stopped at once
//               by a line that goes nearer and let go by one that goes away.
// A start inside a shape taken that wide is 0. A shape of any other word (`triangles`) throws, naming its kind and word.
// `k.step` is not read: a shape's meeting is worked out whole.
import type { Row, W } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import * as math from '#plugins/math/math.sim.ts'
import { cylinder } from '#plugins/hitscan3d/hitscan3d.sim.ts'
import type { Ball } from '#plugins/chasecamera3d/chasecamera3d.plugin.ts'
import { lineBox, lineHyperplane, linePlane, across, kept, rotate, type Placed } from './shapes3d.sim.ts'

type Hit = { t: number; normal: number[] }
type Meet = (shape: any, from: number[], dir: number[], far: number, grow: number) => Hit | undefined

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

// A surface with no thickness, through `at` facing `n` (unit), kept `grow` off by a ball: where the line meets the surface
// taken `grow` toward the side the line starts on (the line moved the other way instead, which meets it at the same
// distance along), by `meet`, the surface's own. A start nearer than `grow` is stopped at once when the line goes nearer
// and the surface is under it, and not at all when it goes away.
function standoff(meet: Meet, shape: unknown, at: number[], n: number[], from: number[], dir: number[], far: number, grow: number): Hit | undefined {
  const along = dot(n, sub(from, at))
  const side = along >= 0 ? 1 : -1
  const normal = n.map(c => c * side)
  if (side * along < grow) {
    if (dot(normal, dir) >= 0) return undefined
    return meet(shape, from, normal.map(c => -c), side * along + 1e-9, grow) ? { t: 0, normal } : undefined
  }
  const hit = meet(shape, [from[0] - normal[0] * grow, from[1] - normal[1] * grow, from[2] - normal[2] * grow], dir, far, grow)
  return hit ? { t: hit.t, normal } : undefined
}

const behaviors: Record<string, Meet> = {
  box: lineBox,
  cylinder: (c, from, dir, far, grow) => cylinder(from, dir, far, c.pos, c.radius + grow, c.pos[1] - grow, c.pos[1] + c.height + grow),
  plane(p, from, dir, far, grow) {
    const s = math.sin(p.yaw), c = math.cos(p.yaw), l = math.hypot(1, p.slope)
    return standoff(linePlane, p, p.pos, [(-p.slope * s) / l, 1 / l, (-p.slope * c) / l], from, dir, far, grow)
  },
  hyperplane: (h, from, dir, far, grow) => standoff(lineHyperplane, h, h.pos, rotate(h.rot, [0, 1, 0]), from, dir, far, grow),
}

// How far along `dir` the ball of `grow` stands before it touches the shape, undefined within `far` when it does not. A
// line that meets a convex thing both ahead and behind, however far, starts inside it: 0.
function stop(p: Placed, from: number[], dir: number[], far: number, grow: number): number | undefined {
  const meet = behaviors[p.word]
  if (!meet) throw new Error(`chasecamera3d's reach has no behavior for ${p.kind}, a shape of the word ${p.word}: it knows ${Object.keys(behaviors).join(', ')}`)
  const shape = p.shape[p.word]
  const ahead = meet(shape, from, dir, Infinity, grow)
  if (!ahead) return undefined
  if (meet(shape, from, dir.map(c => -c), Infinity, grow)) return 0
  return ahead.t <= far ? ahead.t : undefined
}

// The shapes the ball may touch: those whose footprint is within its reach of the line's path over the ground. A box
// taken `grow` wider reaches `grow`·√2 past its corner, and a ball over a tilted plane stands `grow` out of it, so `3 · grow`,
// more than the 1 + √2 either needs, is added to every shape's reach.
function near(w: W, from: number[], dir: number[], far: number, grow: number): Placed[] {
  const ex = dir[0] * far, ez = dir[2] * far, len2 = ex * ex + ez * ez
  const k = kept(w, 'chasecamera3d')
  return across(k, from, dir, far, 3 * grow).filter(n => {
    const { x, z, reach } = k.middles[n]
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - from[0]) * ex + (z - from[2]) * ez) / len2)) : 0
    return math.hypot(x - (from[0] + ex * t), z - (from[2] + ez * t)) <= reach + 3 * grow
  }).map(n => k.placed[n])
}

export function reach(plugins: Plugins, from: number[], dir: number[], far: number, k: Ball): number {
  const wire = plugins.wire
  const w = {
    world: wire.scene.world ?? {},
    all: (kind: string) => wire.rows.filter(r => r.kind === kind),
    get: (id: number) => wire.rows.find(r => r.id === id),
    find: (kind: string, pred: (r: Row) => boolean = () => true) => wire.rows.find(r => r.kind === kind && pred(r)),
  } as unknown as W
  let best = far
  for (const p of near(w, from, dir, far, k.radius)) {
    const t = stop(p, from, dir, best, k.radius)
    if (t !== undefined && t < best) best = t
  }
  return best
}
