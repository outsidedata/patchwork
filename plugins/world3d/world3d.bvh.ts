// A bounding volume hierarchy over a place's triangles, built on node for world3d's light bake
// (`world3d.lightbake.ts`) and walked on the GPU by its page (`world3d.lightbake.page.ts`): every ray the bake traces
// (a lamp's shadow, the ambient occlusion) is a walk of it.
//
//   build(positions, index)   `positions` the vertices' x, y, z, `index` three a triangle. The tree is split by the
//       surface area heuristic over BINS bins of the triangles' middles on the longest axis, down to LEAF triangles a
//       leaf. It hands back `{ nodes, order }`: `nodes` NODE floats a node, depth first, so a node's first child is
//       the next node: its box's least x, y, z, then for a leaf its first triangle (into `order`) and for an inner
//       node its second child, then its box's most x, y, z, then for a leaf its count of triangles and for an inner
//       node 0. `order` is the triangles in the leaves' order, each its number in `index`.
//   hit(bvh, positions, index, from, dir, far)   the nearest triangle the ray from `from` along `dir` (of length 1)
//       meets before `far`: `{ triangle, t }`, or undefined. The page's walk, on the CPU, for the tests.
export const NODE = 8
const BINS = 12
const LEAF = 4

export type Bvh = { nodes: Float32Array; order: Uint32Array }

export function build(positions: Float32Array, index: Uint32Array): Bvh {
  const count = index.length / 3
  const lo = new Float32Array(count * 3), hi = new Float32Array(count * 3), mid = new Float32Array(count * 3)
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      let a = Infinity, b = -Infinity
      for (let v = 0; v < 3; v++) {
        const x = positions[index[t * 3 + v] * 3 + k]
        if (x < a) a = x
        if (x > b) b = x
      }
      lo[t * 3 + k] = a
      hi[t * 3 + k] = b
      mid[t * 3 + k] = (a + b) / 2
    }
  }
  const order = new Uint32Array(count)
  for (let t = 0; t < count; t++) order[t] = t
  const nodes: number[] = []
  const box = (first: number, n: number) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let i = first; i < first + n; i++) {
      const t = order[i]
      for (let k = 0; k < 3; k++) {
        if (lo[t * 3 + k] < b[k]) b[k] = lo[t * 3 + k]
        if (hi[t * 3 + k] > b[k + 3]) b[k + 3] = hi[t * 3 + k]
      }
    }
    return b
  }
  const area = (b: number[]) => {
    const x = Math.max(b[3] - b[0], 0), y = Math.max(b[4] - b[1], 0), z = Math.max(b[5] - b[2], 0)
    return x * y + y * z + z * x
  }
  // the nodes made, each `[first, n, at]`, `at` its place in `nodes`; a node's second child is written into its row
  // once that child is made
  const stack: { first: number; n: number; parent: number }[] = [{ first: 0, n: count, parent: -1 }]
  const binCount = new Int32Array(BINS)
  const binBox = new Float64Array(BINS * 6)
  while (stack.length) {
    const { first, n, parent } = stack.pop()!
    const at = nodes.length / NODE
    if (parent >= 0) nodes[parent * NODE + 3] = at
    const b = box(first, n)
    nodes.push(b[0], b[1], b[2], first, b[3], b[4], b[5], n)
    if (n <= LEAF) continue
    // the middles' box, its longest axis
    let cl = [Infinity, Infinity, Infinity], ch = [-Infinity, -Infinity, -Infinity]
    for (let i = first; i < first + n; i++) {
      const t = order[i]
      for (let k = 0; k < 3; k++) {
        if (mid[t * 3 + k] < cl[k]) cl[k] = mid[t * 3 + k]
        if (mid[t * 3 + k] > ch[k]) ch[k] = mid[t * 3 + k]
      }
    }
    let axis = 0
    for (let k = 1; k < 3; k++) if (ch[k] - cl[k] > ch[axis] - cl[axis]) axis = k
    const span = ch[axis] - cl[axis]
    let split = -1
    if (span > 0) {
      binCount.fill(0)
      for (let j = 0; j < BINS; j++) binBox.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], j * 6)
      const binOf = (t: number) => Math.min(BINS - 1, Math.floor(((mid[t * 3 + axis] - cl[axis]) / span) * BINS))
      for (let i = first; i < first + n; i++) {
        const t = order[i]
        const j = binOf(t)
        binCount[j]++
        for (let k = 0; k < 3; k++) {
          if (lo[t * 3 + k] < binBox[j * 6 + k]) binBox[j * 6 + k] = lo[t * 3 + k]
          if (hi[t * 3 + k] > binBox[j * 6 + 3 + k]) binBox[j * 6 + 3 + k] = hi[t * 3 + k]
        }
      }
      // the cost of each split between bins, from the left and from the right
      const left = new Float64Array(BINS - 1), leftN = new Int32Array(BINS - 1)
      let acc = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], m = 0
      for (let j = 0; j < BINS - 1; j++) {
        for (let k = 0; k < 3; k++) { acc[k] = Math.min(acc[k], binBox[j * 6 + k]); acc[k + 3] = Math.max(acc[k + 3], binBox[j * 6 + 3 + k]) }
        m += binCount[j]
        left[j] = m ? area(acc) * m : 0
        leftN[j] = m
      }
      acc = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
      m = 0
      let best = Infinity
      for (let j = BINS - 1; j > 0; j--) {
        for (let k = 0; k < 3; k++) { acc[k] = Math.min(acc[k], binBox[j * 6 + k]); acc[k + 3] = Math.max(acc[k + 3], binBox[j * 6 + 3 + k]) }
        m += binCount[j]
        const cost = left[j - 1] + (m ? area(acc) * m : 0)
        if (leftN[j - 1] > 0 && m > 0 && cost < best) { best = cost; split = j }
      }
      if (split >= 0) {
        // the triangles of bins below `split` first
        let i = first, k = first + n - 1
        while (i <= k) {
          if (binOf(order[i]) < split) i++
          else { const s = order[i]; order[i] = order[k]; order[k] = s; k-- }
        }
        const nl = i - first
        if (nl === 0 || nl === n) split = -1
        else {
          // the second child pushed first, so the first is made next and stands right after its parent
          stack.push({ first: first + nl, n: n - nl, parent: at })
          stack.push({ first, n: nl, parent: -1 })
          nodes[at * NODE + 7] = 0
          continue
        }
      }
    }
    // no split helps (every middle in one place): halved by order
    const nl = n >> 1
    stack.push({ first: first + nl, n: n - nl, parent: at })
    stack.push({ first, n: nl, parent: -1 })
    nodes[at * NODE + 7] = 0
  }
  return { nodes: Float32Array.from(nodes), order }
}

export function hit(bvh: Bvh, positions: Float32Array, index: Uint32Array, from: number[], dir: number[], far: number) {
  const { nodes, order } = bvh
  const inv = dir.map(d => 1 / d)
  let best = far, found = -1
  const stack = [0]
  while (stack.length) {
    const at = stack.pop()!
    const o = at * NODE
    let t0 = 0, t1 = best
    for (let k = 0; k < 3; k++) {
      const a = (nodes[o + k] - from[k]) * inv[k], b = (nodes[o + 4 + k] - from[k]) * inv[k]
      t0 = Math.max(t0, Math.min(a, b))
      t1 = Math.min(t1, Math.max(a, b))
    }
    // a box only grazed still walked, so a ray along its face does not miss what lies on it
    if (t0 > t1 + 1e-6 * (1 + t1)) continue
    const n = nodes[o + 7]
    if (n === 0) { stack.push(nodes[o + 3], at + 1); continue }
    for (let i = nodes[o + 3]; i < nodes[o + 3] + n; i++) {
      const t = order[i]
      const p = [0, 1, 2].map(v => [0, 1, 2].map(k => positions[index[t * 3 + v] * 3 + k]))
      const e1 = p[1].map((x, k) => x - p[0][k]), e2 = p[2].map((x, k) => x - p[0][k])
      const q = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]]
      const det = e1[0] * q[0] + e1[1] * q[1] + e1[2] * q[2]
      if (Math.abs(det) < 1e-12) continue
      const s = from.map((x, k) => x - p[0][k])
      const u = (s[0] * q[0] + s[1] * q[1] + s[2] * q[2]) / det
      if (u < 0 || u > 1) continue
      const r = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]]
      const v = (dir[0] * r[0] + dir[1] * r[1] + dir[2] * r[2]) / det
      if (v < 0 || u + v > 1) continue
      const d = (e2[0] * r[0] + e2[1] * r[1] + e2[2] * r[2]) / det
      if (d > 0 && d < best) { best = d; found = t }
    }
  }
  return found < 0 ? undefined : { triangle: found, t: best }
}
