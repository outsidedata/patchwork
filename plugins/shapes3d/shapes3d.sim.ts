// shapes3d: shapes standing in the world, held on the server. It is the one place a game says what
// stands in the way, and every plugin that asks what is in the way reads it in the same words. It has
// no row and draws nothing: its mods hand its shapes, and each of its words' behaviors, to the plugins
// that ask.
//
// Its numbers are the scene's `world.shapes3d`:
//   kinds  `{ <kind>: { shape: { <word>: { … } }, look?, surface? } }`: every row of the kind is a thing
//          of that word, of its numbers. `look` `{ colour, roughness?, opacity?, sides?, thick?, map?,
//          scale? }`, when given, is how solids draws it, a plain shape of that paint, see-through when its
//          `opacity` is below 1, a picture laid on it when
//          it names a `map`, or, with `look` in place of a colour, a material of the scene's one
//          shader (`shapes3d.solids.ts`), and box3d stands a cylinder and a plane as that
//          same solid (`shapes3d.box3d.ts`). `surface` is what box3d's bodies meet on it, Box3D's
//          b3SurfaceMaterial fields (`friction`, `restitution`, `rollingResistance`, …), Box3D's own
//          where left out. A kind that gives
//          `activities` is a space: its rows offer motion3d those activities, at its `priority`,
//          with the constraints its `points` name (`shapes3d.motion3d.ts`), carrying its `data`, `{
//          <plugin>: { … } }`, keyed by the plugin each block is for and passed on untouched (motion3d
//          reads `data.motion3d.autoChange`), and stand in nothing's
//          way: `shapes` leaves them out, and so does every mod here that reads it; a space is not
//          drawn. Only motion3d's `spaces`, crowd3d's `paths` and lod3d's points read them. A space
//          is only where an activity is offered; a thing in the way there is a kind of its own.
//          A kind whose `data` gives `flight3d: { rise }` is an updraft (`shapes3d.flight3d.ts`).
//   shapes `[name, …]`: shapes files, each the catalogue name of a `json` entry (`preload` it) of `{ kinds,
//          shapes }`: `kinds` as above, and `shapes` `[{ kind, pos, yaw }]`, each a shape of its kind standing
//          where it says, with no row (a baked level's walls and floors).
//   square, drop  what shapes3d keeps for the plugins that ask what is in the way, and the shapes each is
//          never handed (`kept`, below).
//   mods   `{ height?, shapes?, carry? }`: `height`, one, the ground the shapes stand over, `(w, x, z) → y`, for
//          `ground` and walker's ground (`shapes3d.walker.ts`); terrain3d's land, `terrain3d.shapes3d.ts`.
//          With none, the ground is flat at y = 0. `shapes`, many, `(world) → [name, …]`: more shapes files
//          by their catalogue names, from the plugin that makes the scene's place (world3d's,
//          `world3d.shapes3d.ts`), read after `shapes`. `carry`, many, `(w) → { count, at(bone) }`: a file's
//          shape whose entry names a `bone` (a door's leaf on its hinge) stands where `at(bone)` puts it, turned
//          `turn` radians round up through `pivot` and moved `slide`, or as filed where it says undefined; `count`
//          goes up each time one of its bones moves, and `moves` counts it, so walker's and kinematics3d's grounds
//          read the shapes again (world3d's, `world3d.shapes3d.ts`).
// A row of one of these kinds carries `pos` [x, y, z] metres and `yaw` radians, as every row solids
// draws does, and stands where it was put: walker takes the shapes as fixed and asks for them once a
// tile; a hyperplane's row carries `pos` and `rot` in place of `yaw`. A rule moves one with
// `move(w, row, pos, turn)`, `turn` its new `yaw`, or for a hyperplane its new `rot`, and nothing else
// writes its place: `move` keeps where it stood before on the row, `was` [x, y, z, …turn] (so a kind
// whose rows move gives `was: null` in its prefab), and counts the truth's moves (`moves(w)`), so
// walker's and kinematics3d's grounds read the shapes again, and both carry a body standing on a moved
// one with it (`carried`, below; `shapes3d.walker.ts`'s and `shapes3d.kinematics3d.ts`' `footing`). A
// kind whose rows move gives `was` in its prefab, which is how the shapes that may move are known; a
// body is carried by how far its floor has moved since the body was last carried, kept on the body's own
// row, so a floor whose rule stops calling `move` carries nothing more. `turnOf(row)` is a row's turn as
// a quaternion, its `rot`, or its `yaw` about up.
//
// Its words, `words`, each what a thing of the word is in the world and the sums shapes3d answers of it:
//   cylinder  `{ radius, height }`: upright, its foot's middle at the row's `pos`, `radius` metres round
//             and `height` tall: `{ cylinder: { pos, radius, height } }`.
//   box       `{ size: [x, y, z] }`: its foot's middle at the row's `pos`, `x` metres across and `z`
//             long on the ground, `y` tall, turned by the row's `yaw`, its length along (sin yaw,
//             cos yaw): `{ box: { pos, size, yaw } }`.
//   plane     `{ size: [x, z], tilt? }`: a surface with no thickness, its middle at the row's `pos`, `x`
//             metres across and `z` long on the ground, turned by the row's `yaw`; flat, or with `tilt`
//             radians rising along its length, so a tilted plane is a ramp: `{ plane: { pos, size, yaw,
//             slope } }`, `slope` the tilt's rise a metre, 0 when flat. A plane is stood on and shot,
//             and is never in the way: walker, cover3d and nav3d are never handed one.
//   hyperplane  `{ size: [x, z] }`: a surface with no thickness, its middle at the row's `pos`, `x` metres
//             across and `z` long, turned by the row's `rot` [x, y, z, w], a unit quaternion and the
//             whole of its turn, so a row tilts, rolls and turns it as the game runs: lying face up, `x`
//             along the world's x and `z` along its z, when `rot` is [0, 0, 0, 1]. `{ hyperplane: { pos,
//             size, rot } }`. Stood on where its face is over a point and shot, and never in the way, as
//             a plane is; a body on one tilted past its `maxSlope` slides off it by walker's own rule.
//   triangles  `{ triangles }`: any triangles, each its three corners [x, y, z]: `{ triangles: {
//             triangles } }`.
// A kind of a word none of these is throws, naming the kind and the word.
//
// Each word answers for its own top, `top(shape, x, z)`: the height of the surface a body stands on over
// (x, z), or undefined where the shape does not cover it. A cylinder and a box are flat at the height of
// their top, `pos` y + `height` or `size` y; a plane is at `pos` y at its middle, risen by `slope` a
// metre along its length. `base(shape)` is the height a cylinder's or a box's underside starts at,
// `pos` y, for walker's ground, which walks a body round what stands between its feet and its head; a
// plane has none.
//
// `shapes(w)` is every one but the spaces, `{ id, kind, word, shape }`, the shape its numbers under its
// word.
// `near(w, x, z, r)` is those whose footprint on the ground reaches within r of (x, z), but planes;
// `along(w, from, dir, far)` those whose footprint the line's path over the ground may cross within
// `far`. `land(w)` is the ground under the shapes, the `height` mod's, or 0 everywhere.
// hitscan3d, walker and cover3d have `cylinder` of their own, and shapes3d delivers each of them `box`,
// and hitscan3d `plane`, whose sums are here: `corners(box)` its footprint's corners in
// order round it, `lineBox` where a line meets it, `behind` where a body stands hidden behind it,
// `linePlane` where a line meets a plane, `lineHyperplane` where a line meets a hyperplane, and
// `rotate(q, v)`, `conj(q)` and `mul(a, b)` the quaternion sums a hyperplane is turned by.
//
// Its mods, each named by the plugin that asks: `shapes3d.hitscan3d.ts` (`solids`, `behaviors`),
// `shapes3d.walker.ts` (`fixed`, `behaviors`, and `ground`, the ground a body walks for a rule),
// `shapes3d.cover3d.ts` (`solids`, `behaviors`), `shapes3d.nav3d.ts` (`solids`, each shape's footprint),
// `shapes3d.box3d.ts` (`fixed`, each shape a thing in box3d's world that never moves),
// `shapes3d.motion3d.ts` (`spaces`, the shapes that hold a point and the activities they offer),
// `shapes3d.crowd3d.ts` (`paths`, the lines and splines crowd3d's people walk, played as each kind's
// `data.crowd3d` says) and `shapes3d.solids.ts` (`models`, the page's).
import type { Row, W } from '#engine/engine.ts'
import type { Material } from '#plugins/box3d/box3d.sim.ts'
import { mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import * as math from '#plugins/math/math.sim.ts'
import { json } from '#plugins/loader/loader.sim.ts'

export type Cylinder = { pos: number[]; radius: number; height: number }
export type Box = { pos: number[]; size: number[]; yaw: number }
export type Plane = { pos: number[]; size: number[]; yaw: number; slope: number }
export type Hyperplane = { pos: number[]; size: number[]; rot: number[] }
export type Triangles = { triangles: number[][][] }
// A shape where it stands: its row's id (a file's count down from -1), its kind's name and its kind, the kind's word
// and the shape placed.
export type Placed = { id: number; kind: string; k: Kind; word: string; shape: Record<string, any> }
export type Kind = {
  shape: Record<string, any>
  look?: { colour?: string; look?: string; roughness?: number; opacity?: number; sides?: number; thick?: number; map?: string; scale?: number }
  surface?: Partial<Material>
  activities?: string[]
  priority?: number
  points?: Record<string, Record<string, any>>
  data?: Record<string, unknown>
}

// What shapes3d knows of a word: a thing of it in the world, from its kind's numbers and its row; how
// far a point stands from its footprint, 0 within it; its footprint's middle and the most the footprint
// reaches from it; its top over a point, undefined where it does not cover it; and where its underside
// starts, for a thing that stands in the way, which a plane never is.
type Word = {
  place(numbers: any, row: Row): any
  gap(shape: any, x: number, z: number): number
  middle(shape: any): { x: number; z: number; reach: number }
  top(shape: any, x: number, z: number): number | undefined
  base?(shape: any): number
}

// A point in a turned shape's own frame: across it, and along its length.
const local = (s: { pos: number[]; yaw: number }, x: number, z: number) => {
  const c = math.cos(s.yaw), n = math.sin(s.yaw)
  const rx = x - s.pos[0], rz = z - s.pos[2]
  return [rx * c - rz * n, rx * n + rz * c]
}

// A vector turned by the unit quaternion q [x, y, z, w].
export function rotate(q: number[], v: number[]): number[] {
  const [qx, qy, qz, qw] = q
  const tx = 2 * (qy * v[2] - qz * v[1]), ty = 2 * (qz * v[0] - qx * v[2]), tz = 2 * (qx * v[1] - qy * v[0])
  return [v[0] + qw * tx + (qy * tz - qz * ty), v[1] + qw * ty + (qz * tx - qx * tz), v[2] + qw * tz + (qx * ty - qy * tx)]
}
// The turn back of a unit quaternion.
export const conj = (q: number[]) => [-q[0], -q[1], -q[2], q[3]]
// The turn `b` then the turn `a`.
export function mul(a: number[], b: number[]): number[] {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ]
}
// A turn of `yaw` radians about up, as a quaternion.
const aboutUp = (yaw: number) => [0, math.sin(yaw / 2), 0, math.cos(yaw / 2)]
export const turnOf = (row: Row): number[] => (row.data.rot as number[] | undefined) ?? aboutUp((row.data.yaw as number | undefined) ?? 0)

// A hyperplane's axes in the world: across, its face's up, and along.
const axes = (h: Hyperplane) => ({ u: rotate(h.rot, [1, 0, 0]), n: rotate(h.rot, [0, 1, 0]), v: rotate(h.rot, [0, 0, 1]) })
// A hyperplane's four corners in the world, in order round it.
const hyperCorners = (h: Hyperplane) => {
  const { u, v } = axes(h), hx = h.size[0] / 2, hz = h.size[1] / 2
  return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => [0, 1, 2].map(i => h.pos[i] + u[i] * a + v[i] * b))
}
// How far (x, z) stands from a convex outline on the ground, its points [x, z] in order round it; 0
// within it. An outline seen edge on, its points in a line, is that line.
function gapTo(points: number[][], x: number, z: number): number {
  let inside = true, sign = 0, best = Infinity
  for (let i = 0; i < points.length; i++) {
    const [ax, az] = points[i], [bx, bz] = points[(i + 1) % points.length]
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)) : 0
    best = Math.min(best, math.hypot(x - (ax + ex * t), z - (az + ez * t)))
    const cross = ex * (z - az) - ez * (x - ax)
    if (cross !== 0) {
      if (sign === 0) sign = Math.sign(cross)
      else if (Math.sign(cross) !== sign) inside = false
    }
  }
  return inside && sign !== 0 ? 0 : best
}

// Where the upright line over (x, z) meets a triangle, its height there; undefined where it misses it or
// the triangle stands on edge.
const overTriangle = (t: number[][], x: number, z: number): number | undefined => {
  const [a, b, c] = t
  const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
  if (Math.abs(d) < 1e-12) return undefined
  const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d
  const l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
  const l3 = 1 - l1 - l2
  return l1 >= 0 && l2 >= 0 && l3 >= 0 ? l1 * a[1] + l2 * b[1] + l3 * c[1] : undefined
}

export const words: Record<string, Word> = {
  cylinder: {
    place: (n, row): Cylinder => ({ pos: row.data.pos, radius: n.radius, height: n.height }),
    gap: (c: Cylinder, x, z) => Math.max(0, math.hypot(x - c.pos[0], z - c.pos[2]) - c.radius),
    middle: (c: Cylinder) => ({ x: c.pos[0], z: c.pos[2], reach: c.radius }),
    top: (c: Cylinder, x, z) => (math.hypot(x - c.pos[0], z - c.pos[2]) <= c.radius ? c.pos[1] + c.height : undefined),
    base: (c: Cylinder) => c.pos[1],
  },
  box: {
    place: (n, row): Box => ({ pos: row.data.pos, size: n.size, yaw: row.data.yaw }),
    gap(b: Box, x, z) {
      const [lx, lz] = local(b, x, z)
      return math.hypot(Math.max(0, Math.abs(lx) - b.size[0] / 2), Math.max(0, Math.abs(lz) - b.size[2] / 2))
    },
    middle: (b: Box) => ({ x: b.pos[0], z: b.pos[2], reach: math.hypot(b.size[0], b.size[2]) / 2 }),
    top(b: Box, x, z) {
      const [lx, lz] = local(b, x, z)
      return Math.abs(lx) <= b.size[0] / 2 && Math.abs(lz) <= b.size[2] / 2 ? b.pos[1] + b.size[1] : undefined
    },
    base: (b: Box) => b.pos[1],
  },
  plane: {
    place: (n, row): Plane => ({ pos: row.data.pos, size: n.size, yaw: row.data.yaw, slope: n.tilt ? math.tan(n.tilt) : 0 }),
    gap(p: Plane, x, z) {
      const [lx, lz] = local(p, x, z)
      return math.hypot(Math.max(0, Math.abs(lx) - p.size[0] / 2), Math.max(0, Math.abs(lz) - p.size[1] / 2))
    },
    middle: (p: Plane) => ({ x: p.pos[0], z: p.pos[2], reach: math.hypot(p.size[0], p.size[1]) / 2 }),
    top(p: Plane, x, z) {
      const [lx, lz] = local(p, x, z)
      return Math.abs(lx) <= p.size[0] / 2 && Math.abs(lz) <= p.size[1] / 2 ? p.pos[1] + lz * p.slope : undefined
    },
  },
  hyperplane: {
    place: (n, row): Hyperplane => ({ pos: row.data.pos, size: n.size, rot: row.data.rot }),
    gap: (h: Hyperplane, x, z) => gapTo(hyperCorners(h).map(c => [c[0], c[2]]), x, z),
    middle: (h: Hyperplane) => ({ x: h.pos[0], z: h.pos[2], reach: math.hypot(h.size[0], h.size[1]) / 2 }),
    // The face's height over (x, z): where the upright line there meets it, within its edges; none where
    // the face stands on edge.
    top(h: Hyperplane, x, z) {
      const { u, n, v } = axes(h)
      if (Math.abs(n[1]) < 1e-12) return undefined
      const dx = x - h.pos[0], dz = z - h.pos[2]
      const dy = -(n[0] * dx + n[2] * dz) / n[1]
      const lx = u[0] * dx + u[1] * dy + u[2] * dz, lz = v[0] * dx + v[1] * dy + v[2] * dz
      return Math.abs(lx) <= h.size[0] / 2 && Math.abs(lz) <= h.size[1] / 2 ? h.pos[1] + dy : undefined
    },
  },
  triangles: {
    place: (n): Triangles => ({ triangles: n.triangles }),
    gap: (t: Triangles, x, z) => Math.min(...t.triangles.map(tri => gapTo(tri.map(p => [p[0], p[2]]), x, z))),
    // The middle of its corners' span on the ground, and the most a corner reaches from it.
    middle(t: Triangles) {
      const ps = t.triangles.flat()
      const xs = ps.map(p => p[0]), zs = ps.map(p => p[2])
      const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2
      return { x, z, reach: Math.max(...ps.map(p => math.hypot(p[0] - x, p[2] - z))) }
    },
    // The highest triangle over (x, z).
    top(t: Triangles, x, z) {
      let best: number | undefined
      for (const tri of t.triangles) {
        const y = overTriangle(tri, x, z)
        if (y !== undefined && (best === undefined || y > best)) best = y
      }
      return best
    },
  },
}

// The word of a kind's shape, and what shapes3d knows of it; a word none of its own throws.
export function wordOf(kind: string, k: Kind): { word: string; known: Word } {
  const word = Object.keys(k.shape)[0]
  const known = words[word]
  if (!known) throw new Error(`shapes3d kind ${kind} is a ${word}, which is none of its words: ${Object.keys(words).join(', ')}`)
  return { word, known }
}

export function shapes(w: W): Placed[] {
  const kinds = (w.world.shapes3d?.kinds ?? {}) as Record<string, Kind>
  const out: Placed[] = []
  for (const [kind, k] of Object.entries(kinds)) {
    if (k.activities) continue
    const { word, known } = wordOf(kind, k)
    for (const r of w.all(kind)) out.push({ id: r.id, kind, k, word, shape: { [word]: known.place(k.shape[word], r) } })
  }
  return out.concat(carriedFiles(w))
}

// A `carry` mod: `(w) → Carry`, from the plugin whose file's shapes a bone carries (world3d's,
// `world3d.shapes3d.ts`). `count` goes up each time one of its bones moves; `at(bone)` is where the bone stands now
// against where the file's shape stands: `turn` radians round up through `pivot` [x, y, z] (round `axis` [x, y, z]
// where it has one), then `slide` [x, y, z] metres, or undefined where it stands as filed. A box turned round any axis
// but up stands upright round its turned corners.
export type Carry = { count: number; at(bone: string): { pivot: number[]; turn: number; axis?: number[]; slide: number[] } | undefined }
export type Carrier = (w: W) => Carry

// The files' shapes, each one a bone carries (its entry's `bone`) where the carry mods put it now.
function carriedFiles(w: W): Placed[] {
  const all = fromFiles(w)
  const carriers = modsOf<Carrier>(w.world, 'shapes3d', 'carry')
  if (!carriers.length) return all
  const carry = carriers.map(c => c(w))
  return all.map(p => {
    const filed = filedOf.get(p)
    if (!filed) return p
    let at: ReturnType<Carry['at']>
    for (const c of carry) at ??= c.at(filed.bone)
    if (!at) return p
    const { pivot, turn, axis, slide } = at
    if (axis && Math.abs(Math.abs(axis[1]) - 1) > 1e-6) return { ...p, shape: { [p.word]: tilted(p.word, filed, pivot, turn, axis, slide) } }
    const dx = filed.pos[0] - pivot[0], dz = filed.pos[2] - pivot[2]
    const c = Math.cos(turn), s = Math.sin(turn)
    const pos = [pivot[0] + dx * c + dz * s + slide[0], filed.pos[1] + slide[1], pivot[2] - dx * s + dz * c + slide[2]]
    const row = { data: { ...filed, pos, yaw: (filed.yaw ?? 0) + turn } } as unknown as Row
    return { ...p, shape: { [p.word]: words[p.word].place(filed.k.shape[p.word], row) } }
  })
}

// A file's shape turned `turn` radians round `axis` through `pivot`, then slid: a box's eight corners turned, and the
// box standing upright round them in its own yaw; any other word its place turned, its own turn kept.
function tilted(word: string, filed: { pos: number[]; yaw?: number; k: Kind }, pivot: number[], turn: number, axis: number[], slide: number[]) {
  const l = math.hypot(axis[0], axis[1], axis[2]), h = Math.sin(turn / 2) / l
  const q = [axis[0] * h, axis[1] * h, axis[2] * h, Math.cos(turn / 2)]
  const moved = (v: number[]) => {
    const r = rotate(q, [v[0] - pivot[0], v[1] - pivot[1], v[2] - pivot[2]])
    return [pivot[0] + r[0] + slide[0], pivot[1] + r[1] + slide[1], pivot[2] + r[2] + slide[2]]
  }
  if (word !== 'box') return words[word].place(filed.k.shape[word], { data: { ...filed, pos: moved(filed.pos) } } as unknown as Row)
  const size = filed.k.shape.box.size as number[], yaw = filed.yaw ?? 0
  // the box's own across and along on the ground, as `local` reads them
  const c = math.cos(yaw), n = math.sin(yaw), ax = [c, 0, -n], az = [n, 0, c]
  const lx: number[] = [], ly: number[] = [], lz: number[] = []
  for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const y of [0, size[1]]) {
    const v = moved([filed.pos[0] + ax[0] * a * size[0] + az[0] * b * size[2], filed.pos[1] + y, filed.pos[2] + ax[2] * a * size[0] + az[2] * b * size[2]])
    lx.push(v[0] * ax[0] + v[2] * ax[2]); ly.push(v[1]); lz.push(v[0] * az[0] + v[2] * az[2])
  }
  const mx = (Math.min(...lx) + Math.max(...lx)) / 2, mz = (Math.min(...lz) + Math.max(...lz)) / 2
  const pos = [ax[0] * mx + az[0] * mz, Math.min(...ly), ax[2] * mx + az[2] * mz]
  return { pos, size: [Math.max(...lx) - Math.min(...lx), Math.max(...ly) - Math.min(...ly), Math.max(...lz) - Math.min(...lz)], yaw } as Box
}

// The shapes of the files `world.shapes3d.shapes` names, then those each `shapes` mod names, each a loader entry of
// `{ kinds, shapes }`, read once per truth; their ids count down from -1, so none is a row's.
export type Files = (world: Record<string, any>) => string[]
const loaded = new WeakMap<object, Placed[]>()
// a file's shape a bone carries: its entry as filed and its kind, for `carriedFiles` to place again
const filedOf = new WeakMap<Placed, { bone: string; pos: number[]; yaw?: number; k: Kind }>()
function fromFiles(w: W): Placed[] {
  let l = loaded.get(w.world)
  if (!l) {
    let id = 0
    const names = [...((w.world.shapes3d?.shapes ?? []) as string[]), ...modsOf<Files>(w.world, 'shapes3d', 'shapes').flatMap(f => f(w.world))]
    loaded.set(w.world, (l = names.flatMap(name => {
      const file = json(w, name) as { kinds: Record<string, Kind>; shapes: { kind: string; pos: number[]; yaw: number; bone?: string }[] }
      return file.shapes.map(s => {
        const k = file.kinds[s.kind], { word, known } = wordOf(s.kind, k)
        const p: Placed = { id: --id, kind: s.kind, k, word, shape: { [word]: known.place(k.shape[word], { data: s } as unknown as Row) } }
        if (s.bone) filedOf.set(p, { bone: s.bone, pos: s.pos, yaw: s.yaw, k })
        return p
      })
    })))
  }
  return l
}

// How many times a shape of the truth has been moved, so what is kept of its shapes knows when to read
// them again.
const moved = new WeakMap<object, number>()
export const moves = (w: W) =>
  (moved.get(w.world) ?? 0) + modsOf<Carrier>(w.world, 'shapes3d', 'carry').reduce((n, c) => n + c(w).count, 0)

export function move(w: W, row: Row, pos: number[], turn: number | number[]) {
  const [x, y, z] = row.data.pos as number[]
  if (typeof turn === 'number') {
    row.data.was = [x, y, z, row.data.yaw]
    row.data.yaw = turn
  } else {
    row.data.was = [x, y, z, ...(row.data.rot as number[])]
    row.data.rot = [turn[0], turn[1], turn[2], turn[3]]
  }
  row.data.pos = [pos[0], pos[1], pos[2]]
  moved.set(w.world, moves(w) + 1)
}

// The floor a body stands on, as it stood the last step the body was carried: the shape's id, and its
// place then, [x, y, z, ...turn] as `move` writes `was` (its yaw, or its rot).
export type Floor = { id: number; at: number[] }
const placeOf = (row: Row): number[] => [...(row.data.pos as number[]), ...((row.data.rot as number[] | undefined) ?? [(row.data.yaw as number | undefined) ?? 0])]
const TOP = 1e-9

// Where the body `me`, standing at `pos` facing `yaw`, is now that the shape it stands on has moved,
// or undefined where it has not, among `movers`, the shapes that may move; asked every step, `grounded`
// whether the body stands on the ground at all. The body's row keeps `floor` (`Floor`): the highest of
// `movers` whose top over the body is at its feet or no more than `step` under them, as that shape
// stood when it was kept, or null. A body kept on a floor that is there still, and whose top as it stood
// then is still under its feet, is carried by how far the floor has moved since: its point in the
// floor's frame as it stood put back through the floor as it stands now, by quaternions, so a tilt and a
// roll carry it as a turn does, and its yaw the heading its facing is turned to by the floor's turn.
// Then the floor under it now is kept. So a floor that has not moved since carries nothing, however its
// rule moves it or stops moving it, and a body off the ground keeps no floor.
export function carried(w: W, movers: Placed[], me: Row, pos: number[], yaw: number, step: number, grounded: boolean): { pos: number[]; yaw: number } | undefined {
  const d = me.data
  const last = d.floor as Floor | null | undefined
  d.floor = null
  if (!grounded) return undefined
  let out: { pos: number[]; yaw: number } | undefined
  const p = last ? movers.find(m => m.id === last.id) : undefined
  if (last && p) {
    const was = last.at
    const before = { ...p.shape[p.word], pos: [was[0], was[1], was[2]], ...(was.length === 7 ? { rot: was.slice(3) } : { yaw: was[3] }) }
    const t = words[p.word].top(before, pos[0], pos[2])
    if (t !== undefined && t <= pos[1] + TOP && t >= pos[1] - step) {
      const row = w.get(p.id)
      const from = was.length === 7 ? was.slice(3) : aboutUp(was[3])
      const to = turnOf(row), at = row.data.pos as number[]
      const local = rotate(conj(from), [pos[0] - was[0], pos[1] - was[1], pos[2] - was[2]])
      const there = rotate(to, local)
      const facing = rotate(mul(to, conj(from)), [math.sin(yaw), 0, math.cos(yaw)])
      out = {
        pos: [at[0] + there[0], at[1] + there[1], at[2] + there[2]],
        yaw: math.hypot(facing[0], facing[2]) > 1e-9 ? math.atan2(facing[0], facing[2]) : yaw,
      }
    }
  }
  const stands = out?.pos ?? pos
  let on: { id: number; top: number } | undefined
  for (const m of movers) {
    const t = words[m.word].top(m.shape[m.word], stands[0], stands[2])
    if (t === undefined || t > stands[1] + TOP || t < stands[1] - step || (on && t <= on.top)) continue
    on = { id: m.id, top: t }
  }
  if (on) d.floor = { id: on.id, at: placeOf(w.get(on.id)) }
  return out
}

export function near(w: W, x: number, z: number, r: number, ask = 'cover3d'): Placed[] {
  const k = kept(w, ask)
  return around(k, x, z, r).map(n => k.placed[n]).filter(p => words[p.word].base && words[p.word].gap(p.shape[p.word], x, z) <= r)
}

// The ground under the shapes, the `height` mod's, found once per world.
type Height = (w: W, x: number, z: number) => number
const lands = new WeakMap<object, Height>()
const flat: Height = () => 0
export function land(w: W): Height {
  let h = lands.get(w.world)
  if (!h) lands.set(w.world, (h = mod<Height>(w.world, 'shapes3d', 'height') ?? flat))
  return h
}

export function along(w: W, from: number[], dir: number[], far: number, ask = 'hitscan3d'): Placed[] {
  const l = math.hypot(dir[0], dir[1], dir[2])
  const ax = from[0], az = from[2]
  const ex = (dir[0] / l) * far, ez = (dir[2] / l) * far, len2 = ex * ex + ez * ez
  const k = kept(w, ask)
  return across(k, from, [ex, 0, ez], 1, 0).filter(n => {
    const { x, z, reach } = k.middles[n]
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / len2)) : 0
    return math.hypot(x - (ax + ex * t), z - (az + ez * t)) <= reach
  }).map(n => k.placed[n])
}

// What shapes3d keeps of its shapes for each plugin that asks what is in the way (`ASKERS`), so a
// question looks only at the shapes near it and never places a shape or works out its size again:
// `placed`, `shapes(w)` in its order less the shapes the scene's `drop` leaves out for that plugin;
// `middles`, each one's middle and reach on the ground; `squares`, by square `square` metres a side,
// the places in `placed` of the shapes whose footprint's box takes in some of it, in order; and
// `movers`, the places of the shapes that may move (a kind whose rows move gives `was` in its prefab).
// Built again when a shape has moved (`moves(w)`), or a row of a shape's kind has come or gone.
//
// The scene's `world.shapes3d`:
//   square  the side of a square, in metres; 2 where left out.
//   drop    `{ <plugin>: { under?, kinds? } }`: the shapes that plugin is never handed, those whose reach on
//           the ground (the round that holds their footprint) is under `under` metres, and those of the
//           kinds `kinds` names. A plugin none of `ASKERS`, or a kind none of the scene's, throws.
export const ASKERS = ['hitscan3d', 'cover3d', 'chasecamera3d', 'particle3d', 'walker', 'kinematics3d', 'drone3d']
export type Drop = { under?: number; kinds?: string[] }
export type Kept = {
  placed: Placed[]
  middles: { x: number; z: number; reach: number }[]
  squares: Map<number, number[]>
  movers: number[]
  side: number
  moves: number
  rows: Row[]
}
const keptOf = new WeakMap<object, Map<string, Kept>>()
const squareOf = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768)

// The rows of the shapes' kinds, in `shapes`' order, so what is kept knows when one has come or gone.
function shapeRows(w: W): Row[] {
  const out: Row[] = []
  for (const [kind, k] of Object.entries((w.world.shapes3d?.kinds ?? {}) as Record<string, Kind>)) if (!k.activities) for (const r of w.all(kind)) out.push(r)
  return out
}

function checked(w: W, placed: Placed[]): Record<string, Drop> {
  const drop = (w.world.shapes3d?.drop ?? {}) as Record<string, Drop>
  for (const [asker, d] of Object.entries(drop)) {
    if (!ASKERS.includes(asker)) throw new Error(`shapes3d drop names ${asker}, which is none of ${ASKERS.join(', ')}`)
    for (const kind of d.kinds ?? []) {
      if (!(kind in (w.world.shapes3d?.kinds ?? {})) && !placed.some(p => p.kind === kind)) throw new Error(`shapes3d drop for ${asker} names ${kind}, which is no kind of shapes3d's`)
    }
  }
  return drop
}

export function kept(w: W, asker: string): Kept {
  if (!ASKERS.includes(asker)) throw new Error(`shapes3d keeps nothing for ${asker}; it keeps for ${ASKERS.join(', ')}`)
  let all = keptOf.get(w.world)
  if (!all) keptOf.set(w.world, (all = new Map()))
  const now = moves(w), rows = shapeRows(w)
  const k = all.get(asker)
  if (k && k.moves === now && k.rows.length === rows.length && k.rows.every((r, n) => r === rows[n])) return k
  const every = shapes(w), d = checked(w, every)[asker] ?? {}
  const side = (w.world.shapes3d?.square ?? 2) as number
  const placed: Placed[] = [], middles: Kept['middles'] = []
  for (const p of every) {
    if (d.kinds?.includes(p.kind)) continue
    const m = words[p.word].middle(p.shape[p.word])
    if (d.under !== undefined && m.reach < d.under) continue
    placed.push(p)
    middles.push(m)
  }
  const squares = new Map<number, number[]>()
  middles.forEach(({ x, z, reach }, n) => {
    for (let i = Math.floor((x - reach) / side); i <= Math.floor((x + reach) / side); i++) {
      for (let j = Math.floor((z - reach) / side); j <= Math.floor((z + reach) / side); j++) {
        const key = squareOf(i, j), there = squares.get(key)
        if (there) there.push(n)
        else squares.set(key, [n])
      }
    }
  })
  const movers = placed.flatMap((p, n) => (p.id > 0 && 'was' in w.get(p.id).data ? [n] : []))
  const out = { placed, middles, squares, movers, side, moves: now, rows }
  all.set(asker, out)
  return out
}

// The places in `placed`, in order, of the shapes of the squares within r of (x, z).
export function around(k: Kept, x: number, z: number, r: number): number[] {
  const s = k.side
  const i0 = Math.floor((x - r) / s), i1 = Math.floor((x + r) / s)
  const j0 = Math.floor((z - r) / s), j1 = Math.floor((z + r) / s)
  if (i0 === i1 && j0 === j1) return k.squares.get(squareOf(i0, j0)) ?? []
  const found = new Set<number>()
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const n of k.squares.get(squareOf(i, j)) ?? []) found.add(n)
  return [...found].sort((a, b) => a - b)
}

// The places in `placed`, in order, of the shapes of the squares that the line's path over the ground,
// from `from` along `dir`·`far`, widened `grow` each side, takes in some of: the squares of its box on
// the ground, less those whose middle stands further from the path than half their diagonal and `grow`.
export function across(k: Kept, from: number[], dir: number[], far: number, grow: number): number[] {
  const s = k.side, ax = from[0], az = from[2], ex = dir[0] * far, ez = dir[2] * far, len2 = ex * ex + ez * ez
  const i0 = Math.floor((Math.min(ax, ax + ex) - grow) / s), i1 = Math.floor((Math.max(ax, ax + ex) + grow) / s)
  const j0 = Math.floor((Math.min(az, az + ez) - grow) / s), j1 = Math.floor((Math.max(az, az + ez) + grow) / s)
  if (i0 === i1 && j0 === j1) return k.squares.get(squareOf(i0, j0)) ?? []
  const most = (s * Math.SQRT2) / 2 + grow
  const found = new Set<number>()
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const there = k.squares.get(squareOf(i, j))
      if (!there) continue
      const cx = (i + 0.5) * s, cz = (j + 0.5) * s
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((cx - ax) * ex + (cz - az) * ez) / len2)) : 0
      if (Math.hypot(cx - (ax + ex * t), cz - (az + ez * t)) > most) continue
      for (const n of there) found.add(n)
    }
  }
  return [...found].sort((a, b) => a - b)
}

// A box's footprint's corners, [x, z], in order round it.
export function corners(b: Box): number[][] {
  const c = math.cos(b.yaw), s = math.sin(b.yaw), hx = b.size[0] / 2, hz = b.size[2] / 2
  return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([lx, lz]) => [b.pos[0] + lx * c + lz * s, b.pos[2] - lx * s + lz * c])
}

// Where a line from `o` along unit `d` first meets a box taken `grow` metres wider on every side, within
// `far`, and the box's normal there; from inside, where it leaves it, and the normal turned in.
export function lineBox(b: Box, o: number[], d: number[], far: number, grow: number): { t: number; normal: number[] } | undefined {
  const c = math.cos(b.yaw), s = math.sin(b.yaw)
  const rx = o[0] - b.pos[0], ry = o[1] - b.pos[1], rz = o[2] - b.pos[2]
  const lo = [rx * c - rz * s, ry, rx * s + rz * c]
  const ld = [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c]
  const min = [-b.size[0] / 2 - grow, -grow, -b.size[2] / 2 - grow]
  const max = [b.size[0] / 2 + grow, b.size[1] + grow, b.size[2] / 2 + grow]
  let tin = -Infinity, tout = Infinity
  let nin = [0, 0, 0], nout = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-12) {
      if (lo[i] < min[i] || lo[i] > max[i]) return undefined
      continue
    }
    const t1 = (min[i] - lo[i]) / ld[i], t2 = (max[i] - lo[i]) / ld[i]
    // The side it comes in by faces back along the line; the side it leaves by faces on along it.
    const back = [0, 0, 0]
    back[i] = ld[i] > 0 ? -1 : 1
    if (Math.min(t1, t2) > tin) { tin = Math.min(t1, t2); nin = back }
    if (Math.max(t1, t2) < tout) { tout = Math.max(t1, t2); nout = back.map(v => -v) }
  }
  if (tin > tout) return undefined
  const inside = tin < 0
  const t = inside ? tout : tin
  if (t < 0 || t > far) return undefined
  const n = inside ? nout.map(v => -v) : nin
  return { t, normal: [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c] }
}

// Where a line from `o` along unit `d` meets a plane taken `grow` metres wider at its edges, within
// `far`, and the plane's normal there, turned back toward the line's start.
export function linePlane(p: Plane, o: number[], d: number[], far: number, grow: number): { t: number; normal: number[] } | undefined {
  const c = math.cos(p.yaw), s = math.sin(p.yaw)
  const rx = o[0] - p.pos[0], ry = o[1] - p.pos[1], rz = o[2] - p.pos[2]
  const lo = [rx * c - rz * s, ry, rx * s + rz * c]
  const ld = [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c]
  // Its height over its own middle, less the surface's there: 0 on the plane.
  const across = ld[1] - ld[2] * p.slope
  if (Math.abs(across) < 1e-12) return undefined
  const t = -(lo[1] - lo[2] * p.slope) / across
  if (t < 0 || t > far) return undefined
  const hx = lo[0] + ld[0] * t, hz = lo[2] + ld[2] * t
  if (Math.abs(hx) > p.size[0] / 2 + grow || Math.abs(hz) > p.size[1] / 2 + grow) return undefined
  const l = math.hypot(1, p.slope), back = across > 0 ? -1 : 1
  const n = [0, back / l, (-p.slope * back) / l]
  return { t, normal: [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c] }
}

// Where a line from `o` along unit `d` meets a hyperplane taken `grow` metres wider at its edges, within
// `far`, and its normal there, turned back toward the line's start.
export function lineHyperplane(h: Hyperplane, o: number[], d: number[], far: number, grow: number): { t: number; normal: number[] } | undefined {
  const back = conj(h.rot)
  const lo = rotate(back, [o[0] - h.pos[0], o[1] - h.pos[1], o[2] - h.pos[2]]), ld = rotate(back, d)
  if (Math.abs(ld[1]) < 1e-12) return undefined
  const t = -lo[1] / ld[1]
  if (t < 0 || t > far) return undefined
  if (Math.abs(lo[0] + ld[0] * t) > h.size[0] / 2 + grow || Math.abs(lo[2] + ld[2] * t) > h.size[1] / 2 + grow) return undefined
  return { t, normal: rotate(h.rot, [0, ld[1] > 0 ? -1 : 1, 0]) }
}

// Where a body `radius` wide stands behind a box hidden from `threat` [x, z], [x, z]: on the line from
// the threat through its middle, where that line leaves the box grown by `radius` all round (its
// footprint widened, lengthened and its corners rounded), so the body stands `radius` clear of it.
// Undefined when the box is under `low` tall, its middle more than `reach` from `at`, or the threat on
// its middle.
export function behind(b: Box, at: number[], threat: number[], ask: { reach: number; radius: number; low: number }): { at: number[]; tall: number } | undefined {
  const tall = b.size[1]
  if (tall < ask.low || math.hypot(b.pos[0] - at[0], b.pos[2] - at[1]) > ask.reach) return undefined
  const dx = b.pos[0] - threat[0], dz = b.pos[2] - threat[1], l = math.hypot(dx, dz)
  if (l === 0) return undefined
  const ux = dx / l, uz = dz / l
  const c = math.cos(b.yaw), s = math.sin(b.yaw)
  // The way in the box's own frame, taken into its first quarter: the grown box is the same each way.
  const lx = Math.abs(ux * c - uz * s), lz = Math.abs(ux * s + uz * c)
  const hx = b.size[0] / 2, hz = b.size[2] / 2, r = ask.radius
  // Where the line from the middle leaves each part of the grown box: the box widened, the box
  // lengthened, and the circle at its corner; it leaves the whole where it leaves the last of them.
  const slab = (ax: number, az: number) => Math.min(lx > 0 ? ax / lx : Infinity, lz > 0 ? az / lz : Infinity)
  const b2 = lx * hx + lz * hz, disc = b2 * b2 - (hx * hx + hz * hz - r * r)
  const corner = disc >= 0 ? b2 + Math.sqrt(disc) : 0
  const out = Math.max(slab(hx + r, hz), slab(hx, hz + r), corner)
  return { at: [b.pos[0] + ux * out, b.pos[2] + uz * out], tall }
}
