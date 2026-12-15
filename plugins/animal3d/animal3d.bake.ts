// animal3d's bake, run on node by a game's bake and never loaded by a page: anim's `table` for every clip of an
// animal's item (`plugins/anim/anim.sim.ts`, the rig file's `table`), which the item's anim kind names as its
// `measured`. It came whole from the wateringhole's bake. The clips are measured off the item's own glb, as its bones
// are posed by them, at `rows` points through each:
//   dur      the clip's length, seconds
//   forward, left   metres the body goes over the ground by the clip's end, in its own frame at the start (ahead toward
//            the bone `front` from the bone `back` at rest, left the up crossed with ahead): at each point the hips'
//            move less the move of the feet planted then, a foot being planted while it is within `planted` metres of
//            the lowest it gets in that clip. With `contact: "lowest"` the one foot planted at each point is the foot
//            lowest over its own lowest, when it is that foot at both ends of the step. A clip the measure's `speeds`
//            names goes straight ahead at that many metres a second instead
//   yaw      degrees the facing has turned by the end, positive left
//   rise, height, low   the hips' highest over their first, their first height, and the most they dip under it, metres
//   peak     the second the fastest foot moves fastest
//   travel   rows `[t, forward, left, yawDeg]` every tenth of a second and at `dur`
// A game's measure for an item, `Measure`: `{ front, back, feet, planted, rows, contact?, speeds? }`.
import fs from 'node:fs'
import * as THREE from 'three'
import { unpack } from '#plugins/supershader3d/supershader3d.glb.ts'

export type Measure = { front: string; back: string; feet: string[]; planted: number; rows: number; contact?: 'lowest'; speeds?: Record<string, number> }
type Row = { dur: number; forward: number; left: number; yaw: number; rise: number; height: number; low: number; peak: number; travel: number[][] }

// A track's value at t, straight between its keys (a rotation the short way), held past either end.
function sample(times: Float32Array, values: Float32Array, width: number, t: number): number[] {
  const n = times.length
  if (t <= times[0]) return Array.from(values.subarray(0, width))
  if (t >= times[n - 1]) return Array.from(values.subarray((n - 1) * width, n * width))
  let i = 1
  while (times[i] < t) i++
  const a = (t - times[i - 1]) / (times[i] - times[i - 1])
  const p = values.subarray((i - 1) * width, i * width), q = values.subarray(i * width, (i + 1) * width)
  if (width === 4) return new THREE.Quaternion(p[0], p[1], p[2], p[3]).slerp(new THREE.Quaternion(q[0], q[1], q[2], q[3]), a).toArray()
  return Array.from(p, (v, k) => v + (q[k] - v) * a)
}

// Every clip of an item measured as anim's table (the header).
export async function measured(item: string, glb: string, clips: Record<string, { animation?: string }>, m: Measure): Promise<Record<string, Row>> {
  const u = await unpack(new Uint8Array(fs.readFileSync(glb)))
  const bones = u.skin?.bones
  if (!bones) throw new Error(`animal3d's measure: the item ${item} has no skin to measure`)
  const index = (suffix: string) => {
    const i = bones.findIndex(b => b.name === suffix || b.name.endsWith(` ${suffix}`))
    if (i < 0) throw new Error(`animal3d's measure: the item ${item} has no bone ${suffix}: its bones are ${bones.map(b => b.name).join(', ')}`)
    return i
  }
  const front = index(m.front), back = index(m.back), feet = m.feet.map(index)
  const up = new THREE.Vector3(0, 1, 0)
  // every bone's place in the item's frame, posed by the tracks given at t (no tracks: at rest)
  const pose = (tracks: (typeof u.animations)[number]['tracks'], t: number) => {
    const world: THREE.Matrix4[] = []
    bones.forEach((b, k) => {
      let pos = b.translation, rot = b.rotation, scale = b.scale
      for (const tr of tracks) if (tr.joint === k) {
        if (tr.path === 'translation') pos = sample(tr.times, tr.values, 3, t)
        else if (tr.path === 'rotation') rot = sample(tr.times, tr.values, 4, t)
        else scale = sample(tr.times, tr.values, 3, t)
      }
      const local = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion(...rot), new THREE.Vector3(...scale))
      world.push(b.parent < 0 ? local : world[b.parent].clone().multiply(local))
    })
    return world.map(w => new THREE.Vector3().setFromMatrixPosition(w))
  }
  const across = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Vector3(a.x - b.x, 0, a.z - b.z).normalize()
  const rest = pose([], 0)
  const ahead = across(rest[front], rest[back]), left = new THREE.Vector3().crossVectors(up, ahead)
  const out: Record<string, Row> = {}
  for (const [name, c] of Object.entries(clips)) {
    if (c.animation === undefined) continue
    const a = u.animations.find(x => x.name === c.animation)
    if (!a) throw new Error(`animal3d's measure: the item ${item}'s clip ${name} plays the animation ${c.animation}, which its glb has not`)
    const t0 = Math.min(...a.tracks.map(t => t.times[0])), t1 = Math.max(...a.tracks.map(t => t.times[t.times.length - 1]))
    const dur = t1 - t0
    const N = m.rows
    const points = Array.from({ length: N + 1 }, (_, i) => pose(a.tracks, t0 + (dur * i) / N))
    const lows = feet.map(f => Math.min(...points.map(p => p[f].y)))
    const planted = (i: number, j: number) => points[i][feet[j]].y <= lows[j] + m.planted
    const lowest = (i: number) => feet.map((f, j) => [points[i][f].y - lows[j], j]).sort((x, y) => x[0] - y[0])[0][1]
    // over the ground: each step's hips move less its planted feet's mean move, laid down in the start's frame
    const ground: THREE.Vector3[] = [new THREE.Vector3()]
    // a clip whose feet plant on nothing (a swim) is given the speed the measure's `speeds` names for it: straight
    // ahead, that many metres a second
    const forced = m.speeds?.[name]
    for (let i = 1; i <= N; i++) {
      if (forced !== undefined) {
        ground.push(ahead.clone().multiplyScalar((forced * dur * i) / N))
        continue
      }
      const step = new THREE.Vector3().subVectors(points[i][back], points[i - 1][back])
      // `contact: "lowest"`: the foot on the ground is the one lowest over its own lowest, when it is so at both points
      const down = m.contact === 'lowest'
        ? [lowest(i)].filter(j => lowest(i - 1) === j)
        : feet.map((_, j) => j).filter(j => planted(i, j) && planted(i - 1, j))
      if (down.length) {
        const push = new THREE.Vector3()
        for (const j of down) push.add(new THREE.Vector3().subVectors(points[i][feet[j]], points[i - 1][feet[j]]))
        step.sub(push.divideScalar(down.length))
      }
      step.y = 0
      ground.push(ground[i - 1].clone().add(step))
    }
    const yawAt = (i: number) => {
      const f = across(points[i][front], points[i][back])
      return (Math.atan2(f.dot(left), f.dot(ahead)) * 180) / Math.PI
    }
    const at = (i: number) => [+((dur * i) / N).toFixed(4), +ground[i].dot(ahead).toFixed(4), +ground[i].dot(left).toFixed(4), +yawAt(i).toFixed(3)]
    const travel: number[][] = []
    for (let s = 0; s < dur; s += 0.1) travel.push(at(Math.round((s / dur) * N)))
    travel.push(at(N))
    travel[travel.length - 1][0] = +dur.toFixed(4)
    const hips = points.map(p => p[back].y)
    let peak = 0, fastest = 0
    for (let i = 1; i <= N; i++) for (const f of feet) {
      const v = points[i][f].distanceTo(points[i - 1][f]) / (dur / N)
      if (v > fastest) { fastest = v; peak = (dur * i) / N }
    }
    const end = at(N)
    out[name] = {
      dur: +dur.toFixed(4), forward: end[1], left: end[2], yaw: end[3],
      rise: +(Math.max(...hips) - hips[0]).toFixed(4), height: +hips[0].toFixed(4), low: +(hips[0] - Math.min(...hips)).toFixed(4),
      peak: +peak.toFixed(4), travel,
    }
  }
  return out
}
