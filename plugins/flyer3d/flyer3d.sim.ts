// flyer3d: a kinematic body that flies, a walker for the sky. A bird, a bat, a bee, a dragon: it holds
// a height over the ground under it, climbs and dives at set rates, turns and banks into its turns,
// pitches its nose with its climb, takes off from the ground and settles back onto it. It has a server
// half only: a rule calls `fly` and `seek` for its own row, and nothing is drawn here; anim draws the
// row as it draws a walker's, off the `pos`, `yaw`, `vel` and `grounded` flyer3d writes.
//
// flyer3d has no row and no prefab: it keeps no state of its own that changes. The air a truth flies in
// is made the first time a rule asks `airOf` (The air, below), and nothing has to be made before the
// first body flies. The scene's `world.flyer3d.kinds` is the table of the kinds whose rows fly, which a
// child scene inherits from the manager's `world` (`addons/scenemanager`). A kind's entry is every
// number its bodies are tuned by:
//   radius     metres: the body's size, for whatever meets it.
//   accel      1/s: `vel` eases toward `want` by 1 − exp(−accel·dt) a step, across and up alike.
//   turnRate   1/s: `yaw` eases toward its aim by 1 − exp(−turnRate·dt) a step.
//   turnMax    rad/s: the fastest `yaw` turns, so a big bird swings round at a steady rate and eases in
//              only at the end.
//   climb      m/s: the fastest it rises, and the rate the clearance lifts it at.
//   dive       m/s: the fastest it falls, and the rate the ceiling lowers it at.
//   clearance  metres: the lowest it flies over the ground under it, 0 to skim it.
//   ceiling    metres: the highest it flies over the ground under it; above clearance.
//   bank       radians of roll per rad/s of turn, 0 for a body that never leans.
//   bankMax    radians: the most it rolls.
//   pitch      radians of nose pitch per m/s of climb or dive, 0 for a body that stays level.
//   pitchMax   radians: the most it pitches.
//   lean       1/s: `roll` and `pitch` ease toward what the turn and the climb ask by
//              1 − exp(−lean·dt) a step, so a bird rolls into a turn and out of it smoothly.
//   perch      metres: the height over the ground at or under which a body asking to go down, or
//              not at all, and not across, settles on the ground. Above 0.
//   seekSpeed  m/s: the speed `seek` flies at.
// `fly` and `seek` look up `w.world.flyer3d.kinds[<kind>]`, the kind a row's `as` names when it names
// one (a seat's `player` row that is a `toucan` flies as one), else its own kind, and a kind the table
// does not name throws `flyer3d kinds has no kind <kind>`. The table is checked the first time it is
// read: `check` throws `flyer3d kind <kind>: <field> <value> is not a number above 0` (or `at or above
// 0` for clearance, bank, bankMax, pitch and pitchMax, which may be 0), and `flyer3d kind <kind>:
// ceiling <c> is not above clearance <c>`.
//
// A flying row carries `pos` [x, y, z] metres, `yaw` (yaw θ faces (sin θ, cos θ), the camera law's),
// `vel` [x, y, z] m/s, y up, `grounded` (true while it stands on the ground, perched), `speed` (the
// horizontal speed it moved at, m/s), and `pitch` and `roll` (radians, for its look to lay on the body:
// pitch positive nose up, roll positive leaning into a turn of rising yaw). Its rule sets the intents
// `want` [x, y, z] (the velocity it asks for, m/s, y up) and `face` (a yaw to turn to, or null: with
// null it turns toward the way `want` goes across, and holds its yaw while `want` goes nowhere across).
// `pos`, `vel` and `want` are always written as new arrays, never element by element, since an actor
// entry's arrays are the loaded scene's own.
//
// The air is handed in by the rule, never imported: `Air = { height(x, z) }`, the height of the ground
// a body flies over and lands on, the water's surface where there is water (a bird flies over a pond at
// the pond's surface and settles on it, never under it). A test writes its own. `airOf(w)` is the air
// the scene's mods make (`addons/scenemanager`): `world.flyer3d.mods: { height }` names the plugin that
// provides it (`terrain3d.flyer3d.ts`, terrain3d's `heightAt`), and a scene that names no `height`
// throws `flyer3d is asked for the air its mods make, and the scene names no world.flyer3d.mods.height`.
// `airOf` makes the air once for each truth, the first time it is asked, and hands back that same air
// every step after, made again only when `world.flyer3d.mods` changes (a dev page's panel edits the
// scene in place): the mod is found once.
//
// `fly(me, w, dt, air)`, one step:
//   1. A `grounded` body whose `want` asks neither up (want[1] > 0) nor across (its horizontal part not
//      zero) stays where it stands: on the ground at `air.height`, `vel` zero, `speed` 0, its `yaw`
//      turning toward `face` as step 3 turns it, `roll` and `pitch` easing toward 0. Asked up or across,
//      it takes off: `grounded` is false and it flies this same step.
//   2. `vel` eases toward `want` by 1 − exp(−accel·dt): across as a vector, and up toward want[1] held
//      within [−dive, climb], the result held there too.
//   3. `yaw` eases the short way round toward `face`, or toward the bearing of `want`'s horizontal part
//      when `face` is null and that is not zero, by 1 − exp(−turnRate·dt), at most turnMax·dt, and is
//      kept in (−π, π].
//   4. The body moves by vel·dt.
//   5. Its height is held over the ground at the new place, g = air.height(x, z), while it flies: under
//      g + clearance it is lifted, rising from where it was at `climb` (and `vel`'s upward part is
//      climb) until it reaches it, never snapped up; reaching it, it is put on it, and `vel`'s upward
//      part is the higher of its own and the rate the ground rose under the move, so a body held at the
//      clearance follows the ground's rise; reaching it without asking up (want[1] ≤ 0), `vel`'s upward
//      part is the ground's rate alone, so the climb it was lifted at carries it no higher. A body that
//      began the step at or under the clearance and does not ask up rests on it: the rise its own `vel`
//      would carry it up past the clearance is taken off. Between the clearance and the ceiling it
//      goes where its `vel` takes it, so over ground that falls away it holds the height it flies at
//      until it asks down. Over g + ceiling it is lowered at `dive` the same way, reaching it with the
//      lower of its own and the ground's rate (the ground's alone when it does not ask down), and one
//      that began the step at or over the ceiling and does not ask down (want[1] ≥ 0) rests on it. A
//      body perching, its `want` zero across and asking down (want[1] < 0), is not held by the
//      clearance, so it can come down to the ground. Nothing goes into the ground: a body the move takes
//      under g (ground rising faster than `climb` lifts) is put on g, `vel`'s upward part the rise it
//      made.
//   6. A body whose `want` asks not up (want[1] ≤ 0) and not across, at or under `perch` over g,
//      settles: it is put on g, `vel` zero, `grounded` true.
//   7. `speed` is the horizontal speed of `vel`. `roll` eases toward bank times the yaw rate step 3
//      turned at, held within ±bankMax, and `pitch` toward pitch times the upward speed step 5 made,
//      held within ±pitchMax, both by 1 − exp(−lean·dt); a body on the ground eases both toward 0.
//
// `seek(me, w, goal, arrive, air, speed?)` sets `want` toward the goal [x, y, z] at `speed`, its kind's seekSpeed
// when none is given (animal3d hands the speed of the clip a bird flies on), sets `face`
// null, and hands back whether the body has arrived. The goal's height is held where the body can fly:
// at most ceiling over the ground under the goal; a goal under clearance over that ground is a perch,
// on the ground there. To a goal in the air: within `arrive` metres of it, in 3D, `want` is [0, 0, 0]
// and it is true. Otherwise `want` points straight at the goal at min(seekSpeed, d·accel/4), d the
// distance left: inside 4·seekSpeed/accel metres it slows with the distance, at the gain accel/4 that
// damps critically a body whose `vel` eases toward `want` at accel, so it closes on the goal without
// passing it; it aims at the goal itself whichever way it faces, so it never circles it. To a perch: it
// flies at the point clearance over the perch, the same way, until it is within `arrive` of the perch
// across; there it wants nothing across and down at min(dive, h·accel/4), h its height over the ground
// under it, so it comes down slowing and settles (`fly`, step 6); grounded within `arrive` of the perch
// across, `want` is [0, 0, 0] and it is true.
//
// `numbers(me, w)` is a row's kind's numbers and `kindOf(me)` the kind it flies as, for a rule that
// needs them.
//
// Every number a game tunes is in `kinds`. What stays in the code is TOLERANCE, the smallest horizontal
// `want` that counts as going across, and the gain accel/4, which is the method's: it is the one gain
// that closes on a goal fastest without passing it.
//
// flyer3d needs no plugin listed before or after it: it has no row and no browser half, and is not
// named in `plugins`. A scene's `<scene>.sim.ts` imports `fly`, `seek` and `airOf` for its kinds' rules.
import type { Row, W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'

// A kind's numbers, `world.flyer3d.kinds[<kind>]` (above).
export type Numbers = {
  radius: number; accel: number; turnRate: number; turnMax: number; climb: number; dive: number
  clearance: number; ceiling: number; bank: number; bankMax: number; pitch: number; pitchMax: number
  lean: number; perch: number; seekSpeed: number
}
// The air a body flies in: the height of the ground under (x, z), the water's surface where there is
// water.
export type Air = { height(x: number, z: number): number }
// A flying row's data (above).
export type Flyer = {
  pos: number[]; yaw: number; vel: number[]; grounded: boolean; speed: number; pitch: number; roll: number
  want: number[]; face: number | null
}

const TOLERANCE = 1e-9

// Which numbers may be 0; every other must be above it.
const FIELDS: Record<keyof Numbers, 'zero' | 'above'> = {
  radius: 'above', accel: 'above', turnRate: 'above', turnMax: 'above', climb: 'above', dive: 'above',
  clearance: 'zero', ceiling: 'above', bank: 'zero', bankMax: 'zero', pitch: 'zero', pitchMax: 'zero',
  lean: 'above', perch: 'above', seekSpeed: 'above',
}

// Throws a sentence naming the kind whose numbers cannot be flown by.
export function check(kinds: Record<string, Numbers>) {
  for (const [name, k] of Object.entries(kinds)) {
    for (const [f, least] of Object.entries(FIELDS) as [keyof Numbers, 'zero' | 'above'][]) {
      const v = k[f]
      if (!Number.isFinite(v) || (least === 'zero' ? v < 0 : v <= 0)) {
        throw new Error(`flyer3d kind ${name}: ${f} ${v} is not a number ${least === 'zero' ? 'at or above' : 'above'} 0`)
      }
    }
    if (!(k.ceiling > k.clearance)) throw new Error(`flyer3d kind ${name}: ceiling ${k.ceiling} is not above clearance ${k.clearance}`)
  }
}

// The scene's table, `world.flyer3d.kinds`, checked the first time it is read.
const checked = new WeakSet<object>()
function table(w: W): Record<string, Numbers> {
  const kinds = w.world.flyer3d.kinds as Record<string, Numbers>
  if (!checked.has(kinds)) {
    check(kinds)
    checked.add(kinds)
  }
  return kinds
}

// The kind whose entry a row flies by: the kind its `as` names, or its own.
export const kindOf = (me: Row): string => (typeof me.data.as === 'string' ? me.data.as : me.kind)

export function numbers(me: Row, w: W): Numbers {
  const kind = kindOf(me)
  const k = table(w)[kind]
  if (!k) throw new Error(`flyer3d kinds has no kind ${kind}`)
  return k
}

// ---------------------------------------------------------------- the air a truth keeps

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

// The air the scene's mods make, made once for each truth and kept beside a copy of the mods it was made
// from, until `world.flyer3d.mods` changes.
const airs = new WeakMap<W, { mods: unknown; air: Air }>()

export function airOf(w: W): Air {
  const mods = w.world.flyer3d?.mods ?? null
  const was = airs.get(w)
  if (was && same(was.mods, mods)) return was.air
  const height = mod<(w: W, x: number, z: number) => number>(w.world, 'flyer3d', 'height')
  if (!height) throw new Error('flyer3d is asked for the air its mods make, and the scene names no world.flyer3d.mods.height')
  const air: Air = { height: (x, z) => height(w, x, z) }
  airs.set(w, { mods: structuredClone(mods), air })
  return air
}

// ---------------------------------------------------------------- one step

const wrap = (a: number) => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI))
const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
// Whether `want` goes across: its horizontal part is not zero.
const across = (want: number[]) => math.hypot(want[0], want[2]) > TOLERANCE

// `yaw` eased the short way round toward `face`, or toward the bearing of `want` across when `face` is
// null and that is not zero, at most turnMax·dt (step 3).
function turn(b: Flyer, k: Numbers, dt: number) {
  const aim = b.face ?? (across(b.want) ? math.atan2(b.want[0], b.want[2]) : null)
  if (aim === null) return
  const most = k.turnMax * dt
  b.yaw = wrap(b.yaw + within(wrap(aim - b.yaw) * (1 - math.exp(-k.turnRate * dt)), -most, most))
}

// `roll` and `pitch` eased toward their aims by 1 − exp(−lean·dt) (step 7).
function lay(b: Flyer, k: Numbers, dt: number, roll: number, pitch: number) {
  const ease = 1 - math.exp(-k.lean * dt)
  b.roll += (roll - b.roll) * ease
  b.pitch += (pitch - b.pitch) * ease
}

export function fly(me: Row, w: W, dt: number, air: Air) {
  const k = numbers(me, w)
  const b = me.data as Flyer
  const [px, py, pz] = b.pos
  const goes = across(b.want)
  // 1. Perched, it stays until asked up or across.
  if (b.grounded) {
    if (!(b.want[1] > 0) && !goes) {
      turn(b, k, dt)
      lay(b, k, dt, 0, 0)
      b.pos = [px, air.height(px, pz), pz]
      b.vel = [0, 0, 0]
      b.speed = 0
      return
    }
    b.grounded = false
  }
  // 2. The velocity eases toward `want`, up held within [−dive, climb].
  const ease = 1 - math.exp(-k.accel * dt)
  const vx = b.vel[0] + (b.want[0] - b.vel[0]) * ease
  const vz = b.vel[2] + (b.want[2] - b.vel[2]) * ease
  const up = within(b.want[1], -k.dive, k.climb)
  let vy = within(b.vel[1] + (up - b.vel[1]) * ease, -k.dive, k.climb)
  // 3. The turn, and the rate it turned at.
  const was = b.yaw
  turn(b, k, dt)
  const rate = wrap(b.yaw - was) / dt
  // 4. The move.
  const x = px + vx * dt, z = pz + vz * dt
  let y = py + vy * dt
  // 5. The height held over the ground there.
  const g = air.height(x, z)
  const perching = !goes && b.want[1] < 0
  // The ground where the step began, and how fast it rose under the move: the rate a body held at a
  // bound moves with it.
  const g0 = air.height(px, pz)
  const rise = (g - g0) / dt
  if (!perching && y < g + k.clearance) {
    const lifted = py + k.climb * dt
    if (lifted >= g + k.clearance) {
      y = g + k.clearance
      vy = b.want[1] > 0 ? Math.max(vy, rise) : rise
    } else if (lifted > y) {
      y = lifted
      vy = k.climb
    }
  } else if (!perching && py <= g0 + k.clearance && !(b.want[1] > 0)) {
    // At or under the clearance as the step began, and not asking higher, it rests on it: what its own
    // `vel` would carry it up past it is taken off.
    if (y > py) {
      y = Math.max(g + k.clearance, py)
      vy = (y - py) / dt
    }
  }
  if (y > g + k.ceiling) {
    const lowered = py - k.dive * dt
    if (lowered <= g + k.ceiling) {
      y = g + k.ceiling
      vy = b.want[1] < 0 ? Math.min(vy, rise) : rise
    } else if (lowered < y) {
      y = lowered
      vy = -k.dive
    }
  } else if (py >= g0 + k.ceiling && !(b.want[1] < 0)) {
    // At or over the ceiling as the step began, and not asking lower, it rests on it: what its own
    // `vel` would carry it down past it is taken off.
    if (y < py) {
      y = Math.min(g + k.ceiling, py)
      vy = (y - py) / dt
    }
  }
  if (y < g) {
    y = g
    vy = (y - py) / dt
  }
  // 6. Low enough, asking nothing up or across, it settles.
  if (!(b.want[1] > 0) && !goes && y - g <= k.perch) {
    b.pos = [x, g, z]
    b.vel = [0, 0, 0]
    b.speed = 0
    b.grounded = true
    lay(b, k, dt, 0, 0)
    return
  }
  // 7. Its speed, and the lean of its turn and climb.
  b.pos = [x, y, z]
  b.vel = [vx, vy, vz]
  b.speed = math.hypot(vx, vz)
  lay(b, k, dt, within(k.bank * rate, -k.bankMax, k.bankMax), within(k.pitch * vy, -k.pitchMax, k.pitchMax))
}

// ---------------------------------------------------------------- seek

// `want` straight at `to` from `from`, at min(speed, d·accel/4).
function toward(k: Numbers, from: number[], to: number[], speed: number): number[] {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  const m = math.hypot(d[0], d[1], d[2])
  if (!(m > 0)) return [0, 0, 0]
  const s = Math.min(speed, (m * k.accel) / 4) / m
  return [d[0] * s, d[1] * s, d[2] * s]
}

export function seek(me: Row, w: W, goal: number[], arrive: number, air: Air, speed?: number): boolean {
  const k = numbers(me, w)
  const pace = speed ?? k.seekSpeed
  const b = me.data as Flyer
  b.face = null
  const [gx, , gz] = goal
  const under = air.height(gx, gz)
  if (goal[1] >= under + k.clearance) {
    const to = [gx, Math.min(goal[1], under + k.ceiling), gz]
    if (math.hypot(to[0] - b.pos[0], to[1] - b.pos[1], to[2] - b.pos[2]) <= arrive) {
      b.want = [0, 0, 0]
      return true
    }
    b.want = toward(k, b.pos, to, pace)
    return false
  }
  // A perch: on the ground under the goal.
  const off = math.hypot(gx - b.pos[0], gz - b.pos[2])
  if (off <= arrive) {
    if (b.grounded) {
      b.want = [0, 0, 0]
      return true
    }
    const h = b.pos[1] - air.height(b.pos[0], b.pos[2])
    b.want = [0, -Math.min(k.dive, (Math.max(h, 0) * k.accel) / 4), 0]
    return false
  }
  b.want = toward(k, b.pos, [gx, under + k.clearance, gz], pace)
  return false
}
