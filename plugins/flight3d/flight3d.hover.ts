// flight3d's hover: a second way for a plane to fly, beside its wing's (`flight3d.sim.ts`), for a man with a jetpack.
// A plane whose entry of `world.flight3d.planes` has a `hover` has two modes and a button between them (`switchMode`):
// hover, where he stands upright in the air, goes gently where the stick asks and stops when it is let go; and
// original mode, which is flight3d's own flying of the plane, not changed by anything here. A plane with no `hover`
// never comes here. Nothing is held off the row, so the server, a predicting page and a replay fly the same.
//
// The row's own fields, written by `readyHover`, `switchMode` and the step:
//   hovering   the mode: true in hover, false in original mode.
//   hover      how far into hover he is, 0 original mode to 1 hover: it moves toward `hovering` over `hover.into`
//              seconds going in and `hover.launch.seconds` going out.
//   heading    the way he faces in hover, rad clockwise from −Z seen from above.
//
// THE BLEND. A step works out what original mode would push and turn him by, and what hover would (`hoverPush`), and
// flies the two mixed by `hoverShare`. Both work on the one place, speed, attitude and turn, so a switch at any
// moment, from any attitude, never jumps. With `hover` at 0 nothing of this is run.
//
// UPRIGHT. A plane's nose is −Z and its back +Y, so a man flown as a plane flies head first. Upright, his head (the
// nose) is up and his back is behind him. `sightOf` is the attitude he looks along: level along his heading in hover,
// along the nose in original mode.
//
// IN HOVER the stick asks for a velocity, in the frame of his `heading`: `pitch` forward and back (stick forward is
// forward), `yaw` to the left and right, `throttling` up and down; `roll` turns him. He is pushed toward it by
// `answer` times what he is short, `brake` at the most, leaning the way he is asked to go and back against the speed
// he is losing. The lever goes to `lever`, and `leverUp` more climbing, which is what his flame is drawn by.
//
// ON THE GROUND. In hover his feet, `stand` under his middle, meet the ground and he stands: let go he stays, asked up
// he lifts off. Sinking faster than `land` he is not caught, and crashes where his middle meets it, as in original mode.
//
// THE LAUNCH, the way out of hover: the lever is full at the press, and while the blend lasts he is pushed along his
// heading, `launch.pitch` up, toward `launch.speed` (never slowed to it), so original mode takes over at a speed it
// flies at.
import * as math from '#plugins/math/math.sim.ts'
import { fromAttitude, fromHeading, noseOf, rotate, smootherstep, unrotate, type Flight, type Plane, type Quat, type Vec3 } from './flight3d.sim.ts'

/** A plane's hover (`world.flight3d.planes.<p>.hover`). */
export type Hover = {
  ahead: number; back: number; side: number; climb: number; sink: number // m/s at full stick, each way
  answer: number // 1/s, how fast his speed closes on what is asked
  brake: number // m/s², the most hover pushes him
  turn: number // rad/s at full stick
  righting: number // rad/s, how fast he comes to the attitude hover wants
  lean: number // rad, the most he leans
  lever: number; leverUp: number // the lever in a hover, and what a full climb adds
  stand: number // m, his middle over his feet
  land: number // m/s, the fastest sink he lands from
  into: number // s, original mode into hover
  launch: { seconds: number; speed: number; pitch: number; push: number } // hover into original mode: s, m/s, rad nose up, m/s² at most
}

type Ground = (x: number, z: number) => number

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)
const toward = (now: number, want: number, step: number) => (now < want ? Math.min(now + step, want) : Math.max(now - step, want))
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** a then, in a's own frame, b. */
export const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]

/** Plane `type`'s hover, or undefined for a plane with none. */
export const hoverOf = (f: Flight, type: string): Hover | undefined => f.planes[type]?.hover

/** How much of him hover flies, 0 to 1, eased at both ends of the blend. */
export const hoverShare = (p: Pick<Plane, 'hover'>) => (p.hover ? smootherstep(0, 1, p.hover) : 0)

/** The attitude he looks along: a plane's own in original mode, level along his heading in hover, and between the two
 *  through a switch. */
export function sightOf(p: Pick<Plane, 'rot' | 'hover' | 'heading'>): Quat {
  const s = hoverShare(p)
  if (!s) return p.rot
  const level = fromHeading(p.heading ?? 0)
  const near = p.rot[0] * level[0] + p.rot[1] * level[1] + p.rot[2] * level[2] + p.rot[3] * level[3] < 0 ? -s : s
  const q = p.rot.map((v, i) => v * (1 - s) + level[i] * near)
  const n = math.hypot(q[0], q[1], q[2], q[3]) || 1
  return q.map(v => v / n) as Quat
}

/** `p` put in hover where it is, upright, facing `heading`. Nothing for a plane with no hover. */
export function readyHover(p: Plane, f: Flight, heading: number) {
  const k = hoverOf(f, p.type)
  if (!k) return
  Object.assign(p, { hovering: true, hover: 1, heading, rot: fromAttitude(heading, Math.PI / 2), throttle: k.lever })
}

/** The button: hover to original mode, with the lever full, or original mode to hover. Nothing for a plane with no
 *  hover, or a crashed one. Going into hover he faces the way he is going, or the way his nose points when he is slower
 *  than hover's own `ahead`. */
export function switchMode(p: Plane, f: Flight) {
  const k = hoverOf(f, p.type)
  if (!k || p.crashed) return
  p.hovering = !p.hovering
  if (!p.hovering) p.throttle = 1
  else if (!p.hover) {
    const way = math.hypot(p.vel[0], p.vel[2]) > k.ahead ? p.vel : rotate(p.rot, [0, 0, -1])
    p.heading = math.atan2(way[0], -way[2])
  }
}

const standing = (p: Plane, k: Hover, ground?: Ground) => !!ground && p.pos[1] <= ground(p.pos[0], p.pos[2]) + k.stand + 0.01

/** What hover does to him now, net of his weight: `push`, m/s² in the world, and `twist`, rad/s² in the body. Pure. */
export function hoverPush(p: Plane, k: Hover, ground?: Ground): { push: Vec3; twist: Vec3 } {
  const heading = p.heading ?? 0
  const ahead = noseOf(heading), right = [math.cos(heading), 0, math.sin(heading)]
  let want: Vec3, most: number, attitude: Quat, turning = 0
  if (p.hovering) {
    const up = clamp(p.throttling, -1, 1)
    const planted = standing(p, k, ground) && up <= 0
    const fore = planted ? 0 : -clamp(p.pitch, -1, 1), side = planted ? 0 : clamp(p.yaw, -1, 1)
    const goFore = fore * (fore > 0 ? k.ahead : k.back), goSide = side * k.side
    want = [ahead[0] * goFore + right[0] * goSide, up * (up > 0 ? k.climb : k.sink), ahead[2] * goFore + right[2] * goSide]
    most = k.brake
    // Leaning with what is asked, and against the speed being lost.
    const lean = planted ? 0 : k.lean * clamp((2 * goFore - dot(p.vel, ahead)) / k.ahead, -1, 1)
    const tilt = planted ? 0 : k.lean * clamp((2 * goSide - dot(p.vel, right)) / k.side, -1, 1)
    const h = math.sin(tilt / 2)
    attitude = times([ahead[0] * h, 0, ahead[2] * h, math.cos(tilt / 2)], fromAttitude(heading, Math.PI / 2 - lean))
    turning = k.turn * clamp(p.roll, -1, 1)
  } else {
    const { speed, pitch, push } = k.launch, c = math.cos(pitch)
    const way = [ahead[0] * c, math.sin(pitch), ahead[2] * c]
    const go = Math.max(speed, dot(p.vel, way))
    want = way.map(v => v * go)
    most = push
    attitude = fromAttitude(heading, pitch)
  }
  const push = want.map((v, i) => k.answer * (v - p.vel[i]))
  const size = math.hypot(push[0], push[1], push[2])
  if (size > most) for (let i = 0; i < 3; i++) push[i] *= most / size
  // The turn from his attitude to the one wanted, about one body axis, closed on critically damped.
  let e = times([-p.rot[0], -p.rot[1], -p.rot[2], p.rot[3]], attitude)
  if (e[3] < 0) e = e.map(v => -v) as Quat
  const s = math.hypot(e[0], e[1], e[2]), off = s > 1e-9 ? (2 * math.atan2(s, e[3])) / s : 0
  const spin = unrotate(p.rot, [0, -turning, 0]), r = k.righting
  return { push, twist: [0, 1, 2].map(i => r * r * e[i] * off - 2 * r * (p.spin[i] - spin[i])) }
}

/** Where a step to `now` leaves him in hover, his feet on the ground if it took them under it, his sink stopped. Feet
 *  already under it, as they are when he comes upright low down, are lifted at `climb`, never snapped. */
export function onFeet(p: Plane, k: Hover, now: Vec3, dt: number, ground: Ground): Vec3 {
  const floor = ground(now[0], now[2]) + k.stand
  if (now[1] >= floor || -p.vel[1] > k.land) return now
  const under = Math.max(0, ground(p.pos[0], p.pos[2]) + k.stand - p.pos[1])
  p.vel = [p.vel[0], Math.max(0, p.vel[1]), p.vel[2]]
  return [now[0], Math.max(now[1], floor - Math.max(0, under - k.climb * dt)), now[2]]
}

/** The blend, the heading and, in hover, the lever moved on a step. */
export function moveHover(p: Plane, k: Hover, throttleRate: number, dt: number) {
  p.hover = toward(p.hover ?? 0, p.hovering ? 1 : 0, dt / (p.hovering ? k.into : k.launch.seconds))
  if (!p.hovering) return
  const heading = (p.heading ?? 0) + k.turn * clamp(p.roll, -1, 1) * dt
  p.heading = math.atan2(math.sin(heading), math.cos(heading))
  p.throttle = toward(p.throttle, k.lever + k.leverUp * clamp(p.throttling, 0, 1), throttleRate * dt)
}
