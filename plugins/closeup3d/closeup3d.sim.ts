// closeup3d: walking up to someone or something in a 3D scene and using it, the camera easing into its own view. It
// is a toolkit of three tools: the camera ease, the box on the screen (`closeup3d.plugin.ts`) and the prompt over the
// thing. What a use does, a menu, a talk, anything drawn in the box, is the game's: it is delivered by words, and the
// game ends a use when it decides, with `leave`. closeup3d has no opinion about any of it.
// This file is the server half, with no row of its own: the functions a seat's rule calls on its own row.
//
// The numbers, `world.closeup3d`:
//   offers   `[Offer]`: the things a seat may use. Each is `{ reach, ground?, prompt, lift, view, ease, curve, ...words }`:
//     reach   metres from the seat's feet (`pos`) to the thing's place, within which it may use it. A use ends once
//             the thing is further than that from the seat.
//     ground  true: the reach is measured across the ground, so height does not count. Left out, it counts.
//     prompt  the word shown over the thing while it is the nearest in reach ("Talk").
//     lift    metres over the thing's place the prompt is pinned.
//     view    `{ pos, look, fov }`: where the camera stands and the point it looks at, [right, up, ahead] metres in the
//             thing's own frame (its place, turned by its yaw, ahead its facing), and the field of view in degrees.
//     ease    seconds the camera takes into the view, and out of it again.
//     curve   how it eases: `linear`, `smooth` (slow at both ends) or `out` (slowing as it arrives).
//     words   every other key is a word, its value that word's numbers: the word that picks the rows the offer is
//             (one, with `rows`), and any that place them, turn a seat down or act as they are used (`place`,
//             `offered`, `held`, `open`, `close`, `freed`).
//   look     what the browser half draws with (`closeup3d.plugin.ts`).
//   mods     `{ behaviors }`: the plugins delivering words (Words).
//
// Words. Each plugin `world.closeup3d.mods.behaviors` names exports `behaviors()`, `{ <word>: Behavior }`, laid over
// one another in the list's order. A Behavior is any of:
//   rows(n, w)            the rows of the scene an offer giving the word is (world3d's `landmark`: the people of the
//                         landmarks it names).
//   place(row, w, n)      where the row stands, `{ at: [x, y, z], yaw }`, yaw θ facing (sin θ, cos θ) (npc3d's `npc`).
//                         An offer whose words give none is at the row's `pos`, facing its `yaw`.
//   offered(row, w, n, by) whether the row is on offer to the seat's row `by`. A row any word of its offer turns down is
//                         not near that seat and is not used by it (rpg3d's `speaker`: one with something to say to
//                         that hero). A word that gives none offers its rows to every seat.
//   held(row, w, n)       a seat uses the row while no other does (npc3d's `npc` has it stop and attend).
//   open(row, w, n, by)   the row is used by the seat's row `by`, after `held` (npc3d's `npc` turns it to that seat; a
//                         game's own word starts what the use does, as demo_closeup3d's `dialogue` opens its menu).
//   close(row, w, n, by)  that seat's use is over.
//   freed(row, w, n)      the last seat using the row has left it, after its `close` (npc3d's `npc` starts its leave
//                         key). The seats using a row are the rows of the leaving seat's kind whose use is of it and
//                         is not easing out.
// A word nothing delivers is left out: an offer whose words pick no rows is never near. The rows of every word of an
// offer that picks rows are its rows.
//
// The seat's row carries `closeup3d`, its prefab `{ near: null, open: null }`:
//   near   `{ offer, thing, at, yaw }`, the nearest thing in reach while none is used, else null: the offer's index,
//          the thing's row id and where it stands. The page pins the prompt on it.
//   open   the use, or null: `{ offer, thing, at, yaw, phase, t }`. `at` and `yaw` are where the thing stood when it
//          was used, which the view is held in. `phase` is `in` while the camera eases in, `open` once it is there,
//          `out` while it eases back; `t` goes from 0 to 1 over `ease` seconds in, and back to 0 out.
//
// A rule calls:
//   step(me, w, dt)   each step: moves `t`, ends the use once it has eased out, ends it when the thing's row has
//                     gone or is out of the offer's reach, and finds `near`.
//   use(me, w)        uses `near`; true when it did, or when the seat is busy, so the rule's own use waits.
//   busy(me)          true from the use until the camera has eased back: the rule ignores its stick and its camera.
//   leave(me, w)      the use eases out and the thing is let go: the game calls it when its use is done. With no
//                     use open, or one easing out already, it does nothing.
//   using(me)         the id of the thing in use, from the use until it starts easing out; else null.
import type { Row, W } from '#engine/engine.ts'
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import * as math from '#plugins/math/math.sim.ts'

export type Place = { at: number[]; yaw: number }
export type Numbers = any
export type Behavior = {
  rows?(n: Numbers, w: W): Row[]
  place?(row: Row, w: W, n: Numbers): Place
  offered?(row: Row, w: W, n: Numbers, by: Row): boolean
  held?(row: Row, w: W, n: Numbers): void
  open?(row: Row, w: W, n: Numbers, by: Row): void
  close?(row: Row, w: W, n: Numbers, by: Row): void
  freed?(row: Row, w: W, n: Numbers): void
}
export type View = { pos: number[]; look: number[]; fov: number }
export type Offer = { reach: number; ground?: boolean; prompt: string; lift: number; view: View; ease: number; curve: string; [word: string]: any }
export type Settings = { offers: Offer[]; look: any; mods?: any }
export type Near = { offer: number; thing: number; at: number[]; yaw: number }
export type Open = Near & { phase: 'in' | 'open' | 'out'; t: number }
export type State = { near: Near | null; open: Open | null }

const OFFER = ['reach', 'ground', 'prompt', 'lift', 'view', 'ease', 'curve']
export const CURVES: Record<string, (t: number) => number> = {
  linear: t => t,
  smooth: t => t * t * (3 - 2 * t),
  out: t => 1 - (1 - t) * (1 - t),
}

// The words of an offer: every key but its own fields.
export const wordsOf = (thing: Record<string, any>, own: string[]) => Object.keys(thing).filter(k => !own.includes(k))

// Every word the scene's mods deliver, laid over one another in the list's order; made once a world.
const made = new WeakMap<object, Record<string, Behavior>>()
export function behaviorsOf(world: Record<string, any>): Record<string, Behavior> {
  let all = made.get(world)
  if (all) return all
  all = {}
  for (const m of modsOf<() => Record<string, Behavior>>(world, 'closeup3d', 'behaviors')) Object.assign(all, m())
  made.set(world, all)
  return all
}

export const settingsOf = (world: Record<string, any>): Settings => world.closeup3d

// Each word of an offer with its behavior and numbers.
const wordsOfOffer = (w: W, o: Offer) => {
  const all = behaviorsOf(w.world)
  return wordsOf(o, OFFER).filter(k => all[k]).map(k => ({ b: all[k], n: o[k] }))
}

// Where a row of an offer stands: the first of its words that places it, else its `pos` and `yaw`.
export function placeOf(w: W, o: Offer, row: Row): Place {
  for (const { b, n } of wordsOfOffer(w, o)) if (b.place) return b.place(row, w, n)
  return { at: [...row.data.pos], yaw: row.data.yaw ?? 0 }
}

// Metres from a seat's feet to a thing's place, as the offer measures its reach.
const apart = (o: Offer, at: number[], feet: number[]) =>
  o.ground ? math.hypot(at[0] - feet[0], at[2] - feet[2]) : math.hypot(at[0] - feet[0], at[1] - feet[1], at[2] - feet[2])

// The nearest thing in reach of `me`'s feet, of every offer, that is on offer to it.
export function nearest(me: Row, w: W): Near | null {
  const s = settingsOf(w.world)
  const feet = me.data.pos as number[]
  let best: Near | null = null, far = Infinity
  s.offers.forEach((o, offer) => {
    const words = wordsOfOffer(w, o)
    for (const row of words.flatMap(x => x.b.rows?.(x.n, w) ?? [])) {
      const p = placeOf(w, o, row)
      const d = apart(o, p.at, feet)
      if (d > o.reach || d >= far) continue
      if (!words.every(x => x.b.offered?.(row, w, x.n, me) ?? true)) continue
      far = d
      best = { offer, thing: row.id, at: p.at, yaw: p.yaw }
    }
  })
  return best
}

const stateOf = (me: Row): State => me.data.closeup3d ?? { near: null, open: null }

export const busy = (me: Row) => stateOf(me).open !== null

export const using = (me: Row): number | null => {
  const open = stateOf(me).open
  return open && open.phase !== 'out' ? open.thing : null
}

// Whether another row of `me`'s kind uses the thing.
const shared = (me: Row, w: W, thing: number) => w.all(me.kind).some(r => r.id !== me.id && using(r) === thing)

// Uses the nearest thing: true when it did, or when one is already in use.
export function use(me: Row, w: W): boolean {
  const s = stateOf(me)
  if (s.open) return true
  const near = nearest(me, w)
  if (!near) return false
  const o = settingsOf(w.world).offers[near.offer]
  me.data.closeup3d = { near: null, open: { ...near, phase: 'in', t: 0 } }
  const thing = w.get(near.thing)!
  const first = !shared(me, w, near.thing)
  for (const { b, n } of wordsOfOffer(w, o)) {
    if (first) b.held?.(thing, w, n)
    b.open?.(thing, w, n, me)
  }
  return true
}

// The use eases out, and the thing is let go once no other seat uses it.
export function leave(me: Row, w: W) {
  const open = stateOf(me).open
  if (!open || open.phase === 'out') return
  me.data.closeup3d = { ...stateOf(me), open: { ...open, phase: 'out' } }
  const thing = w.get(open.thing)
  if (!thing) return
  const last = !shared(me, w, open.thing)
  for (const { b, n } of wordsOfOffer(w, settingsOf(w.world).offers[open.offer])) {
    b.close?.(thing, w, n, me)
    if (last) b.freed?.(thing, w, n)
  }
}

export function step(me: Row, w: W, dt: number) {
  const s = stateOf(me)
  const open = s.open
  if (!open) {
    const near = nearest(me, w)
    const same = near && s.near && near.thing === s.near.thing && near.offer === s.near.offer
    if (!same && (near || s.near)) me.data.closeup3d = { near, open: null }
    return
  }
  const o = settingsOf(w.world).offers[open.offer]
  if (open.phase !== 'out') {
    const thing = w.get(open.thing)
    if (!thing || apart(o, placeOf(w, o, thing).at, me.data.pos) > o.reach) return leave(me, w)
  }
  const by = dt / o.ease
  if (open.phase === 'in') {
    const t = Math.min(1, open.t + by)
    me.data.closeup3d = { ...s, open: { ...open, t, phase: t >= 1 ? 'open' : 'in' } }
  } else if (open.phase === 'out') {
    const t = Math.max(0, open.t - by)
    me.data.closeup3d = { ...s, open: t <= 0 ? null : { ...open, t } }
  }
}

// The camera's pose in a thing's view: the eye and the point it looks at in the world, from where the thing stood.
export function viewOf(at: number[], yaw: number, v: View): { eye: number[]; look: number[] } {
  const s = math.sin(yaw), c = math.cos(yaw)
  // right is (cos θ, 0, −sin θ) for a thing facing (sin θ, 0, cos θ)
  const to = (p: number[]) => [at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c]
  return { eye: to(v.pos), look: to(v.look) }
}
