// The undersides of things, as imprint3d's Shapes (`imprint3d.sim.ts`), for the plugins that hand it contacts.
//
//   feet(key, skins, list)  a posed body's feet as contacts that plant: `skins` its skinned meshes, `list` `[{ from, to }]`, each
//                           foot the bone whose name ends with `from`, its ankle, and the one that ends with `to`,
//                           its toes. The Shape is the sole of the model itself: every triangle its skin hangs from
//                           the foot's bones, as it stands in the pose it was bound in, seen from below. It is read
//                           off a model once.
//   skinsOf(root)           the skinned meshes of a model, found once
//   limb(key, a, b, radius) a capsule lying in the ground, a body's arm or leg
//   box(key, at, rot, half) a box any way up: its underside is the face most nearly under it
//   disc(radius)            a round foot
import type { Bone, Object3D, SkinnedMesh } from 'three'
import type { Contact, Shape } from './imprint3d.sim.ts'

type V = number[]
export type Foot = { from: string; to: string }

const by = (e: ArrayLike<number>, x: number, y: number, z: number): V => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]
const less = (a: V, b: V) => a.map((v, i) => v - b[i])
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return a.map(v => v / l) }

// Points of the sole's grid along and across.
const LONG = 96, WIDE = 48

// A sole: its Shape, and where it lies from the two bones, all in metres of the model as bound: `back` behind the
// ankle, `side` the middle of it off the line of the bones, how high the ankle and the toes stand over it, and how
// far apart they are across the ground.
type Sole = { shape: Shape; back: number; side: number; high: V; apart: number }

function under(bone: Object3D, of: Set<Object3D>): boolean {
  for (let b: Object3D | null = bone; b; b = b.parent) if (of.has(b)) return true
  return false
}

// `span` is how far apart the two bones stand in the world, which says how many metres a unit of the bound space is.
function soleOf(meshes: SkinnedMesh[], ankle: Bone, toe: Bone, span: number): Sole {
  const ref = meshes.find(m => m.skeleton.bones.includes(ankle) && m.skeleton.bones.includes(toe))
  if (!ref) throw new Error(`imprint3d: no skin of the body hangs from its foot's bones ${ankle.name} and ${toe.name}`)
  const bound = (m: SkinnedMesh, b: Bone) => m.skeleton.boneInverses[m.skeleton.bones.indexOf(b)]
  const place = (b: Bone) => { const e = bound(ref, b).clone().invert().elements; return [e[12], e[13], e[14]] }
  // up, as bound: from the ankle to the topmost bone over it, along whichever axis that is nearest
  let hip = ankle
  for (let b: Object3D | null = ankle; b && (b as Bone).isBone; b = b.parent) if (ref.skeleton.bones.includes(b as Bone)) hip = b as Bone
  const A = place(ankle), T = place(toe), rise = less(place(hip), A), k = [0, 1, 2].reduce((a, b) => (Math.abs(rise[b]) > Math.abs(rise[a]) ? b : a))
  if (!rise[k]) throw new Error(`imprint3d: no bone of the body stands over its foot's bone ${ankle.name}, so which way is up is not known`)
  const up = [0, 0, 0]; up[k] = Math.sign(rise[k])
  let along = less(T, A)
  const scale = span / Math.hypot(along[0], along[1], along[2])
  if (!Number.isFinite(scale)) throw new Error(`imprint3d: a foot's two bones, ${ankle.name} and ${toe.name}, stand in one place`)
  along = less(along, up.map(v => v * dot(along, up)))
  const apart = Math.hypot(along[0], along[1], along[2])
  along = unit(along)
  const across = cross(along, up)
  const foot = new Set<Object3D>([ankle, toe])
  const tris: V[][] = []
  for (const m of meshes) {
    const bones = m.skeleton.bones, mine = bones.map(b => under(b, foot))
    if (!mine.some(Boolean)) continue
    const g = m.geometry, at = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight
    // this mesh's bound space onto the reference's, through a foot bone they share
    const shared = bones.find((b, i) => mine[i] && ref.skeleton.bones.includes(b))
    if (!shared) continue
    const onto = bound(ref, shared).clone().invert().multiply(bound(m, shared)).multiply(m.bindMatrix).elements
    const got = new Map<number, V | undefined>()
    const vertex = (i: number) => {
      if (got.has(i)) return got.get(i)
      let best = 0
      for (let c = 1; c < 4; c++) if (sw.getComponent(i, c) > sw.getComponent(i, best)) best = c
      let p: V | undefined
      if (mine[si.getComponent(i, best)]) { const q = less(by(onto, at.getX(i), at.getY(i), at.getZ(i)), A); p = [dot(q, along), dot(q, across), dot(q, up)] }
      got.set(i, p)
      return p
    }
    const n = g.index ? g.index.count : at.count, idx = (i: number) => (g.index ? g.index.getX(i) : i)
    for (let i = 0; i + 2 < n; i += 3) {
      const t = [vertex(idx(i)), vertex(idx(i + 1)), vertex(idx(i + 2))]
      if (t[0] && t[1] && t[2]) tris.push(t as V[])
    }
  }
  if (!tris.length) throw new Error(`imprint3d: no skin of the body hangs from its foot's bones ${ankle.name} and ${toe.name}`)
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const t of tris) for (const p of t) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]) }
  const grid = new Float32Array(LONG * WIDE).fill(Infinity), long = hi[0] - lo[0], wide = hi[1] - lo[1]
  for (const t of tris) {
    const p = t.map(q => [((q[0] - lo[0]) / long) * LONG - 0.5, ((q[1] - lo[1]) / wide) * WIDE - 0.5, q[2] - lo[2]])
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])
    if (Math.abs(area) < 1e-9) continue
    const from = (i: number) => Math.max(0, Math.ceil(Math.min(p[0][i], p[1][i], p[2][i]))), upto = (i: number, n: number) => Math.min(n - 1, Math.floor(Math.max(p[0][i], p[1][i], p[2][i])))
    for (let j = from(1); j <= upto(1, WIDE); j++) for (let i = from(0); i <= upto(0, LONG); i++) {
      const b = ((i - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (j - p[0][1])) / area
      const c = ((p[1][0] - p[0][0]) * (j - p[0][1]) - (i - p[0][0]) * (p[1][1] - p[0][1])) / area
      if (b < -1e-6 || c < -1e-6 || b + c > 1 + 1e-6) continue
      grid[j * LONG + i] = Math.min(grid[j * LONG + i], (1 - b - c) * p[0][2] + b * p[1][2] + c * p[2][2])
    }
  }
  const shape: Shape = {
    length: long * scale, width: wide * scale,
    under(u, v) {
      const h = grid[Math.min(WIDE - 1, Math.max(0, Math.floor((v + 0.5) * WIDE))) * LONG + Math.min(LONG - 1, Math.max(0, Math.floor(u * LONG)))]
      return Number.isFinite(h) ? h * scale : undefined
    },
  }
  return { shape, back: -lo[0] * scale, side: ((lo[1] + hi[1]) / 2) * scale, high: [-lo[2] * scale, (dot(less(T, A), up) - lo[2]) * scale], apart: apart * scale }
}

// Each model's soles, by its skin's geometry, each body's bones, by its first skin, and each model's skins, by its root.
const soles = new WeakMap<object, Map<string, Sole>>()
const found = new WeakMap<Object3D, Map<string, Bone>>()
const skins = new WeakMap<Object3D, SkinnedMesh[]>()

export function skinsOf(root: Object3D): SkinnedMesh[] {
  let s = skins.get(root)
  if (!s) {
    s = []
    root.traverse(o => { if ((o as SkinnedMesh).isSkinnedMesh) s!.push(o as SkinnedMesh) })
    skins.set(root, s)
  }
  return s
}

function boneOf(body: SkinnedMesh[], name: string): Bone {
  let m = found.get(body[0])
  if (!m) found.set(body[0], (m = new Map()))
  let b = m.get(name)
  if (!b) {
    b = body.flatMap(s => s.skeleton.bones).find(o => o.name.endsWith(name))
    if (!b) throw new Error(`imprint3d: a foot is said to be the bone ${name}, which the body has none of`)
    m.set(name, b)
  }
  return b
}

export function feet(key: string, body: SkinnedMesh[], list: Foot[]): Contact[] {
  if (!body.length) return []
  return list.map((f, i) => {
    const ankle = boneOf(body, f.from), toe = boneOf(body, f.to)
    const e = ankle.matrixWorld.elements, t = toe.matrixWorld.elements
    let had = soles.get(body[0].geometry)
    if (!had) soles.set(body[0].geometry, (had = new Map()))
    const name = `${f.from} ${f.to}`
    let s = had.get(name)
    if (!s) {
      had.set(name, (s = soleOf(body, ankle, toe, Math.hypot(t[12] - e[12], t[13] - e[13], t[14] - e[14]))))
    }
    const dx = t[12] - e[12], dz = t[14] - e[14], l = Math.hypot(dx, dz) || 1, ax = dx / l, az = dz / l
    // the heel and the tip on the line through the two bones, moved over to the middle of the sole
    const heel = e[13] - s.high[0], tip = t[13] - s.high[1], fall = (tip - heel) / s.apart
    const end = (m: number) => [e[12] + ax * m - az * s!.side, heel + fall * m, e[14] + az * m + ax * s!.side]
    return { key: `${key} foot ${i}`, shape: s.shape, from: end(-s.back), to: end(s.shape.length - s.back), plants: true }
  })
}

// A shape for a thing of these measures, made once: a limb is as long as it is however it lies.
const made = new Map<string, Shape>()
const shapeOf = (name: string, make: () => Shape) => { let s = made.get(name); if (!s) made.set(name, (s = make())); return s }
const cm = (v: number) => Math.max(1, Math.round(v * 100)) / 100

export function limb(key: string, a: V, b: V, radius: number): Contact {
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), x = l > 1e-4 ? dx / l : 1, z = l > 1e-4 ? dz / l : 0
  const r = cm(radius), length = cm(l) + 2 * r
  const shape = shapeOf(`limb ${length} ${r}`, () => ({
    length, width: 2 * r,
    under(u, v) {
      const s = u * length, e = Math.max(0, r - s, s - (length - r)), w = v * 2 * r, d = e * e + w * w
      return d <= r * r ? r - Math.sqrt(r * r - d) : undefined
    },
  }))
  return { key, shape, from: [a[0] - x * r, a[1] - radius, a[2] - z * r], to: [b[0] + x * r, b[1] - radius, b[2] + z * r] }
}

export function box(key: string, at: V, rot: V, half: V): Contact {
  const turned = (v: V) => { const q = rot.slice(0, 3), t = cross(q, v).map(n => 2 * n), c = cross(q, t); return v.map((n, i) => n + rot[3] * t[i] + c[i]) }
  const axes = [turned([1, 0, 0]), turned([0, 1, 0]), turned([0, 0, 1])]
  const k = [0, 1, 2].reduce((a, b) => (Math.abs(axes[b][1]) > Math.abs(axes[a][1]) ? b : a))
  const [i, j] = [0, 1, 2].filter(n => n !== k).sort((a, b) => half[b] - half[a])
  const down = axes[k].map(v => -v * Math.sign(axes[k][1] || 1) * half[k])
  const end = (s: number) => at.map((v, n) => v + down[n] + axes[i][n] * s * half[i])
  const length = cm(2 * half[i]), width = cm(2 * half[j])
  return { key, shape: shapeOf(`box ${length} ${width}`, () => ({ length, width, under: () => 0 })), from: end(-1), to: end(1) }
}

export const disc = (radius: number): Shape => shapeOf(`disc ${cm(radius)}`, () => {
  const r = cm(radius)
  return { length: 2 * r, width: 2 * r, under: (u, v) => (Math.hypot(u - 0.5, v) <= 0.5 ? 0 : undefined) }
})
