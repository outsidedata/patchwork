// swimmer3d: a kinematic body that swims, flyer3d for the water. A fish, a gator, an otter, a seal, a
// diver: it moves freely through the water between the bed and the surface, rises and sinks at set rates,
// floats up to the surface when it asks nothing up or down, rides the surface's swell, turns and banks into
// its turns and pitches its nose with its rise and its sink. It has a server half only: a rule calls `swim`,
// `seek` or `move` for its own row, and nothing is drawn here; anim draws the row as it draws a walker's, off
// the `pos`, `yaw`, `vel` and `grounded` swimmer3d writes.
//
// swimmer3d has no row and no prefab: it keeps no state of its own that changes. The water a truth swims in
// is made the first time a rule asks `waterOf` (The water, below), and nothing has to be made before the
// first body swims. The scene's `world.swimmer3d.kinds` is the table of the kinds whose rows swim, which a
// child scene inherits from the manager's `world` (`addons/scenemanager`). A kind's entry is every number
// its bodies are tuned by:
//   radius     metres: the body's size, and how far ahead of it `move` looks for deep water.
//   accel      1/s: `vel` eases toward `want` by 1 − exp(−accel·dt) a step, across and up alike.
//   turnRate   1/s: `yaw` eases toward its aim by 1 − exp(−turnRate·dt) a step.
//   turnMax    rad/s: the fastest `yaw` turns.
//   rise       m/s: the fastest it rises, and the rate it is lifted off the bed at.
//   sink       m/s: the fastest it sinks, and the rate it is lowered to the surface at from over it.
//   buoyancy   m/s: the rate a body asking nothing up or down rises toward the surface; 0 holds the depth
//              it swims at. At most `rise`.
//   float      metres: how far under the surface `pos` lies when the body floats at it, its draught: 0 for a
//              body whose `pos` is on the surface, a gator's belly a little under it.
//   clearance  metres: the least `pos` swims over the bed, where the water is deep enough.
//   span       metres: the side of the square the surface's height and lean are read over (ocean3d's
//              `floatAt`), so a body does not bob on ripples shorter than itself.
//   bank       radians of roll per rad/s of turn, 0 for a body that never leans.
//   bankMax    radians: the most it rolls from its turn.
//   pitch      radians of nose pitch per m/s of rise or sink, 0 for a body that stays level.
//   pitchMax   radians: the most it pitches, and the most it rolls, swell and turn together.
//   lean       1/s: `roll` and `pitch` ease toward what the turn, the rise and the swell ask by
//              1 − exp(−lean·dt) a step.
//   seekSpeed  m/s: the speed `seek` swims at.
// `swim`, `seek` and `move` look up `w.world.swimmer3d.kinds[<kind>]`, the kind a row's `as` names when it
// names one, else its own kind, and a kind the table does not name throws `swimmer3d kinds has no kind
// <kind>`. The table is checked the first time it is read: `check` throws `swimmer3d kind <kind>: <field>
// <value> is not a number above 0` (or `at or above 0` for buoyancy, float, clearance, bank, bankMax, pitch
// and pitchMax, which may be 0), and `swimmer3d kind <kind>: buoyancy <b> is above rise <r>`.
//
// A swimming row carries `pos` [x, y, z] metres (where its feet would stand on land: its belly), `yaw` (yaw
// θ faces (sin θ, cos θ), the camera law's), `vel` [x, y, z] m/s, y up, `grounded` (always true while it
// swims: the water holds it, so anim plays it in its gears and never in its falls), `speed` (the horizontal
// speed it moved at, m/s), `afloat` (true while it floats on the surface, which the next step reads; a row
// that leaves it out starts under the surface), and `pitch` and `roll` (radians, for its look to lay on the
// body: pitch positive nose up, roll positive left side up, the land's tilt's signs). Its rule sets the intents `want`, [x, y, z]
// (the velocity it asks for, m/s, y up) or [x, z] (the same, asking nothing up or down: the shape a row that
// also walks writes, walker's), and `face` (a yaw to turn to, or null: with null it turns toward the way
// `want` goes across, and holds its yaw while `want` goes nowhere across). `pos`, `vel` and `want` are always
// written as new arrays, never element by element, since an actor entry's arrays are the loaded scene's own.
// A `want` of three whose up part is 0 asks nothing up or down, as one of two does.
//
// The water is handed in by the rule, never imported: `Water = { bed(x, z), depth(x, z), surface(x, z,
// span) }`: the height of the bed under (x, z), the still water's depth over it (0 on dry land), and the
// surface over it read across a `span` square, `{ y, normal }`, its height and its face. A test writes its
// own. `waterOf(w)` is the water the scene's mods make (`addons/scenemanager`), `world.swimmer3d.mods`:
//   bed        `(w, x, z) → metres` (`terrain3d.swimmer3d.ts`, terrain3d's `rawAt`). A scene that names
//              none throws `swimmer3d is asked for the water its mods make, and the scene names no
//              world.swimmer3d.mods.bed`.
//   depth      `(w, x, z) → metres` (`terrain3d.swimmer3d.ts`, terrain3d's `depthAt`); with none named the
//              land is dry everywhere: every surface is the bed, and `move` never swims.
//   surface    `(w, x, z, span, depth) → { y, normal }`, handed the water's `depth` as a function of
//              (x, z) for the swell's shoaling (`ocean3d.swimmer3d.ts`, ocean3d's `floatAt`: the drawn sea,
//              its swell and all); with none named the water is still, its surface at bed + depth and its
//              normal straight up.
// `waterOf` makes the water once for each truth, the first time it is asked, and hands back that same water
// every step after, made again only when `world.swimmer3d.mods` changes (a dev page's panel edits the scene
// in place): each mod is found once.
//
// The column. At (x, z), with the surface's y and the bed b there, the water a body may be in runs from `lo`
// to `hi`: hi is y − float, where it floats; lo is b + clearance, held at or under hi and at or over b. Where
// the water is shallower than float, hi is b and so is lo: the body lies on the bed.
//
// `swim(me, w, dt, water)`, one step:
//   1. `vel` eases toward `want` by 1 − exp(−accel·dt): across as a vector, and up toward want's up part
//      held within [−sink, rise] where it asks up or down, else toward `buoyancy`; the result held within
//      [−sink, rise].
//   2. `yaw` eases the short way round toward `face`, or toward the bearing of `want`'s horizontal part when
//      `face` is null and that is not zero, by 1 − exp(−turnRate·dt), at most turnMax·dt, and is kept in
//      (−π, π].
//   3. The body moves by vel·dt.
//   4. Its height is held in the column at the new place. A body that began the step afloat (its row's
//      `afloat`) and does not ask down (want's up part under 0) rides the surface: it is put on hi, wherever
//      its `vel` would have taken it, `vel`'s upward part the rate it moved at, so it neither leaves the
//      surface nor is carried under it when the swell turns. Over `hi` it is put on hi, the surface it floats
//      at, so it rides the swell; from far over it, it is lowered at `sink`, never snapped, `vel`'s upward
//      part −sink. Under `lo` it is lifted at `rise` the same way, `vel`'s upward part rise. Put on a bound,
//      `vel`'s upward part is the rate that bound rose at under the move, hi or lo where the step began to
//      hi or lo where it ended, so a body floating at the surface goes up and down with the swell and carries
//      none of the speed it came onto it at past it. It never goes under the bed: a bed rising under it faster
//      than it is lifted puts it on the bed, `vel`'s upward part the rise it made.
//   5. `speed` is the horizontal speed of `vel`, and `grounded` true. `afloat` is true where it ends the
//      step on hi, over water deep enough that hi is over lo, else false. `roll` eases toward −bank times the
//      yaw rate step 2 turned at (a turn of rising yaw is to the left, and it leans into it, left side down),
//      held within ±bankMax, and `pitch` toward pitch times the upward speed step 4 made, held within
//      ±pitchMax; afloat, the swell's lean is added to both: the slope of the surface along the way it faces
//      and to its left, read off the surface's normal. Both are held within ±pitchMax, and eased by
//      1 − exp(−lean·dt).
//
// `seek(me, w, goal, arrive, water)` sets `want` toward the goal [x, y, z] at seekSpeed, sets `face` null,
// and hands back whether the body has arrived. The goal's height is held in the column under it, so a goal
// over the water is at its surface, one under the bed at the bed's clearance, and one on dry land on the
// land there. Within `arrive` metres of it, in 3D, `want` is [0, 0, 0] and it is true. Otherwise `want`
// points straight at it at min(seekSpeed, d·accel/4), d the distance left, the gain flyer3d's `seek` closes
// on a goal at without passing it.
//
// `move(me, w, dt, water)` is the step of a row that may walk too: one that has both walker's numbers and
// swimmer3d's is walked on land and swum once the water is deeper than its `wade`. Walker's side comes
// through two more mods, `world.swimmer3d.mods.wade` and `walk` (`walker.swimmer3d.ts`): `wade(w, me)`,
// the deepest water the row walks into, or undefined when walker has no numbers for it, and `walk(w, me,
// dt)`, one step of walker's `walk` on the ground walker's mods make. A scene that names one of the two and
// not the other throws `swimmer3d names world.swimmer3d.mods.<one> and no world.swimmer3d.mods.<other>`.
// With neither named, or a wade of undefined, `move` is `swim`. Otherwise each step it asks how deep the
// water is where the row is, at `pos`, and ahead of it, at the point `radius` metres from `pos` the way
// `want` goes across (`pos` again when it goes nowhere across). Deeper than wade at either, the row swims,
// and its `swimming` is true; not, it walks, and its `swimming` is false. A row that starts to walk has its
// `want` put back to walker's [x, z], its upward speed 0, `afloat` false and `grounded` true, so walker
// stands it on the bed under it from the surface it floated at. One
// that starts to swim keeps walker's `want`, which `swim` reads as asking nothing up or down, and rises
// from the bed at `buoyancy`. So a row never walks in water deeper than its wade and never asks walker to
// step past it: it swims there instead, and coming back it walks out of the water where the water under it
// and ahead of it has shallowed to its wade.
//
// `numbers(me, w)` is a row's kind's numbers, `kindOf(me)` the kind it swims as, and `columnOf(k, water, x,
// z)` the column at (x, z), for a rule that needs them. `submerged(me, w, water, tall)` is whether a body
// `tall` metres tall is wholly under the surface, its top (`pos` plus `tall`) under the surface where it is: a
// rule plays its underwater look by it, so a body rising off a shallow bed to float, its back already out of
// the water, keeps its surface look.
//
// Every number a game tunes is in `kinds`. What stays in the code is TOLERANCE, the smallest horizontal
// `want` that counts as going across, and the gain accel/4, which is the method's.
//
// swimmer3d needs no plugin listed before or after it: it has no row and no browser half, and is not named
// in `plugins`. A scene's `<scene>.sim.ts` imports `swim`, `seek`, `move` and `waterOf` for its kinds' rules;
// npc3d's `swimmer` body swims an NPC by them.
import type { Row, W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'

// A kind's numbers, `world.swimmer3d.kinds[<kind>]` (above).
export type Numbers = {
  radius: number; accel: number; turnRate: number; turnMax: number; rise: number; sink: number
  buoyancy: number; float: number; clearance: number; span: number; bank: number; bankMax: number
  pitch: number; pitchMax: number; lean: number; seekSpeed: number
}
// The surface over a point: its height, and the normal of its face there.
export type Surface = { y: number; normal: number[] }
// The water a body swims in (The water, above).
export type Water = {
  bed(x: number, z: number): number
  depth(x: number, z: number): number
  surface(x: number, z: number, span: number): Surface
}
// The mods `waterOf` and `move` ask for (`world.swimmer3d.mods`).
export type Bed = (w: W, x: number, z: number) => number
export type Depth = (w: W, x: number, z: number) => number
export type SurfaceOf = (w: W, x: number, z: number, span: number, depth: (x: number, z: number) => number) => Surface
export type Wade = (w: W, me: Row) => number | undefined
export type Walk = (w: W, me: Row, dt: number) => void
// A swimming row's data (above).
export type Swimmer = {
  pos: number[]; yaw: number; vel: number[]; grounded: boolean; speed: number; pitch: number; roll: number
  want: number[]; face: number | null; afloat?: boolean; swimming?: boolean
}
// The water a body may be in at a point (The column, above), and the surface there.
export type Column = { lo: number; hi: number; top: number; bed: number; normal: number[] }

const TOLERANCE = 1e-9
const UP = [0, 1, 0]

// Which numbers may be 0; every other must be above it.
const FIELDS: Record<keyof Numbers, 'zero' | 'above'> = {
  radius: 'above', accel: 'above', turnRate: 'above', turnMax: 'above', rise: 'above', sink: 'above',
  buoyancy: 'zero', float: 'zero', clearance: 'zero', span: 'above', bank: 'zero', bankMax: 'zero',
  pitch: 'zero', pitchMax: 'zero', lean: 'above', seekSpeed: 'above',
}

// Throws a sentence naming the kind whose numbers cannot be swum by.
export function check(kinds: Record<string, Numbers>) {
  for (const [name, k] of Object.entries(kinds)) {
    for (const [f, least] of Object.entries(FIELDS) as [keyof Numbers, 'zero' | 'above'][]) {
      const v = k[f]
      if (!Number.isFinite(v) || (least === 'zero' ? v < 0 : v <= 0)) {
        throw new Error(`swimmer3d kind ${name}: ${f} ${v} is not a number ${least === 'zero' ? 'at or above' : 'above'} 0`)
      }
    }
    if (k.buoyancy > k.rise) throw new Error(`swimmer3d kind ${name}: buoyancy ${k.buoyancy} is above rise ${k.rise}`)
  }
}

// The scene's table, `world.swimmer3d.kinds`, checked the first time it is read.
const checked = new WeakSet<object>()
function table(w: W): Record<string, Numbers> {
  const kinds = w.world.swimmer3d.kinds as Record<string, Numbers>
  if (!checked.has(kinds)) {
    check(kinds)
    checked.add(kinds)
  }
  return kinds
}

// The kind whose entry a row swims by: the kind its `as` names, or its own.
export const kindOf = (me: Row): string => (typeof me.data.as === 'string' ? me.data.as : me.kind)

export function numbers(me: Row, w: W): Numbers {
  const kind = kindOf(me)
  const k = table(w)[kind]
  if (!k) throw new Error(`swimmer3d kinds has no kind ${kind}`)
  return k
}

// ---------------------------------------------------------------- the water a truth keeps

// Whether two values of the scene file are the same: the same number (NaN the same as NaN), string,
// boolean or null, or arrays and plain objects of the same, item by item and field by field, a field
// holding undefined the same as one not there.
function same(a: unknown, b: unknown): boolean {
  if (a === b || (a !== a && b !== b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) {
    const c = b as unknown[]
    if (a.length !== c.length) return false
    for (let i = 0; i < a.length; i++) if (!same(a[i], c[i])) return false
    return true
  }
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  for (const k in x) if (!same(x[k], y[k])) return false
  for (const k in y) if (!(k in x) && y[k] !== undefined) return false
  return true
}

// The water the scene's mods make, made once for each truth and kept beside a copy of the mods it was made
// from, until `world.swimmer3d.mods` changes.
const waters = new WeakMap<W, { mods: unknown; water: Water }>()

export function waterOf(w: W): Water {
  const mods = w.world.swimmer3d?.mods ?? null
  const was = waters.get(w)
  if (was && same(was.mods, mods)) return was.water
  const bed = mod<Bed>(w.world, 'swimmer3d', 'bed')
  if (!bed) throw new Error('swimmer3d is asked for the water its mods make, and the scene names no world.swimmer3d.mods.bed')
  const depthMod = mod<Depth>(w.world, 'swimmer3d', 'depth')
  const surfaceMod = mod<SurfaceOf>(w.world, 'swimmer3d', 'surface')
  const depth = depthMod ? (x: number, z: number) => depthMod(w, x, z) : () => 0
  const water: Water = {
    bed: (x, z) => bed(w, x, z),
    depth,
    surface: surfaceMod
      ? (x, z, span) => surfaceMod(w, x, z, span, depth)
      : (x, z) => ({ y: bed(w, x, z) + depth(x, z), normal: UP }),
  }
  waters.set(w, { mods: structuredClone(mods), water })
  return water
}

// ---------------------------------------------------------------- the column

export function columnOf(k: Numbers, water: Water, x: number, z: number): Column {
  const s = water.surface(x, z, k.span)
  const bed = water.bed(x, z)
  const top = s.y - k.float
  const hi = Math.max(top, bed)
  const lo = Math.max(bed, Math.min(bed + k.clearance, hi))
  return { lo, hi, top, bed, normal: s.normal }
}

// Whether a body `tall` metres tall, its `pos` its belly, is under the surface: its top, pos + tall, under the
// surface where it is.
export function submerged(me: Row, w: W, water: Water, tall: number): boolean {
  const k = numbers(me, w)
  const [x, y, z] = (me.data as Swimmer).pos
  return y + tall < water.surface(x, z, k.span).y
}

// ---------------------------------------------------------------- one step

const wrap = (a: number) => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI))
const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
// `want` across, [x, z], whichever shape it is written in.
const acrossOf = (want: number[]): number[] => (want.length === 3 ? [want[0], want[2]] : [want[0], want[1]])
// Whether `want` asks up or down: a `want` of three whose up part is not 0.
const asks = (want: number[]) => want.length === 3 && want[1] !== 0
// Whether `want` goes across: its horizontal part is not zero.
const across = (want: number[]) => {
  const [x, z] = acrossOf(want)
  return math.hypot(x, z) > TOLERANCE
}

// `yaw` eased the short way round toward `face`, or toward the bearing of `want` across when `face` is null
// and that is not zero, at most turnMax·dt (step 2).
function turn(b: Swimmer, k: Numbers, dt: number) {
  const [ax, az] = acrossOf(b.want)
  const aim = b.face ?? (across(b.want) ? math.atan2(ax, az) : null)
  if (aim === null) return
  const most = k.turnMax * dt
  b.yaw = wrap(b.yaw + within(wrap(aim - b.yaw) * (1 - math.exp(-k.turnRate * dt)), -most, most))
}

// The swell's lean at a surface of normal `n` for a body facing `yaw`: the slope of the surface along the
// way it faces (its pitch, nose up where the surface rises ahead) and to its left (its roll, left side up).
function swell(n: number[], yaw: number): { pitch: number; roll: number } {
  const fx = math.sin(yaw), fz = math.cos(yaw)
  const lx = math.cos(yaw), lz = -math.sin(yaw)
  return {
    pitch: math.atan(-(n[0] * fx + n[2] * fz) / n[1]),
    roll: math.atan(-(n[0] * lx + n[2] * lz) / n[1]),
  }
}

export function swim(me: Row, w: W, dt: number, water: Water) {
  const k = numbers(me, w)
  const b = me.data as Swimmer
  const [px, py, pz] = b.pos
  const [ax, az] = acrossOf(b.want)
  // 1. The velocity eases toward `want`; asking nothing up or down, up toward buoyancy.
  const ease = 1 - math.exp(-k.accel * dt)
  const vx = b.vel[0] + (ax - b.vel[0]) * ease
  const vz = b.vel[2] + (az - b.vel[2]) * ease
  const aim = asks(b.want) ? within(b.want[1], -k.sink, k.rise) : k.buoyancy
  let vy = within(b.vel[1] + (aim - b.vel[1]) * ease, -k.sink, k.rise)
  // 2. The turn, and the rate it turned at.
  const was = b.yaw
  turn(b, k, dt)
  const rate = wrap(b.yaw - was) / dt
  // 3. The move.
  const x = px + vx * dt, z = pz + vz * dt
  let y = py + vy * dt
  // 4. The height held in the column there. A body held on a bound moves up and down as that bound does
  // under the move: the column where the step began, and the column there.
  const c0 = columnOf(k, water, px, pz)
  const c = columnOf(k, water, x, z)
  const down = asks(b.want) && b.want[1] < 0
  if (!down && b.afloat === true && c.hi > c.lo) {
    // Afloat as the step began and not asking down, it rides the surface where it has moved to.
    y = c.hi
    vy = (c.hi - py) / dt
  } else if (y > c.hi) {
    const lowered = py - k.sink * dt
    if (lowered <= c.hi) {
      y = c.hi
      vy = (c.hi - c0.hi) / dt
    } else {
      y = lowered
      vy = -k.sink
    }
  } else if (y < c.lo) {
    const lifted = py + k.rise * dt
    if (lifted >= c.lo) {
      y = c.lo
      vy = (c.lo - c0.lo) / dt
    } else {
      y = lifted
      vy = k.rise
    }
  }
  if (y < c.bed) {
    y = c.bed
    vy = (y - py) / dt
  }
  // 5. Its speed, and the lean of its turn, its rise and the swell it floats on.
  b.pos = [x, y, z]
  b.vel = [vx, vy, vz]
  b.speed = math.hypot(vx, vz)
  b.grounded = true
  const floating = c.hi > c.lo && y >= c.hi - TOLERANCE
  if (b.afloat !== floating) b.afloat = floating
  const lean = floating ? swell(c.normal, b.yaw) : { pitch: 0, roll: 0 }
  const roll = within(lean.roll + within(-k.bank * rate, -k.bankMax, k.bankMax), -k.pitchMax, k.pitchMax)
  const pitch = within(lean.pitch + k.pitch * vy, -k.pitchMax, k.pitchMax)
  const e = 1 - math.exp(-k.lean * dt)
  b.roll += (roll - b.roll) * e
  b.pitch += (pitch - b.pitch) * e
}

// ---------------------------------------------------------------- seek

export function seek(me: Row, w: W, goal: number[], arrive: number, water: Water): boolean {
  const k = numbers(me, w)
  const b = me.data as Swimmer
  b.face = null
  const c = columnOf(k, water, goal[0], goal[2])
  const to = [goal[0], within(goal[1], c.lo, c.hi), goal[2]]
  const d = [to[0] - b.pos[0], to[1] - b.pos[1], to[2] - b.pos[2]]
  const m = math.hypot(d[0], d[1], d[2])
  if (m <= arrive) {
    b.want = [0, 0, 0]
    return true
  }
  const s = Math.min(k.seekSpeed, (m * k.accel) / 4) / m
  b.want = [d[0] * s, d[1] * s, d[2] * s]
  return false
}

// ---------------------------------------------------------------- walking and swimming

export function move(me: Row, w: W, dt: number, water: Water) {
  const wade = mod<Wade>(w.world, 'swimmer3d', 'wade')
  const walk = mod<Walk>(w.world, 'swimmer3d', 'walk')
  if (!wade || !walk) {
    if (wade) throw new Error('swimmer3d names world.swimmer3d.mods.wade and no world.swimmer3d.mods.walk')
    if (walk) throw new Error('swimmer3d names world.swimmer3d.mods.walk and no world.swimmer3d.mods.wade')
    return swim(me, w, dt, water)
  }
  const most = wade(w, me)
  if (most === undefined) return swim(me, w, dt, water)
  const k = numbers(me, w)
  const b = me.data as Swimmer
  const [ax, az] = acrossOf(b.want)
  const m = math.hypot(ax, az)
  const ahead = m > TOLERANCE ? [b.pos[0] + (ax / m) * k.radius, b.pos[2] + (az / m) * k.radius] : [b.pos[0], b.pos[2]]
  if (Math.max(water.depth(b.pos[0], b.pos[2]), water.depth(ahead[0], ahead[1])) > most) {
    if (b.swimming !== true) b.swimming = true
    return swim(me, w, dt, water)
  }
  if (b.swimming !== false) {
    b.swimming = false
    if (b.want.length === 3) b.want = [b.want[0], b.want[2]]
    b.vel = [b.vel[0], 0, b.vel[2]]
    b.grounded = true
    if (b.afloat) b.afloat = false
  }
  walk(w, me, dt)
}
