// A track's path and its shoes, pure, in the kit's frame (x right, y forward, z up), for tanks3d's browser half and
// its tests. `pathOf(track, arms)` is the closed line the middle of the band runs on as the arms stand: under each
// road wheel, round the sprocket, over the return rollers, round the idler, back under the wheels; in the way a shoe
// moves along it when the tank drives forward (under the wheels front to back). Each point is [y, z].
// `along(path, s)` is where on it a shoe is s metres along, and which way the band runs there: `{ at, way }`.
import * as math from '#plugins/math/math.sim.ts'
import { centreAt, type Track } from './tanks3d.facts.ts'

export type Path = { points: number[][]; lengths: number[]; total: number }

const ARC = 10 // points of each half turn round the sprocket and the idler

export function pathOf(tr: Track, arms: number[]): Path {
  const h = tr.thickness / 2
  const wheels = tr.wheels.map((w, k) => ({ c: centreAt(w.arm, arms[k] ?? w.arm.rest), r: w.radius }))
  const front = tr.idler.at[0] > tr.sprocket.at[0] ? tr.idler : tr.sprocket
  const back = front === tr.idler ? tr.sprocket : tr.idler
  const points: number[][] = []
  // under the wheels, front to back
  for (const w of [...wheels].sort((a, b) => b.c[0] - a.c[0])) points.push([w.c[0], w.c[1] - w.r - h])
  // round the back end, from under it up its back to over it
  const rb = back.radius + h
  for (let i = 0; i <= ARC; i++) {
    const a = -Math.PI / 2 - (i / ARC) * Math.PI
    points.push([back.at[0] + rb * math.cos(a), back.at[1] + rb * math.sin(a)])
  }
  // over the return rollers, back to front
  for (const r of [...(tr.rollers ?? [])].sort((a, b) => a.at[0] - b.at[0])) points.push([r.at[0], r.at[1] + r.radius + h])
  // round the front end, from over it down its front to under it
  const rf = front.radius + h
  for (let i = 0; i <= ARC; i++) {
    const a = Math.PI / 2 - (i / ARC) * Math.PI
    points.push([front.at[0] + rf * math.cos(a), front.at[1] + rf * math.sin(a)])
  }
  const lengths = [0]
  for (let i = 1; i <= points.length; i++) {
    const a = points[i - 1], b = points[i % points.length]
    lengths.push(lengths[i - 1] + math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  return { points, lengths, total: lengths[points.length] }
}

export function along(p: Path, s: number): { at: number[]; way: number[] } {
  const d = ((s % p.total) + p.total) % p.total
  let i = 1
  while (p.lengths[i] < d) i++
  const a = p.points[i - 1], b = p.points[i % p.points.length]
  const l = p.lengths[i] - p.lengths[i - 1] || 1
  const t = (d - p.lengths[i - 1]) / l
  return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], way: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }
}
