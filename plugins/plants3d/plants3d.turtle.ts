// How a grown plant is drawn: its string of modules (`plants3d.rules.ts`) read in order by a turtle, which stands at
// the plant's root heading straight up, turned by the plant's `rot`, and moves and turns as each module's entry in the sheet's `draw` says. A
// symbol with no entry draws nothing and moves nothing. `[` keeps where the turtle is and `]` takes it back there.
//
// An entry is one of these, each value an expression of the module's numbers and the plant's time (`plants3d.rules.ts`):
//   { "stem": { "length", "radius", "colour", "down"?, "up"?, "bend"?, "rise"?, "pitch"?, "turn"?, "roll"? } }
//                     turns the turtle `down` degrees toward straight down, or `up` toward straight up, then draws a
//                     piece of stem `length` metres along where it heads, `radius` thick, in `colour`, and stands at
//                     its end. Pieces one after another on an axis are one stem. A piece that would end in the ground
//                     ends on it, `radius` over it, and the turtle heads on level: a stem lies along the ground.
//                     A piece given any of `bend`, `rise`, `pitch`, `turn` or `roll` is a curve: at each point along
//                     it the stem turns toward straight down (`bend`), toward straight up (`rise`), or about the
//                     turtle's left, up or heading as `pitch`, `turn` and `roll` do, each the degrees it would turn
//                     over the whole stem were it that much everywhere. Each is an expression of `along` as well, 0 at
//                     the foot of the whole stem (every piece of it on its axis) and 1 at its tip, so a stem can be
//                     straight at its foot and droop at its tip (`"bend": "along * along * 60"`). The turtle follows the
//                     curve and stands at its end heading the way the stem heads there, so what follows it starts on
//                     the curve with no corner. Every piece is drawn as `world.plants3d.stems.steps` points; its end
//                     keeps to the ground as above, and each point before it is drawn held out of the ground. A piece
//                     with none of them is a curve that does not turn.
//                     A piece's `cling`, metres, holds it to a shape (`world.plants3d.mods`, below): each point of it
//                     that comes within `cling` of a shape's surface is put on the surface, `radius` out of it, and
//                     heads along it, so the stem grows on along the shape and stays on it. `seek`, a curve turn as
//                     `bend` is, turns it toward the nearest point of the nearest shape. `cling` and every curve field
//                     are worked out at each point, and read `gap`, how far the point is from the nearest shape's
//                     surface, metres, Infinity with none, and `climb`, how steeply the stem heads up there, 1 straight
//                     up, 0 level, −1 straight down.
//   { "sense": {} }   writes `gap` on its module: how far where the turtle stands is from the nearest shape's surface,
//                     metres, Infinity with none. A plant with a sense entry is drawn before each step of its growing
//                     (`plants3d.sim.ts`), so its rules read `gap` off the module as the plant stood the step before.
//   No stem, stalk or card goes into a shape. A point of a stem that would is put on the shape's surface, `radius` out
//   of it, heading along the surface where it headed into it, as a stem meets the ground; a stalk's point that would
//   is put on the surface; a card that would is turned to lie along it.
//   In any expression of an entry, the modules a part carries, everything past it on its axis and on the
//   branches off that:
//     carries(s)      how many modules of symbol `s` it carries
//     oldest(s)       the age of the oldest of them, 0 when it carries none
//   so a stem can bend under its leaves, flowers and fruit as they grow (`"bend": "carries('F') * 8"`). And, as in a
//   rule, `state(n)` and `whole(s)` (`plants3d.rules.ts`), of the plant as it is drawn.
//   { "turn": a }     turns it `a` degrees left about its own up; { "pitch": a } tips its head down `a` degrees about
//                     its left; { "roll": a } rolls it `a` degrees about where it heads
//   { "up": a }, { "down": a }   turns where it heads `a` degrees toward straight up, or down
//   { "card": { "set", "length", "stalk": { "length", "radius", "colour", "arch" }, "knee", "face"? } }
//                     a leaf, flower or fruit: a stalk `stalk.length` long from where the turtle stands, along where it
//                     heads, arching down `stalk.arch` degrees over its length; at its end a card of a picture of
//                     `set` (an expression, so a leaf may be a young one in spring and an autumn one in autumn, or a
//                     set of "" for none), the thing in it `length` metres long, turned down `knee` degrees from the
//                     stalk's end; a stalk or a card that would go into the ground lies on it. Which picture of the set
//                     is the module's `id` round the set's pictures. Its face is turned as `face` says: 'sky' (left out,
//                     the same) as near to straight up as the card allows, a leaf held out to the light; 'turtle' toward
//                     where the turtle's up points, so a leaflet lies in the plane of the leaf it is on, as a fern's
//                     leaflets lie in the plane of their frond however the frond stands.
import type { Module, Str, Time } from './plants3d.rules.ts'
import type { Plant } from './plants3d.words.ts'
import { evaluate, parse, truth, whole as wholeOf } from './plants3d.rules.ts'
import * as math from '#plugins/math/math.sim.ts'

export type Vec = [number, number, number]
export type Expr = string | number
export type Draw = Record<string,
  | { stem: { length: Expr; radius: Expr; colour: Expr; down?: Expr; up?: Expr; bend?: Expr; rise?: Expr; pitch?: Expr; turn?: Expr; roll?: Expr; seek?: Expr; cling?: Expr } }
  | { sense: Record<string, never> }
  | { turn: Expr } | { pitch: Expr } | { roll: Expr } | { up: Expr } | { down: Expr }
  | { card: { set: Expr; length: Expr; stalk: { length: Expr; radius: Expr; colour: Expr; arch: Expr }; knee: Expr; face?: Expr } }>

// A stem as drawn: its line, its radius and colour at each point. A module's stem pieces are named by their module's
// `id` at their top point (`ids`, −1 for the root point), and a card's stalk by its card's, so a game can find what
// it points at. A card is named by its module's `id` too.
export type Stem = { points: Vec[]; radius: number[]; colour: string[]; ids: number[] }
export type Card = { id: number; set: string; which: number; at: Vec; up: Vec; side: Vec; width: number; height: number }
// The nearest point of the nearest shape to a point: that point, the surface's way out there, and how far, below 0
// inside the shape.
export type Near = { at: Vec; normal: Vec; gap: number }
export type Ask = { ground: (x: number, z: number) => number; near: (p: Vec) => Near | undefined; count: (set: string) => number; shape: (set: string, which: number) => { aspect: number; extent: number } }

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: Vec) => math.hypot(a[0], a[1], a[2])
export const unit = (a: Vec): Vec => scale(a, 1 / (len(a) || 1))
const RAD = Math.PI / 180
const UP: Vec = [0, 1, 0], DOWN: Vec = [0, -1, 0]

export function rotate(v: Vec, axis: Vec, by: number): Vec {
  const c = math.cos(by), s = math.sin(by)
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)))
}

// `v` turned by the unit quaternion `q` [x, y, z, w].
export function turned(q: [number, number, number, number], v: Vec): Vec {
  const u: Vec = [q[0], q[1], q[2]], t = scale(cross(u, v), 2)
  return add(add(v, scale(t, q[3])), cross(u, t))
}

export function square(v: Vec): Vec {
  const s = cross(v, UP)
  return len(s) > 1e-6 ? unit(s) : unit(cross(v, [1, 0, 0]))
}

// The turtle: where it stands, where it heads (`h`), its left (`l`) and its up (`u`).
type Turtle = { at: Vec; h: Vec; l: Vec; u: Vec }

// Turned about `axis`, and made square and of unit length again, so a turtle turned a thousand times is still one.
const turnAll = (t: Turtle, axis: Vec, by: number): Turtle => {
  const a = unit(axis)
  const h = unit(rotate(t.h, a, by))
  const l0 = rotate(t.l, a, by)
  const l = unit(sub(l0, scale(h, dot(l0, h))))
  return { at: t.at, h, l, u: cross(h, l) }
}

// The turtle turned `by` radians toward the way `w`, no further than to it.
// Heading straight away from `w`, any way is toward it: it turns about its own left, the way its up points.
function toward(t: Turtle, w: Vec, by: number): Turtle {
  if (by <= 0) return t
  const angle = math.acos(Math.max(-1, Math.min(1, dot(t.h, w))))
  if (angle < 1e-9) return t
  let axis = cross(t.h, w)
  const s = len(axis)
  axis = s > 1e-9 ? scale(axis, 1 / s) : t.l
  return turnAll(t, axis, Math.min(by, angle))
}

const bendDown = (v: Vec, by: number): Vec => {
  const axis = cross(v, DOWN)
  const s = len(axis)
  if (s < 1e-9) return v
  const angle = math.acos(Math.max(-1, Math.min(1, dot(v, DOWN))))
  return rotate(v, scale(axis, 1 / s), Math.min(by, angle))
}

// A stem's turns along its curve, in the order they are made at each point.
const CURVE = ['bend', 'rise', 'pitch', 'turn', 'roll', 'seek'] as const
type Point = (along: number, gap: number, climb: number) => number
type Curve = Record<(typeof CURVE)[number], Point | undefined>

// What a module carries: everything past it on its axis and on the branches off that; and the whole plant's count of a
// symbol.
type Carried = { carries: (s: string) => number; oldest: (s: string) => number; whole: (s: string) => number }

// An entry evaluated for a module: a stem's curve fields are left as functions of `along`.
type Compiled = Map<string, (m: Module, carried: Carried) => Record<string, any>>

// Every entry's expressions read once. Each of the plant's jobs that changes how a stem piece is drawn (`stem`,
// `plants3d.words.ts`) has its say on every stem entry, after its expressions.
export function compileDraw(draw: Draw, jobs: Plant['jobs']): (time: Time) => Compiled {
  const hooks = Object.values(jobs).filter(j => j.job.stem)
  const parsed = new Map<string, [string, any]>()
  const walk = (o: any): any => (typeof o === 'string' ? parse(o) : typeof o === 'number' ? { k: 'num', v: o } : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v)])))
  for (const [sym, entry] of Object.entries(draw)) {
    const [kind, value] = Object.entries(entry)[0]
    parsed.set(sym, [kind, walk(value)])
  }
  return time => {
    const out: Compiled = new Map()
    for (const [sym, [kind, value]] of parsed) {
      out.set(sym, (m, carried) => {
        const scope = (along?: number, gap?: number, climb?: number) => ({
          names: (n: string) => {
            if (n in m.p) return m.p[n]
            if (n === 'day') return time.day
            if (n === 'year') return time.year
            if (n === 'step') return time.step
            if (n === 'along' && along !== undefined) return along
            if (n === 'gap' && gap !== undefined) return gap
            if (n === 'climb' && climb !== undefined) return climb
            throw new Error(`plants3d: drawing ${m.s}, which has no ${n}`)
          },
          ahead: () => 0,
          last: () => 1,
          count: () => 0,
          state: (n: string) => (time.states.has(n) ? 1 : 0),
          ...carried,
        })
        const plain = scope()
        // a read expression has its kind in `k`; an entry's own fields never do
        const ev = (o: any): any => (typeof o.k === 'string' ? evaluate(o, plain) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ev(v)])))
        if (kind !== 'stem') return { [kind]: ev(value) }
        const point = (k: string): Point | undefined => value[k] && ((along, gap, climb) => Number(evaluate(value[k], scope(along, gap, climb))))
        const curve = Object.fromEntries(CURVE.map(k => [k, point(k)]))
        const rest = Object.fromEntries(Object.entries(value).filter(([k]) => !(CURVE as readonly string[]).includes(k) && k !== 'cling'))
        return { stem: hooks.reduce((st, { job, n }) => job.stem!(m, st, n), { ...ev(rest), curve, cling: point('cling') } as Record<string, any>) }
      })
    }
    return out
  }
}

// For each module, the index past the last module it carries: the `]` that closes its branch, or the string's end.
function reach(str: Str): number[] {
  const end = new Array(str.length).fill(str.length)
  const open: number[][] = [[]] // the modules of each branch still open
  for (let i = 0; i < str.length; i++) {
    if (str[i].s === '[') open.push([])
    else if (str[i].s === ']') for (const j of open.pop()!) end[j] = i
    else open[open.length - 1].push(i)
  }
  return end
}

// The turtle turned as a stem's curve turns at `along`, `share` of each turn made: the share of the whole stem it goes.
function bent(t: Turtle, curve: Curve, along: number, share: number, ask: Ask): Turtle {
  if (!CURVE.some(k => curve[k])) return t
  const near = ask.near(t.at)
  const gap = near ? near.gap : Infinity
  for (const k of CURVE) {
    const f = curve[k]
    if (!f) continue
    const by = f(along, gap, t.h[1]) * share * RAD
    if (k === 'seek') { if (near && near.gap > 0) t = toward(t, unit(sub(near.at, t.at)), by) }
    else if (k === 'bend') t = toward(t, DOWN, by)
    else if (k === 'rise') t = toward(t, UP, by)
    else if (k === 'pitch') t = turnAll(t, t.l, -by)
    else if (k === 'turn') t = turnAll(t, t.u, by)
    else t = turnAll(t, t.h, by)
  }
  return t
}

// `steps`: the points a piece of stem is drawn as, `world.plants3d.stems.steps`.
// `turn`: the plant's `rot`, a unit quaternion [x, y, z, w], which turns the turtle it starts as.
export function draw(str: Str, entries: Compiled, root: Vec, turn: [number, number, number, number], ask: Ask, steps: number): { stems: Stem[]; cards: Card[] } {
  const stems: Stem[] = []
  const cards: Card[] = []
  const end = reach(str)
  const carriedBy = (i: number): Carried => {
    const look = (s: string, what: 'n' | 'age') => {
      let v = 0
      for (let j = i + 1; j < end[i]; j++) if (str[j].s === s) v = what === 'n' ? v + 1 : Math.max(v, Number(str[j].p.age ?? 0))
      return v
    }
    return { carries: s => look(s, 'n'), oldest: s => look(s, 'age'), whole: s => wholeOf(str, s) }
  }
  const evaluated = str.map((m, i) => (m.s === '[' || m.s === ']' ? undefined : entries.get(m.s)?.(m, carriedBy(i))))
  // each stem, every piece of it on one axis: its length, and how far along it each piece starts
  const stemOf: number[] = new Array(str.length).fill(-1), from: number[] = new Array(str.length).fill(0), whole: number[] = [0]
  const axes: number[] = []
  let axis = 0
  str.forEach((m, i) => {
    if (m.s === '[') { axes.push(axis); axis = whole.length; whole.push(0) }
    else if (m.s === ']') axis = axes.pop()!
    else if (evaluated[i] && 'stem' in evaluated[i]!) { stemOf[i] = axis; from[i] = whole[axis]; whole[axis] += Number(evaluated[i]!.stem.length) }
  })
  let t: Turtle = { at: root, h: turned(turn, UP), l: turned(turn, [-1, 0, 0]), u: turned(turn, [0, 0, 1]) }
  let stem: Stem | undefined
  const kept: { t: Turtle; stem: Stem | undefined }[] = []
  for (let i = 0; i < str.length; i++) {
    const m = str[i]
    if (m.s === '[') { kept.push({ t, stem }); stem = undefined; continue }
    if (m.s === ']') { const k = kept.pop()!; t = k.t; stem = k.stem; continue }
    const e = evaluated[i]
    if (!e) continue
    if ('turn' in e) t = turnAll(t, t.u, Number(e.turn) * RAD)
    else if ('pitch' in e) t = turnAll(t, t.l, -Number(e.pitch) * RAD)
    else if ('roll' in e) t = turnAll(t, t.h, Number(e.roll) * RAD)
    else if ('up' in e) t = toward(t, UP, Number(e.up) * RAD)
    else if ('down' in e) t = toward(t, DOWN, Number(e.down) * RAD)
    else if ('sense' in e) { const n = ask.near(t.at); m.p.gap = n ? n.gap : Infinity }
    else if ('stem' in e) {
      const s = e.stem
      if (s.down) t = toward(t, DOWN, Number(s.down) * RAD)
      if (s.up) t = toward(t, UP, Number(s.up) * RAD)
      const r = Number(s.radius), clings: Point | undefined = s.cling
      if (!stem) {
        stem = { points: [t.at], radius: [r], colour: [String(s.colour)], ids: [-1] }
        stems.push(stem)
      }
      const curve: Curve = s.curve
      if (!(Number.isInteger(steps) && steps >= 1)) throw new Error(`plants3d: drawing ${m.s}, a stem, wants world.plants3d.stems.steps, the points a piece is drawn as`)
      // every piece is `steps` steps of its curve, each turned half its share of the curve before it goes and half
      // after, at the middle of where it goes along the stem
      const d = Number(s.length) / steps, length = whole[stemOf[i]]
      for (let k = 0; k < steps; k++) {
        const along = length > 0 ? (from[i] + (k + 0.5) * d) / length : 0, share = length > 0 ? d / length / 2 : 0
        t = bent(t, curve, along, share, ask)
        let at = add(t.at, scale(t.h, d))
        // a point within `cling` of a shape, or in it, is put on its surface; one held there, or headed into it, heads
        // along it
        const near = ask.near(at)
        const cling = clings && near ? clings(along, near.gap, t.h[1]) : 0
        if (near && near.gap < r + cling) {
          at = add(near.at, scale(near.normal, r))
          const into = dot(t.h, near.normal)
          const flat = sub(t.h, scale(near.normal, into))
          if ((cling > 0 || into < 0) && len(flat) > 1e-9) t = toward(t, unit(flat), Math.PI)
        }
        const floor = ask.ground(at[0], at[2]) + r
        // a stem does not go into the ground: a piece that would end in it ends on it and heads on level, and every
        // point before its end is drawn held out of it
        let drawn = at
        if (at[1] < floor && k === steps - 1) {
          at = [at[0], floor, at[2]]
          const level: Vec = [t.h[0], 0, t.h[2]]
          if (len(level) > 1e-9) t = toward(t, unit(level), Math.PI)
          drawn = at
        } else if (at[1] < floor) drawn = [at[0], floor, at[2]]
        stem.points.push(drawn)
        stem.radius.push(r)
        stem.colour.push(String(s.colour))
        stem.ids.push(m.id)
        t = { ...t, at }
        t = bent(t, curve, along, share, ask)
      }
    } else if ('card' in e) {
      const c = e.card
      const set = String(c.set)
      if (!set || !truth(c.length)) continue
      let dir = t.h
      let p = t.at
      const sl = Number(c.stalk.length), arch = Number(c.stalk.arch) * RAD
      const line: Vec[] = [p]
      const lie = (v: Vec): Vec => {
        const near = ask.near(v)
        const out = near && near.gap < 0 ? near.at : v
        return [out[0], Math.max(out[1], ask.ground(out[0], out[2])), out[2]]
      }
      for (let k = 0; k < 4; k++) {
        p = lie(add(p, scale(dir, sl / 4)))
        line.push(p)
        dir = bendDown(dir, arch / 4)
      }
      if (sl > 0) stems.push({ points: line, radius: line.map(() => Number(c.stalk.radius)), colour: line.map(() => String(c.stalk.colour)), ids: line.map(() => m.id) })
      let up = bendDown(dir, Number(c.knee) * RAD)
      // a card that would go into the ground lies on it
      const height0 = Number(c.length)
      // a card that would go into a shape lies along its surface
      const tip = ask.near(add(p, scale(up, height0)))
      if (tip && tip.gap < 0 && dot(up, tip.normal) < 0) {
        const flat = sub(up, scale(tip.normal, dot(up, tip.normal)))
        if (len(flat) > 1e-6) up = unit(flat)
      }
      if (p[1] + up[1] * height0 < ask.ground(p[0], p[2])) up = len([up[0], 0, up[2]]) > 1e-6 ? unit([up[0], 0, up[2]]) : square(t.h)
      const which = m.id % ask.count(set)
      const shape = ask.shape(set, which)
      const height = Number(c.length) / shape.extent
      const face = c.face === undefined ? 'sky' : String(c.face)
      if (face !== 'sky' && face !== 'turtle') throw new Error(`plants3d: a card's face is 'sky' or 'turtle', not '${face}'`)
      // facing the turtle's up: that up made square to the card, the card's across square to both
      const facing = sub(t.u, scale(up, dot(t.u, up)))
      const across = face === 'turtle' && len(facing) > 1e-6 ? unit(cross(up, facing)) : len(cross(up, UP)) > 1e-6 ? unit(cross(up, UP)) : square(up)
      cards.push({ id: m.id, set, which, at: p, up, side: across, width: height * shape.aspect, height })
    }
  }
  return { stems, cards }
}
