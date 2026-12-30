// drone3d's autopilot: it flies a drone round a course of gates by the two sticks, on a racing line planned once.
//
// A game hands it the course, `{ closed, start, gates }`:
//   closed   true when the last gate leads back to the first.
//   start    { pos, yaw }: where the drone starts and the way it faces, for a course that is not closed.
//   gates    in the order flown, each { pos, yaw, size }: the middle of its opening (m), the way it is flown through,
//            (sin yaw, cos yaw), and its opening, [across, tall] (m).
//
// `planned(world, drone, course, dt, flight)` is the plan for one drone, `dt` the scene's step. `flight` is the row's own
// `flight`, for a plan that suits its battery as it is now; a game makes the plan again as the battery runs down. With none it is
// planned on a full battery:
//   THE LINE. One smooth curve through the middle of every gate, going through each the way it is flown. Between two gates it
//   is the plainest curve that leaves the one and meets the next that way, so gates round an even turn give an even turn. It
//   is kept as points `step` metres apart.
//   WHAT THE DRONE CAN DO is measured first, by flying it as the scene's modeling flies it, held still in moving air as in a
//   wind tunnel: how hard it pushes along its own top at each place of the throttle stick and each speed of the air down
//   through or up through its propellers, and how hard the air drags it sideways. `tunnel` says how finely.
//   THE SPEED. At each point the fastest the drone can go there. All its thrust but `reserve` is what it has: holding it
//   up, bending its path and beating its drag come out of that, and what is left speeds it up or slows it down. So it is slow
//   round a tight bend, flat out along a straight, and brakes before the bend. Between speeding up and slowing down it is
//   given the time the drone takes to turn over.
//
// `piloted(me, w, plan, flown, dt)` is the two sticks for this step, `{ left, right, flown }`: `left` and `right` are the acts'
// [x, y] (`sticks`, `drone3d.sim.ts`), and `flown` is what it remembers of the drone (`Flown`), handed back in at the next step. A
// game keeps `flown` on the drone's row, and `begun(w, plan, pos)` is what it is for a drone that begins hanging still at `pos`. It reads the line a little ahead of the drone, by the time its motors and its
// turning take to answer, tips the drone so its thrust bends its path as the line bends there, and adds a pull back to the line.
// It flies in the mode `acro`.
//
// `world.drone3d.autopilot`:
//   reserve    0 to 1, the share of its thrust the plan leaves unused, for the pull back to the line.
//   step       m, between two points of the line.
//   correct    { place, speed, tilt, turn }: how hard it pulls back. `place`, m/s² for each metre it is off the line. `speed`,
//              m/s² for each m/s it is off the line's speed, or moving off the line. `tilt`, rad/s of turn for each radian its
//              top is tipped away from where it should be. `turn`, rad/s for each radian its nose is turned away from the line.
//   tunnel     { speed, sticks, settle }: what the drone can do is measured every `speed` m/s of air, at `sticks` places of the
//              throttle stick from its bottom to its top, each held `settle` seconds, the second half of which is read.
import type { Row, W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import { CALM } from './drone3d.air.ts'
import { fly, ratesOf, turned, type Drone, type Rate } from './drone3d.sim.ts'

export type Gate = { pos: number[]; yaw: number; size: number[] }
export type Course = { closed: boolean; start: { pos: number[]; yaw: number }; gates: Gate[] }
export type Autopilot = { reserve: number; step: number; correct: { place: number; speed: number; tilt: number; turn: number }; tunnel: { speed: number; sticks: number; settle: number } }
/** What a drone can do. `push[m][k]` is the m/s² it gains along its own top, its weight aside, with the throttle stick at
 *  `sticks[k]` and the air coming at `m * speed` m/s down through its propellers, as it does when it flies top first.
 *  `drag[m]` is the m/s² it loses flying `m * speed` m/s flat, side on. Air coming up through its propellers, as when it
 *  slows down, is not measured: it is taken to push as it does in still air, which is less than it does.
 *  `lag` is the seconds its push takes to come most of the way (63%) from hanging still to full throttle, `up`, and back, `down`. */
export type Can = { speed: number; sticks: number[]; push: number[][]; drag: number[]; lag: { up: number; down: number } }
/** A course planned for one drone. `pos`, `way` and `bend` are the line's points, the way it goes at each (a unit) and how it
 *  bends there (1/m, toward the inside); `speed` the m/s planned at each and `gain` the m/s² along the line; `gates` the point
 *  at the middle of each gate, and `can` what the drone can do. */
export type Plan = { can: Can; closed: boolean; step: number; pos: number[][]; way: number[][]; bend: number[][]; speed: number[]; gain: number[]; gates: number[] }

type V = number[]
const add = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V) => math.hypot(a[0], a[1], a[2])
const unit = (a: V): V => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l] }
const along = (yaw: number): V => [math.sin(yaw), 0, math.cos(yaw)]

/** What the drone can do, measured: it is flown held still, level, in still air moving past it, and what it gains is read.
 *  `flight` is a row's `flight`, for a drone of realistic modeling measured with its battery and motors as they are; with
 *  none it is measured whole, on a full battery. */
export function measured(world: Record<string, any>, drone: string, dt: number, flight: unknown = null): Can {
  const { gravity, air, autopilot: { tunnel } } = world.drone3d
  const still = { drone3d: { ...world.drone3d, mods: {}, air: { ...(air ?? CALM), wind: [0, 0], gusts: 0, turbulence: 0 } } }
  const w = { world: still } as unknown as W
  const steps = Math.round(tunnel.settle / dt)
  const fresh = (vel: V, throttle: number) =>
    ({ id: 0, kind: '', data: { drone, mode: 'acro', pos: [0, 0, 0], rot: [0, 0, 0, 1], vel, spin: [0, 0, 0], thrust: 0, throttle, yaw: 0, pitch: 0, roll: 0, crashed: false, flight: structuredClone(flight) } }) as unknown as Row
  // A step of it held where it is, and what it gained in it, m/s², its weight aside.
  const gained = (me: Row, vel: V): V => {
    Object.assign(me.data, { pos: [0, 0, 0], rot: [0, 0, 0, 1], vel: [...vel], spin: [0, 0, 0] })
    fly(me, w, dt)
    return me.data.vel.map((v: number, a: number) => (v - vel[a]) / dt + (a === 1 ? gravity : 0))
  }
  const held = (vel: V, throttle: number): V => {
    const me = fresh(vel, throttle), sum = [0, 0, 0]
    for (let i = 0; i < steps; i++) { const g = gained(me, vel); if (i >= steps / 2) g.forEach((v, a) => { sum[a] += v }) }
    const read = steps - Math.ceil(steps / 2)
    return sum.map(v => v / read)
  }
  // The seconds its push takes to come 63% of the way from where one place of the throttle stick settles it to where another does.
  const lagged = (from: number, to: number) => {
    const me = fresh([0, 0, 0], from), still = [0, 0, 0]
    let was = 0
    for (let i = 0; i < steps; i++) was = gained(me, still)[1]
    me.data.throttle = to
    const run: number[] = []
    for (let i = 0; i < steps; i++) run.push(gained(me, still)[1])
    const mark = was + (run.at(-1)! - was) * 0.632, i = run.findIndex(v => (to > from ? v >= mark : v <= mark)), before = i ? run[i - 1] : was
    return (i + (mark - before) / (run[i] - before)) * dt
  }
  const sticks = Array.from({ length: tunnel.sticks }, (_, k) => -1 + (2 * k) / (tunnel.sticks - 1))
  // Faster and faster top first at full throttle, until it gains nothing: no drone flies faster than that.
  let rows = 0
  while (held([0, (rows + 1) * tunnel.speed, 0], 1)[1] > 0) rows++
  rows++
  const push = Array.from({ length: rows + 1 }, (_, m) => sticks.map(stick => held([0, m * tunnel.speed, 0], stick)[1]))
  const drag = Array.from({ length: rows + 1 }, (_, m) => -held([m * tunnel.speed, 0, 0], 0)[0])
  return { speed: tunnel.speed, sticks, push, drag, lag: { up: lagged(0, 1), down: lagged(1, 0) } }
}

// Between the two entries of `list` either side of the place `at`.
const between = (list: number[], at: number) => {
  const i = Math.max(0, Math.min(list.length - 2, Math.floor(at))), f = Math.max(0, Math.min(1, at - i))
  return list[i] + (list[i + 1] - list[i]) * f
}
// What it gains along its top with the air at `air` m/s through its propellers and the stick at `stick`.
const pushAt = (can: Can, air: number, stick: number) => {
  const k = ((stick + 1) / 2) * (can.sticks.length - 1), m = Math.max(0, air) / can.speed
  const i = Math.max(0, Math.min(can.push.length - 2, Math.floor(m))), f = Math.max(0, Math.min(1, m - i))
  const low = between(can.push[i], k)
  return low + (between(can.push[i + 1], k) - low) * f
}

// The thrust that gives a drone moving at `vel` the m/s² `asks`, its weight counted in `asks`: the way its top points, `up`,
// how hard it pushes along it, `hard`, and the air through its propellers, `air`. The air's drag from the side tips it further.
function thrust(can: Can, vel: V, asks: V): { up: V; hard: number; air: number } {
  const v = len(vel), all = len(asks)
  if (all < 1e-6) return { up: [0, 1, 0], hard: 0, air: v ? vel[1] : 0 }
  const straight = asks.map(x => x / all)
  if (v < 1e-6) return { up: straight, hard: all, air: 0 }
  const way = vel.map(x => x / v), lean = add(way, straight, -dot(way, straight)), wide = len(lean)
  // Moving straight along what is asked, or straight against it, no air comes from the side.
  if (wide < 1e-6) return { up: straight, hard: all, air: v * dot(way, straight) }
  // Its top is tipped from what is asked toward the way it moves, by the angle at which the pull of what is asked back
  // across its top is the drag of the air coming from the side. Between none and all the way over there is one such angle.
  const toward = lean.map(x => x / wide), whole = math.atan2(wide, dot(way, straight))
  const tipped = (angle: number) => add(straight.map(x => x * math.cos(angle)), toward, math.sin(angle))
  let low = 0, high = whole
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2
    if (all * math.sin(mid) < between(can.drag, (v * math.sin(whole - mid)) / can.speed)) low = mid; else high = mid
  }
  const angle = (low + high) / 2
  return { up: tipped(angle), hard: all * math.cos(angle), air: v * math.cos(whole - angle) }
}

// The curve from `a` going `va` to `b` going `vb`, at `t` of its way, 0 to 1.
function curve(a: V, va: V, b: V, vb: V, t: number): V {
  const t2 = t * t, t3 = t2 * t
  const ha = 2 * t3 - 3 * t2 + 1, hva = t3 - 2 * t2 + t, hb = 1 - ha, hvb = t3 - t2
  return [0, 1, 2].map(i => a[i] * ha + va[i] * hva + b[i] * hb + vb[i] * hvb)
}

/** The line of a course: its points `step` apart, and the point at the middle of each gate. */
export function line(course: Course, { step }: Pick<Autopilot, 'step'>): Pick<Plan, 'closed' | 'step' | 'pos' | 'way' | 'bend' | 'gates'> {
  const { closed, start, gates } = course
  // Fine points first, and how far along the line each gate's middle is.
  const fine: V[] = [], marks: number[] = []
  let far = 0
  const put = (p: V) => { if (fine.length) far += len(sub(p, fine.at(-1)!)); fine.push(p) }
  const joined = (a: V, da: V, b: V, db: V) => {
    const chord = len(sub(b, a)), n = Math.max(8, Math.ceil((chord * 8) / step))
    for (let i = 1; i <= n; i++) put(curve(a, da.map(v => v * chord), b, db.map(v => v * chord), i / n))
  }
  if (closed) put(gates[0].pos)
  else { put(start.pos); joined(start.pos, along(start.yaw), gates[0].pos, along(gates[0].yaw)) }
  gates.forEach((g, i) => {
    marks.push(far)
    const next = gates[i + 1] ?? (closed ? gates[0] : undefined)
    if (next) joined(g.pos, along(g.yaw), next.pos, along(next.yaw))
  })
  // The same line at points `step` apart. A closed one's step is stretched so a whole number of them goes round.
  const count = closed ? Math.round(far / step) : Math.floor(far / step) + 1, each = closed ? far / count : step
  const pos: V[] = []
  let seg = 0, before = 0
  for (let i = 0; i < count; i++) {
    const want = i * each
    for (;;) {
      const l = len(sub(fine[seg + 1], fine[seg]))
      if (before + l >= want || seg === fine.length - 2) { pos.push(add(fine[seg], sub(fine[seg + 1], fine[seg]), l ? (want - before) / l : 0)); break }
      before += l; seg++
    }
  }
  const at = (i: number) => (closed ? pos[(i + count) % count] : pos[Math.max(0, Math.min(count - 1, i))])
  const way = pos.map((_, i) => unit(sub(at(i + 1), at(i - 1))))
  const wayAt = (i: number) => (closed ? way[(i + count) % count] : way[Math.max(0, Math.min(count - 1, i))])
  const bend = pos.map((_, i) => sub(wayAt(i + 1), wayAt(i - 1)).map(v => v / (2 * each)))
  return { closed, step: each, pos, way, bend, gates: marks.map(m => (closed ? Math.round(m / each) % count : Math.min(count - 1, Math.round(m / each)))) }
}

// Whether a drone can go `v` m/s along `way` where the line bends by `bend`, gaining `gain` m/s², on `share` of its thrust.
function can(c: Can, share: number, gravity: number, way: V, bend: V, v: number, gain: number): boolean {
  const t = thrust(c, way.map(x => x * v), [0, 1, 2].map(i => v * v * bend[i] + gain * way[i] + (i === 1 ? gravity : 0)))
  return t.hard <= share * pushAt(c, t.air, 1)
}

// The largest `x` from `low` up to `high` that `ok` holds for, `ok` holding at `low` and for nothing past where it first fails.
function most(low: number, high: number, ok: (x: number) => boolean): number {
  if (ok(high)) return high
  for (let i = 0; i < 16; i++) { const mid = (low + high) / 2; if (ok(mid)) low = mid; else high = mid }
  return low
}

/** The plan of a course for a drone: its line, and the speed at each point of it. */
export function planned(world: Record<string, any>, drone: string, course: Course, dt: number, flight: unknown = null): Plan {
  const { gravity, drones, autopilot } = world.drone3d as { gravity: number; drones: Record<string, Drone>; autopilot: Autopilot }
  if (!autopilot) throw new Error('the scene gives no world.drone3d.autopilot')
  const k = drones[drone], l = line(course, autopilot), n = l.pos.length, ds = l.step
  const c = measured(world, drone, dt, flight), share = 1 - autopilot.reserve
  const ok = (i: number, v: number, gain: number) => can(c, share, gravity, l.way[i], l.bend[i], v, gain)
  // The fastest it is measured at, which it goes nowhere: the most any speed is looked for under.
  const top = (c.push.length - 1) * c.speed, has = Math.max(...c.push.map(row => row.at(-1)!))
  const speed = l.pos.map((_, i) => most(0, top, v => ok(i, v, 0)))
  // Each point's speed is no more than it can reach from the point before, and no more than it can slow from for the point
  // after. Twice round a closed line, so the speed over its join is the speed it comes round with.
  const rounds = course.closed ? 2 : 1
  const reached = () => {
    for (let r = 0; r < rounds; r++)
      for (let i = 0; i < (course.closed ? n : n - 1); i++) {
        const j = (i + 1) % n, up = most(0, 2 * has, g => ok(i, speed[i], g))
        speed[j] = Math.min(speed[j], Math.sqrt(speed[i] * speed[i] + 2 * up * ds))
      }
  }
  reached()
  for (let r = 0; r < rounds; r++)
    for (let j = course.closed ? n - 1 : n - 2; j >= 0; j--) {
      const i = (j + 1) % n, down = most(0, 2 * has, g => ok(i, speed[i], -g))
      speed[j] = Math.min(speed[j], Math.sqrt(speed[i] * speed[i] + 2 * down * ds))
    }
  // Its thrust cannot swing from speeding it up to slowing it down at once: its motors let go, the drone turns over, half a
  // turn at the most its sticks ask for, less the reserve, and its motors pick up again. So over the distance it covers in that time the speed is evened out: the
  // least speed near each point, then the mean of those, which is never more than the speed there was.
  const flip = Math.PI / ((Math.min(k.rates.pitch.max, k.rates.roll.max) * Math.PI) / 180 * (1 - autopilot.reserve))
  const near = (of: number[], i: number, f: (part: number[]) => number) => {
    const half = Math.max(1, Math.round((speed[i] * flip) / 2 / ds)), part: number[] = []
    for (let a = i - half; a <= i + half; a++) part.push(course.closed ? of[((a % n) + n) % n] : of[Math.max(0, Math.min(n - 1, a))])
    return f(part)
  }
  const least = speed.map((_, i) => near(speed, i, part => Math.min(...part)))
  const even = speed.map((_, i) => near(least, i, part => part.reduce((sum, v) => sum + v, 0) / part.length))
  even.forEach((v, i) => { speed[i] = Math.min(speed[i], v) })
  // A course that is not closed starts standing still.
  if (!course.closed) { speed[0] = 0; reached() }
  const gain = speed.map((v, i) => { const next = course.closed ? speed[(i + 1) % n] : speed[Math.min(n - 1, i + 1)]; return (next * next - v * v) / (2 * ds) })
  return { ...l, can: c, speed, gain }
}

// The stick that asks for `rate` °/s.
function stickFor(r: Rate, rate: number): number {
  let lo = -1, hi = 1
  for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (ratesOf(r, mid) < rate) lo = mid; else hi = mid }
  return (lo + hi) / 2
}

// The attitude whose top is `up` and whose nose is as near `nose` as that allows, a quaternion [x, y, z, w].
function facing(up: V, nose: V): number[] {
  const back = unit(sub(nose, up.map(v => v * dot(nose, up))).map(v => -v)), right = cross(up, back)
  const [m00, m10, m20] = right, [m01, m11, m21] = up, [m02, m12, m22] = back
  const trace = m00 + m11 + m22
  if (trace > 0) { const s = 2 * Math.sqrt(trace + 1); return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4] }
  if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s] }
  if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s] }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
  return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]
}

/** What the autopilot remembers of a drone from one step to the next: the point of the line it is beside, and the push its
 *  motors are taken to give now, m/s². */
export type Flown = { at: number; push: number }

/** What it remembers of a drone that begins on `plan` hanging still at `pos`: beside the nearest point of the line. */
export function begun(w: W, plan: Plan, pos: number[]): Flown {
  let at = 0
  plan.pos.forEach((p, i) => { if (len(sub(p, pos)) < len(sub(plan.pos[at], pos))) at = i })
  return { at, push: w.world.drone3d.gravity }
}

/** The two sticks that fly `me` along `plan` this step, and what to remember of it for the next. */
export function piloted(me: Row, w: W, plan: Plan, flown: Flown, dt: number): { left: [number, number]; right: [number, number]; flown: Flown } {
  const { gravity, drones, autopilot } = w.world.drone3d as { gravity: number; drones: Record<string, Drone>; autopilot: Autopilot }
  const { place, speed, tilt, turn } = autopilot.correct
  const d = me.data, k = drones[d.drone], n = plan.pos.length
  const wrap = (i: number) => (plan.closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)))
  // The point it is beside: on from the last one while the next is nearer.
  let i = wrap(flown.at)
  while (wrap(i + 1) !== i && len(sub(plan.pos[wrap(i + 1)], d.pos)) < len(sub(plan.pos[i], d.pos))) i = wrap(i + 1)
  // The line where the drone will be once its motors and its turning have answered.
  const fast = dot(d.vel, plan.way[i])
  const j = wrap(i + Math.round((Math.max(0, fast) * (plan.can.lag.up + 1 / tilt)) / plan.step))
  const off = sub(plan.pos[i], d.pos), beside = add(off, plan.way[i], -dot(off, plan.way[i]))
  const drift = add(d.vel, plan.way[i], -fast)
  // What it is asked, in the order it is given when its thrust cannot give all of it: holding itself up, then staying on the
  // line (the line's bend and the pull back to it), then its speed along the line.
  const stay = [0, 1, 2].map(a => fast * fast * plan.bend[j][a] + place * beside[a] - speed * drift[a])
  const go = [0, 1, 2].map(a => plan.gain[j] * plan.way[j][a] + speed * (plan.speed[i] - fast) * plan.way[i][a])
  const within = (staying: number, going: number) => {
    const t = thrust(plan.can, d.vel, [0, 1, 2].map(a => stay[a] * staying + go[a] * going + (a === 1 ? gravity : 0)))
    return { ...t, fits: t.hard <= pushAt(plan.can, t.air, 1) }
  }
  const staying = most(0, 1, share => within(share, 0).fits)
  const { up, hard } = within(staying, staying < 1 ? 0 : most(0, 1, share => within(1, share).fits))
  const [x, y, z, s] = d.rot
  const top = turned(d.rot, [0, 1, 0]), nose = turned(d.rot, [0, 0, -1])
  const push = up.map(v => v * hard)
  // Its nose along the line, seen from above; where the line goes straight up or down, as it is.
  const level = [plan.way[j][0], 0, plan.way[j][2]], ahead = len(level) > 1e-3 ? level : nose
  const want = facing(up, Math.abs(dot(unit(ahead), up)) > 0.999 ? top.map(v => -v) : ahead)
  // Tipping first: the shortest turn that brings its top to `up`, which never turns it about its top. Its motors turn it about
  // its top far more weakly than they tip it, so the nose is brought round apart from that, by `turn`.
  const over = cross(top, up), sine = len(over), tip = math.atan2(sine, dot(top, up))
  const about = sine > 1e-6 ? turned([-x, -y, -z, s], over.map(v => (v / sine) * tip)) : [0, 0, 0]
  const [a, b, c, e] = want
  const round = 2 * math.atan2(s * b + x * c - y * e - z * a, s * e + x * a + y * b + z * c)
  const swing = round > Math.PI ? round - 2 * Math.PI : round < -Math.PI ? round + 2 * Math.PI : round
  const ask = [about[0] * tilt, swing * turn, about[2] * tilt].map(v => (v * 180) / Math.PI)
  // The thrust that holds its height as asked while it is still tipping over to `up`, and never more than all that is asked.
  const held = top[1] > 0.05 && push[1] > 0 ? Math.min(hard, push[1] / top[1]) : Math.max(0, dot(push, top))
  // The throttle stick that gives that, with the air through its propellers as it is now.
  // Its motors take time to answer, so it is asked the push that brings what they give now to `held` in this one step, as far
  // as the stick goes; and what they will give after the step is remembered.
  const air = dot(d.vel, top), full = pushAt(plan.can, air, 1), none = pushAt(plan.can, air, -1)
  const answers = (lag: number) => 1 - math.exp(-dt / lag)
  const lead = Math.max(none, Math.min(full, flown.push + (held - flown.push) / answers(held > flown.push ? plan.can.lag.up : plan.can.lag.down)))
  let low = -1, high = 1
  for (let n = 0; n < 20; n++) { const mid = (low + high) / 2; if (pushAt(plan.can, air, mid) < lead) low = mid; else high = mid }
  const throttle = (low + high) / 2
  const push2 = flown.push + (lead - flown.push) * answers(lead > flown.push ? plan.can.lag.up : plan.can.lag.down)
  return { left: [stickFor(k.rates.yaw, -ask[1]), -throttle], right: [stickFor(k.rates.roll, -ask[2]), stickFor(k.rates.pitch, ask[0])], flown: { at: i, push: push2 } }
}
