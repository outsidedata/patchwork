// decal3d's cut: a mark's triangles cut out of a surface's, with no three.js in it, so any word's
// behavior hands it the surface as arrays and takes the mark back as arrays (`decal3d.plugin.ts`).
//
// The box. A mark is pressed into a surface along `press`, a unit vector, from `centre`, and spans
// `half` [across, up, deep] metres each way about it: `right` and `up` are unit vectors square to
// `press` and to each other, so the box's three axes are `right`, `up` and `press`.
//
// The surface. `at` holds where each corner of the surface stands now, in the world, three numbers a
// corner: that is what the box cuts. `out` holds what is written for each corner in the mark, in the
// frame its geometry is drawn in (the surface's own, or its bind pose for a skin), and `normal` the
// corner's normal in that same frame. `index` is the corners of each triangle, three a triangle, or
// null for corners taken three at a time in order. `skin`, for a skinned surface, is each corner's four
// bones and four weights (`skinIndex`, `skinWeight`). `face` is the surface's own normal of each
// triangle in the world, worked out from `at` and so handed in no array.
//
// What is kept. A triangle is kept where its face turns toward the press by more than `facing`, the
// cosine of the steepest angle between the face's normal and −`press` that is still marked; the rest
// faces away from the mark, or edges onto it, and takes none of it. Each kept triangle is clipped to the
// six faces of the box (Sutherland and Hodgman, a polygon at a time) and fanned back into triangles.
// A corner a clip makes lies on the edge between two corners `f` of the way from one to the other: its
// `at`, `out` and `normal` are theirs blended so, and its bones are both corners' bones, each weighted by
// its share, the four heaviest kept and their weights made to add to one.
//
// What it hands back: `position` (from `out`), `normal` (from `normal`, made unit), `uv` (where the
// corner lies across the box, 0 to 1 from its left to its right and from its bottom to its top), and for
// a skin `skinIndex` and `skinWeight`, four a corner; `count` is the corners, three a triangle. `lift`
// moves each corner that far along its own normal, out of the surface, so the mark is drawn over it.
export type Box = { centre: number[]; press: number[]; right: number[]; up: number[]; half: number[] }
export type Surface = {
  at: ArrayLike<number>
  out: ArrayLike<number>
  normal: ArrayLike<number>
  index: ArrayLike<number> | null
  skin?: { index: ArrayLike<number>; weight: ArrayLike<number> }
}
export type Cut = { count: number; position: number[]; normal: number[]; uv: number[]; skinIndex?: number[]; skinWeight?: number[] }

// A corner as the clip carries it: where it is across the box, and what is written for it.
type Corner = { box: number[]; out: number[]; normal: number[]; bones?: Map<number, number> }

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// A corner `f` of the way from `a` to `b`.
function blend(a: Corner, b: Corner, f: number): Corner {
  const mix = (p: number[], q: number[]) => p.map((v, i) => v + (q[i] - v) * f)
  const c: Corner = { box: mix(a.box, b.box), out: mix(a.out, b.out), normal: mix(a.normal, b.normal) }
  if (a.bones && b.bones) {
    const bones = new Map<number, number>()
    for (const [bone, w] of a.bones) bones.set(bone, (bones.get(bone) ?? 0) + w * (1 - f))
    for (const [bone, w] of b.bones) bones.set(bone, (bones.get(bone) ?? 0) + w * f)
    c.bones = bones
  }
  return c
}

// The polygon clipped to the side of the box's face across axis `k` at `sign` × half: what lies within.
function clip(poly: Corner[], k: number, sign: number, half: number): Corner[] {
  const out: Corner[] = []
  const inside = (c: Corner) => sign * c.box[k] <= half
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    const ia = inside(a), ib = inside(b)
    if (ia) out.push(a)
    if (ia !== ib) {
      const da = sign * a.box[k] - half, db = sign * b.box[k] - half
      out.push(blend(a, b, da / (da - db)))
    }
  }
  return out
}

// A corner's four heaviest bones, their weights made to add to one.
function four(bones: Map<number, number>): { index: number[]; weight: number[] } {
  const top = [...bones].filter(([, w]) => w > 0).sort((p, q) => q[1] - p[1]).slice(0, 4)
  const sum = top.reduce((s, [, w]) => s + w, 0) || 1
  while (top.length < 4) top.push([0, 0])
  return { index: top.map(([b]) => b), weight: top.map(([, w]) => w / sum) }
}

export function cut(s: Surface, box: Box, facing: number, lift: number): Cut {
  const { centre, press, right, up, half } = box
  const axes = [right, up, press]
  const corners = s.index ? s.index.length : s.at.length / 3
  const result: Cut = { count: 0, position: [], normal: [], uv: [] }
  if (s.skin) { result.skinIndex = []; result.skinWeight = [] }
  const at = (v: number) => [s.at[v * 3], s.at[v * 3 + 1], s.at[v * 3 + 2]]
  const inBox = (p: number[]) => {
    const d = [p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]]
    return axes.map(a => dot(d, a))
  }
  for (let t = 0; t + 2 < corners; t += 3) {
    const v = [0, 1, 2].map(k => (s.index ? s.index[t + k] : t + k))
    const p = v.map(at)
    const b = p.map(inBox)
    // wholly past one face of the box: none of it is cut
    let past = false
    for (let k = 0; k < 3 && !past; k++) past = b.every(c => c[k] > half[k]) || b.every(c => c[k] < -half[k])
    if (past) continue
    // its face in the world, from where its corners stand
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]]
    const e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    const l = Math.hypot(n[0], n[1], n[2])
    if (!(l > 0)) continue
    if (-dot(n, press) / l < facing) continue
    let poly: Corner[] = v.map((i, k) => {
      const c: Corner = {
        box: b[k],
        out: [s.out[i * 3], s.out[i * 3 + 1], s.out[i * 3 + 2]],
        normal: [s.normal[i * 3], s.normal[i * 3 + 1], s.normal[i * 3 + 2]],
      }
      if (s.skin) {
        c.bones = new Map()
        for (let j = 0; j < 4; j++) {
          const w = s.skin.weight[i * 4 + j]
          if (w > 0) c.bones.set(s.skin.index[i * 4 + j], (c.bones.get(s.skin.index[i * 4 + j]) ?? 0) + w)
        }
      }
      return c
    })
    for (let k = 0; k < 3 && poly.length; k++) {
      poly = clip(poly, k, 1, half[k])
      if (poly.length) poly = clip(poly, k, -1, half[k])
    }
    if (poly.length < 3) continue
    const emit = (c: Corner) => {
      const nl = Math.hypot(c.normal[0], c.normal[1], c.normal[2]) || 1
      const nn = c.normal.map(x => x / nl)
      result.position.push(c.out[0] + nn[0] * lift, c.out[1] + nn[1] * lift, c.out[2] + nn[2] * lift)
      result.normal.push(nn[0], nn[1], nn[2])
      result.uv.push(0.5 + c.box[0] / (2 * half[0]), 0.5 + c.box[1] / (2 * half[1]))
      if (c.bones) {
        const f = four(c.bones)
        result.skinIndex!.push(...f.index)
        result.skinWeight!.push(...f.weight)
      }
      result.count++
    }
    for (let i = 1; i + 1 < poly.length; i++) { emit(poly[0]); emit(poly[i]); emit(poly[i + 1]) }
  }
  return result
}

// The box of a mark pressed along `press` at `centre`, `size` [across, up] metres and `deep` metres
// each way along the press, turned `spin` radians about the press. Its `up` is the world's up laid flat
// across the press, or, where the press runs up or down, the world's −z, so a mark on a wall stands
// upright and one on a floor faces the same way each time before its spin.
export function boxOf(centre: number[], press: number[], size: number[], deep: number, spin: number): Box {
  const l = Math.hypot(press[0], press[1], press[2])
  if (!(l > 0)) throw new Error('decal3d: a mark is pressed along no direction')
  const p = press.map(x => x / l)
  const ref = Math.abs(p[1]) > 0.99 ? [0, 0, -1] : [0, 1, 0]
  // up0 = ref with its share along p taken out
  const r = dot(ref, p)
  let u0 = [ref[0] - p[0] * r, ref[1] - p[1] * r, ref[2] - p[2] * r]
  const ul = Math.hypot(u0[0], u0[1], u0[2])
  u0 = u0.map(x => x / ul)
  // right0 = press × up0: to the right, seen by an eye looking along the press, so the picture is not mirrored
  const r0 = [p[1] * u0[2] - p[2] * u0[1], p[2] * u0[0] - p[0] * u0[2], p[0] * u0[1] - p[1] * u0[0]]
  const c = Math.cos(spin), s = Math.sin(spin)
  const right = [0, 1, 2].map(i => r0[i] * c + u0[i] * s)
  const up = [0, 1, 2].map(i => u0[i] * c - r0[i] * s)
  return { centre: centre.slice(), press: p, right, up, half: [size[0] / 2, size[1] / 2, deep] }
}
