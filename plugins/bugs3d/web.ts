// A web of bugs3d's, worked out whole from its sheet entry, its row's hub, facing and floor, and the things bugs land
// on: every thread of it, and its building, the spider's every leg in order with its time. Nothing here is random and
// nothing is simulated: the same numbers and the same things give the same web, point for point, and playing a web is
// only reading this at a time (`at`). A garden orb weaver's, in a garden orb weaver's order:
//
//   holds     from the hub, `holds.count` ways evenly round the web's sheet, the first straight up; each looks
//             `holds.reach` metres for the nearest face of a thing (its word's `meet`) or the floor; each that meets
//             one is a hold. Fewer than three, or not all round the hub (two ways a half turn or more apart with no
//             hold between), throws naming the web.
//   mooring   a thread from each hold in to its frame corner, `holds.frame` of the way from the hub to the hold.
//   frame     the corners joined round. The first laid is the bridge, the two corners highest on average, the line
//             the web hangs from; the spider starts on the bridge's first hold and lays the frame round from there,
//             going out to each hold on a mooring thread and walking back.
//   spokes    `radii` of them, evenly round from straight up, each from the hub out to where its way meets the
//             frame. The first is laid from the frame where the spider stands nearest it; after it, each into the
//             middle of the widest gap left (the first such gap round from straight up): the spider walks out along
//             the nearest spoke laid, along the frame to the new one's end, and lays it back to the hub.
//   hub       `hub.loops` loops round the hub, out to `hub.radius` metres.
//   scaffold  a spiral from the hub loops outward, its turns `scaffold` metres apart, each crossing kept `capture.edge`
//             metres inside the frame; it is taken away as the capture spiral reaches it.
//   capture   the sticky spiral, inward, over the capture area: the largest ellipse inside the frame `capture.wide`
//             times as wide as it is tall, its middle `capture.drop` of its height below the hub, so the web is deeper
//             below the hub than above and the frame's corners are left empty, as a garden orb weaver leaves them. Each
//             spoke's crossings are `capture.apart` metres apart, the first `capture.edge` in from the ellipse. It
//             starts on the longest spoke and goes spoke to spoke; where the next spoke's next crossing would be within
//             `free` metres of the hub it turns back, so once the short spokes above are done it sweeps back and forth
//             below, each sweep narrower, the turnbacks; when both ways are within, the spider walks to the hub.
// The spider lays silk at `pace.lay` metres a second and walks on it at `pace.walk`.
//
// A web's sheet: across it is (cos yaw, 0, −sin yaw), up is up, and it faces (sin yaw, 0, cos yaw). Its frame is a
// slab `catch.thick` metres through, and a bug whose step goes through it within the frame is held (`through`).
import * as math from '#plugins/math/math.sim.ts'

export type V = [number, number, number]
type P = [number, number]
export type WebEntry = {
  holds: { count: number; reach: number; frame: number }
  radii: number
  hub: { radius: number; loops: number }
  free: number
  scaffold: number
  capture: { edge: number; apart: number; wide: number; drop: number }
  pace: { lay: number; walk: number }
  catch: { thick: number }
  look: { silk: string; opacity: number; spider: { walk: string; still: string } }
}
export type Meets = (from: V, dir: V, far: number) => { t: number } | undefined
// A thread: from `a` to `b`, laid from `born` to `laid`, taken away at `gone` (Infinity when kept).
export type Thread = { a: V; b: V; born: number; laid: number; gone: number }
// One straight move of the spider, laying `thread` or walking (-1).
export type Leg = { from: V; to: V; t0: number; t1: number; thread: number }
export type Woven = { threads: Thread[]; legs: Leg[]; total: number; hub: V; across: V; up: V; facing: V; frame: P[] }

export const WEB = ['holds', 'radii', 'hub', 'free', 'scaffold', 'capture', 'pace', 'catch', 'look']

const len2 = (p: P) => math.hypot(p[0], p[1])
const way = (a: number): P => [math.sin(a), math.cos(a)]

// Where a way from the hub meets the frame, metres out, and which edge.
function toFrame(frame: P[], d: P): { r: number; edge: number } | undefined {
  let best: { r: number; edge: number } | undefined
  for (let i = 0; i < frame.length; i++) {
    const a = frame[i], b = frame[(i + 1) % frame.length]
    const ex = b[0] - a[0], ey = b[1] - a[1]
    const den = d[0] * ey - d[1] * ex
    if (Math.abs(den) < 1e-12) continue
    const r = (a[0] * ey - a[1] * ex) / den
    const s = (a[0] * d[1] - a[1] * d[0]) / den
    if (r > 1e-9 && s >= -1e-9 && s <= 1 + 1e-9 && (!best || r < best.r)) best = { r, edge: i }
  }
  return best
}

export function weave(name: string, e: WebEntry, hub: V, yaw: number, floor: number, meets: Meets[]): Woven {
  const across: V = [math.cos(yaw), 0, -math.sin(yaw)], up: V = [0, 1, 0], facing: V = [math.sin(yaw), 0, math.cos(yaw)]
  const at = (p: P): V => [hub[0] + across[0] * p[0], hub[1] + p[1], hub[2] + across[2] * p[0]]

  // the holds, each way's nearest face or the floor
  const holds: { k: number; at: P }[] = []
  for (let k = 0; k < e.holds.count; k++) {
    const d = way((2 * Math.PI * k) / e.holds.count)
    const dir: V = [across[0] * d[0], d[1], across[2] * d[0]]
    let t = d[1] < 0 ? (floor - hub[1]) / d[1] : Infinity
    for (const m of meets) {
      const hit = m(hub, dir, e.holds.reach)
      if (hit && hit.t < t) t = hit.t
    }
    if (t <= e.holds.reach) holds.push({ k, at: [d[0] * t, d[1] * t] })
  }
  if (holds.length < 3) throw new Error(`bugs3d: the web ${name} at [${hub.join(', ')}] finds ${holds.length} holds within ${e.holds.reach} metres, and it hangs from three or more`)
  for (let i = 0; i < holds.length; i++) {
    const gap = ((holds[(i + 1) % holds.length].k - holds[i].k + e.holds.count) % e.holds.count || e.holds.count) / e.holds.count
    if (gap >= 0.5) throw new Error(`bugs3d: the web ${name} at [${hub.join(', ')}] has no hold between its ways ${holds[i].k} and ${holds[(i + 1) % holds.length].k} of ${e.holds.count}, and its holds stand all round its hub`)
  }
  const frame: P[] = holds.map(h => [h.at[0] * e.holds.frame, h.at[1] * e.holds.frame])
  const n = frame.length

  const threads: Thread[] = [], legs: Leg[] = []
  let now = 0, spider: V = at(holds[0].at)
  const move = (to: V, thread: number) => {
    const l = math.hypot(to[0] - spider[0], to[1] - spider[1], to[2] - spider[2])
    const t1 = now + l / (thread >= 0 ? e.pace.lay : e.pace.walk)
    legs.push({ from: spider, to, t0: now, t1, thread })
    now = t1
    spider = to
  }
  const lay = (to: V): number => {
    const i = threads.push({ a: spider, b: to, born: now, laid: 0, gone: Infinity }) - 1
    move(to, i)
    threads[i].laid = now
    return i
  }
  const walk = (to: V) => move(to, -1)

  // the bridge, the highest pair of neighbouring corners, then the frame round from it
  let top = 0
  for (let i = 1; i < n; i++) if (frame[i][1] + frame[(i + 1) % n][1] > frame[top][1] + frame[(top + 1) % n][1]) top = i
  spider = at(holds[top].at)
  lay(at(frame[top]))
  for (let m = 1; m <= n; m++) {
    const j = (top + m) % n
    lay(at(frame[j]))
    if (m < n) { lay(at(holds[j].at)); walk(at(frame[j])) }
  }

  // the spokes: their ways, their ends on the frame, where those ends lie round the frame
  const spokes = Array.from({ length: e.radii }, (_, j) => {
    const d = way((2 * Math.PI * j) / e.radii)
    const hit = toFrame(frame, d)
    if (!hit) throw new Error(`bugs3d: the web ${name}'s spoke ${j} meets no frame`)
    const end: P = [d[0] * hit.r, d[1] * hit.r]
    const a = frame[hit.edge], b = frame[(hit.edge + 1) % n]
    const s = len2([end[0] - a[0], end[1] - a[1]]) / (len2([b[0] - a[0], b[1] - a[1]]) || 1)
    return { d, r: hit.r, end, round: hit.edge + s }
  })
  // along the frame from one place round it to another, the shorter way, by its corners
  const roundTo = (from: number, to: number) => {
    const fwd = (((to - from) % n) + n) % n
    if (fwd <= n / 2) for (let c = Math.floor(from) + 1; c - from < fwd; c++) walk(at(frame[c % n]))
    else for (let c = Math.ceil(from) - 1; from - c < n - fwd; c--) walk(at(frame[((c % n) + n) % n]))
  }
  const laid: number[] = []
  // the first: the spoke straight up, laid from the frame round from the bridge's first corner, where the spider is
  roundTo(top, spokes[0].round)
  walk(at(spokes[0].end))
  lay(hub)
  laid.push(0)
  while (laid.length < e.radii) {
    const sorted = [...laid].sort((a, b) => a - b)
    let wide = -1, from = 0
    for (let i = 0; i < sorted.length; i++) {
      const g = (sorted[(i + 1) % sorted.length] - sorted[i] + e.radii) % e.radii || e.radii
      if (g > wide) { wide = g; from = sorted[i] }
    }
    const j = (from + Math.floor(wide / 2)) % e.radii
    // out along the nearest laid spoke, along the frame, and back laying the new one
    let near = sorted[0]
    for (const s of sorted) {
      const g = (q: number) => Math.min((q - j + e.radii) % e.radii, (j - q + e.radii) % e.radii)
      if (g(s) < g(near)) near = s
    }
    walk(at(spokes[near].end))
    roundTo(spokes[near].round, spokes[j].round)
    walk(at(spokes[j].end))
    lay(hub)
    laid.push(j)
  }

  // a point of spoke j, r metres out
  const on = (j: number, r: number): V => at([spokes[j].d[0] * r, spokes[j].d[1] * r])
  const steps = e.hub.loops * e.radii
  walk(on(0, e.hub.radius * 0.3))
  for (let k = 1; k <= steps; k++) lay(on(k % e.radii, e.hub.radius * (0.3 + (0.7 * k) / steps)))

  // the scaffold, outward, its crossings kept inside the frame
  const outmost = Math.max(...spokes.map(s => s.r)) - e.capture.edge
  const scaffold: { thread: number; ends: [number, number][] }[] = []
  let prev: [number, number] = [0, e.hub.radius]
  for (let k = 1; e.hub.radius + (k / e.radii) * e.scaffold <= outmost + e.scaffold; k++) {
    const j = k % e.radii
    const r = Math.min(e.hub.radius + (k / e.radii) * e.scaffold, spokes[j].r - e.capture.edge)
    scaffold.push({ thread: lay(on(j, r)), ends: [prev, [j, r]] })
    prev = [j, r]
  }

  // the capture area: the largest ellipse inside the frame `capture.wide` times as wide as it is tall, its middle
  // `capture.drop` of its height below the hub; each spoke's edge where its way leaves it, `capture.edge` in
  const squash = (p: P): P => [p[0] / e.capture.wide, p[1]]
  const sq = frame.map(squash)
  const fits = (rho: number) => {
    const c: P = [0, -e.capture.drop * rho]
    for (let i = 0; i < n; i++) {
      const a = sq[i], b = sq[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = len2([ex, ey]) || 1
      const s = Math.max(0, Math.min(1, ((c[0] - a[0]) * ex + (c[1] - a[1]) * ey) / (l * l)))
      if (len2([c[0] - a[0] - ex * s, c[1] - a[1] - ey * s]) < rho) return false
    }
    return true
  }
  let lo = 0, hi = Math.max(...sq.map(len2))
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid }
  const rho = lo, mid: P = [0, -e.capture.drop * rho]
  const edge = spokes.map(s => {
    const d = squash(s.d), dd = d[0] * d[0] + d[1] * d[1], dc = d[0] * mid[0] + d[1] * mid[1]
    const t = (dc + Math.sqrt(dc * dc - dd * (mid[0] * mid[0] + mid[1] * mid[1] - rho * rho))) / dd
    return Math.min(t, s.r) - e.capture.edge
  })
  // the capture spiral, inward from the bottom, each spoke's crossings `capture.apart` apart, turning back where the
  // next would be within the free zone
  const crossed = new Array<number>(e.radii).fill(0)
  const next = (j: number) => edge[j] - crossed[j] * e.capture.apart
  const passes: { t: number; r: number }[][] = spokes.map(() => [])
  let j = 0
  for (let i = 1; i < e.radii; i++) if (edge[i] > edge[j]) j = i
  walk(on(j, next(j)))
  passes[j].push({ t: now, r: next(j) })
  crossed[j]++
  let step = 1
  for (;;) {
    let k = (j + step + e.radii) % e.radii
    if (next(k) < e.free) {
      step = -step
      k = (j + step + e.radii) % e.radii
      if (next(k) < e.free) break
    }
    lay(on(k, next(k)))
    passes[k].push({ t: now, r: next(k) })
    crossed[k]++
    j = k
  }
  const spun = now
  // each scaffold thread goes when the capture spiral first crosses one of its spokes further in than it; any left at
  // the end goes then
  for (const s of scaffold) {
    let gone = spun
    for (const [sj, sr] of s.ends) for (const p of passes[sj]) if (p.r <= sr) { gone = Math.min(gone, p.t); break }
    threads[s.thread].gone = gone
  }
  walk(hub)
  return { threads, legs, total: now, hub, across, up, facing, frame }
}

// The leg the spider is on at `t`, and where it is.
export function at(w: Woven, t: number): { leg: number; spider: V } {
  if (t >= w.total) return { leg: w.legs.length, spider: w.hub }
  let lo = 0, hi = w.legs.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (w.legs[mid].t1 <= t) lo = mid + 1
    else hi = mid
  }
  const g = w.legs[lo], s = g.t1 > g.t0 ? Math.max(0, Math.min(1, (t - g.t0) / (g.t1 - g.t0))) : 1
  return { leg: lo, spider: [g.from[0] + (g.to[0] - g.from[0]) * s, g.from[1] + (g.to[1] - g.from[1]) * s, g.from[2] + (g.to[2] - g.from[2]) * s] }
}

// Every thread there at `t`, the one being laid running to the spider: [a, b] pairs.
export function threadsAt(w: Woven, t: number): { lines: V[]; spider: V } {
  const { leg, spider } = at(w, t)
  const lines: V[] = []
  for (const th of w.threads) {
    if (th.born > t || th.gone <= t) continue
    if (th.laid > t) {
      if (leg < w.legs.length && w.threads[w.legs[leg].thread] === th) lines.push(th.a, spider)
      continue
    }
    lines.push(th.a, th.b)
  }
  return { lines, spider }
}

// Where a step from `p0` to `p1` goes through a finished web's slab within its frame, on its sheet; undefined if not.
export function through(w: Woven, thick: number, p0: V, p1: V): V | undefined {
  const rel = (p: V): V => [p[0] - w.hub[0], p[1] - w.hub[1], p[2] - w.hub[2]]
  const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const a = rel(p0), b = rel(p1)
  const z0 = dot(a, w.facing), z1 = dot(b, w.facing)
  let s: number
  if ((z0 > 0 && z1 < 0) || (z0 < 0 && z1 > 0)) s = z0 / (z0 - z1)
  else if (Math.abs(z1) <= thick / 2) s = 1
  else return undefined
  const q: V = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]
  const x = dot(q, w.across), y = q[1]
  // within the frame: crossings of a line to the right, odd
  let inside = false
  for (let i = 0, k = w.frame.length - 1; i < w.frame.length; k = i++) {
    const [xi, yi] = w.frame[i], [xk, yk] = w.frame[k]
    if (yi > y !== yk > y && x < ((xk - xi) * (y - yi)) / (yk - yi) + xi) inside = !inside
  }
  if (!inside) return undefined
  return [w.hub[0] + w.across[0] * x, w.hub[1] + y, w.hub[2] + w.across[2] * x]
}
