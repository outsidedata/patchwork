// imprint3d: the prints things leave in soft ground, a foot's sole, a tyre's tread, a body lying in the snow. This
// file is all of it that needs no page: the scene's numbers and their check, and the list of prints, which is the
// one place a print is kept. The browser half (`imprint3d.plugin.ts`) draws the list. It has no row: no rule reads a
// print, and every page keeps its own.
//
// Where the ground is soft, how deep, and where things stand in it are the land's (terrain3d's soft layers,
// `terrain3d.sim.ts`, Soft ground). imprint3d is told only by the `land` mod.
//
// `world.imprint3d`:
//   maps      `[{ reach, cell, fade }]`, finest first: a square of ground round the camera the prints are drawn in,
//             `reach` metres from the camera to its edge, `cell` metres a texel, its prints handed over to the next
//             map, or after the last to nothing, over its last `fade` metres. Prints outside every map are kept in
//             the list, and drawn when the camera comes to them.
//   moves     metres from the camera out to which the land's own surface is moved down into its prints; past it a print is
//             only shaded, since the land's vertices stand too far apart to take its shape
//   most      how many prints are kept: past it the oldest go first
//   still     metres a second: a foot moving slower than this over the ground is planted, and prints
//   mods      land      required: `land(plugins)` -> `{ height(x, z), soft(x, z), softens, cell }` or undefined while
//                       it has none: `height` the top of the soft ground, `soft` `{ depth, recover, edge }`, metres
//                       of it there, seconds a print takes to fill most of the way in, and metres its walls are
//                       spread over; `cell` the metres between the drawn land's
//                       finest vertices; `softens` whether any of it is soft: a land with none throws.
//             contacts  required, any number: `contacts(plugins)` -> Contact[], everything of that plugin's that may be
//                       in the ground this frame, wherever the camera is (box3dvehicle, anim, motion3d, puppet3d,
//                       walker)
//
// A Contact is one thing's underside this frame:
//   key       its own name, the same every frame
//   shape     what its underside looks like (a Shape), the same object every frame
//   from, to  [x, y, z]: the two ends of the underside, y the height of the underside there; one point for a wheel
//   along     for a wheel, the way it faces across the ground, [x, z] of length 1
//   rolls     true for what rolls: its prints join into one strip as it goes, its shape repeated along it
//   plants    true for a foot: it prints where it stands still, once a step, and nothing while it swings
// What neither rolls nor plants, a body lying or a crate, prints wherever it is in the ground, and again as it moves.
//
// A Shape is `{ length, width, under(u, v) }`: metres along and across, and how far the underside is above its own
// lowest at u (0 to 1 along it) and v (-0.5 to 0.5 across it), undefined where it has none.
//
// A print is pressed `depth` metres below the top of the ground at each end, never deeper than the ground is. It
// fills back in as exp(-age/recover). What still stands in it is pressed again, so it does not fill in under a foot.
import type { Plugins } from '#engine/browser.ts'

export type Shape = { length: number; width: number; under(u: number, v: number): number | undefined }
export type Contact = { key: string; shape: Shape; from: number[]; to: number[]; along?: number[]; rolls?: boolean; plants?: boolean }
export type Soft = { depth: number; recover: number; edge: number }
export type Land = { height(x: number, z: number): number; soft(x: number, z: number): Soft; softens: boolean; cell: number }
export type LandMod = (plugins: Plugins) => Land | undefined
export type Contacts = (plugins: Plugins) => Contact[]
export type Map3 = { reach: number; cell: number; fade: number }
export type Numbers = { maps: Map3[]; moves: number; most: number; still: number; mods?: { land?: string; contacts?: string | string[] } }

// A print: `a` to `b` across the ground, `width` across it, the metres pressed at each end, how far along its shape
// it starts and ends in metres, when it was last pressed, and the ground's own numbers there.
export type Print = {
  shape: Shape; a: number[]; b: number[]; width: number; depth: number[]; run: number[]
  time: number; recover: number; edge: number; rolls: boolean
}

const above0 = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0

// Throws a sentence naming the first thing of `world.imprint3d` that is wrong or missing.
export function check(n: Numbers) {
  const no = (what: string, v: unknown, is: string) => { throw new Error(`world.imprint3d.${what} ${JSON.stringify(v)} is not ${is}`) }
  if (!Array.isArray(n.maps) || !n.maps.length) no('maps', n.maps, 'a list of at least one map')
  n.maps.forEach((m, k) => {
    if (!above0(m.reach)) no(`maps[${k}].reach`, m.reach, 'a number of metres above 0')
    if (!above0(m.cell)) no(`maps[${k}].cell`, m.cell, 'a number of metres above 0')
    if (!above0(m.fade) || m.fade > m.reach) no(`maps[${k}].fade`, m.fade, `a number of metres above 0, at most its reach ${m.reach}`)
    if (k && (m.reach <= n.maps[k - 1].reach || m.cell <= n.maps[k - 1].cell)) no(`maps[${k}]`, m, 'wider and coarser than the map before it')
  })
  if (!above0(n.moves)) no('moves', n.moves, 'a number of metres above 0')
  if (!Number.isInteger(n.most) || n.most < 1) no('most', n.most, 'a whole number of prints above 0')
  if (!above0(n.still)) no('still', n.still, 'a number of metres a second above 0')
  if (!n.mods?.land) throw new Error('imprint3d presses a land, and the scene names no world.imprint3d.mods.land')
  if (!n.mods.contacts || !n.mods.contacts.length) throw new Error('imprint3d has nothing to press the ground: the scene names no plugin in world.imprint3d.mods.contacts')
}

// Shallower than this, in metres, is no print.
export const LEAST = 0.002
// A strip is one print while it is straight and no longer than this; farther than JUMP in one frame is a teleport.
const STRIP = 1, JUMP = 3, STRAIGHT = 0.9995
// Half the length of the print a wheel leaves standing still, before it has rolled anywhere.
const FOOT = 0.05
// A wheel that has moved less than this from the end of its strip has only crept.
const CREEP = 0.04
// A thing standing in its print presses it again once it has filled in this much, or it has sunk this much more.
const FILLED = 0.03, SUNK = 0.004

const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[a.length - 1] - b[b.length - 1])
const flat = (p: number[]) => [p[0], p[2]]

// `mark` is how far along a rolling thing's strip has got, and `run` the metres it has rolled.
type Held = { from: number[]; to: number[]; time: number; last: Print | undefined; mark: number[]; run: number; seen: number }

// The list. `press` takes a frame's contacts and hands back every print it laid or changed; `all()` is every print
// kept, oldest first.
export function prints(most: number, still: number) {
  let list: Print[] = []
  const held = new Map<string, Held>()
  let frame = 0

  const lay = (p: Print) => {
    list.push(p)
    if (list.length > most + 256) list = list.slice(list.length - most)
    return p
  }

  function press(contacts: Contact[], land: Pick<Land, 'height' | 'soft'>, time: number): Print[] {
    frame++
    const fresh = new Set<Print>()
    for (const c of contacts) {
      const was = held.get(c.key)
      const h: Held = was ?? { from: c.from, to: c.to, time, last: undefined, mark: [], run: 0, seen: frame }
      const moved = was ? Math.max(gap(h.from, c.from), gap(h.to, c.to)) : 0, passed = time - h.time
      h.from = c.from; h.to = c.to; h.time = time; h.seen = frame
      if (!was) held.set(c.key, h)
      if (moved > JUMP) h.last = undefined
      const soft = land.soft((c.from[0] + c.to[0]) / 2, (c.from[2] + c.to[2]) / 2)
      const into = (p: number[]) => Math.max(0, Math.min(soft.depth, land.height(p[0], p[2]) - p[1]))
      const depth = soft.depth > LEAST ? [into(c.from), into(c.to)] : [0, 0]
      if (Math.max(depth[0], depth[1]) <= LEAST) { h.last = undefined; continue }
      const ground = { time, recover: soft.recover, edge: soft.edge }

      // what is already pressed under it, pressed again where it has filled in or the thing has sunk
      const again = (p: Print) => {
        const left = Math.exp(-(time - p.time) / p.recover)
        const d = p.depth.map((v, i) => Math.max(v * left, depth[i]))
        if (1 - left < FILLED && d[0] - p.depth[0] < SUNK && d[1] - p.depth[1] < SUNK) return
        p.depth = d; p.time = time
        fresh.add(p)
      }

      if (c.plants) {
        const speed = was && passed > 0 ? moved / passed : Infinity
        if (speed > still) { if (speed > 2 * still) h.last = undefined; continue }
        if (h.last && gap(h.last.a, flat(c.from)) < c.shape.length / 2) again(h.last)
        else fresh.add(h.last = lay({ shape: c.shape, a: flat(c.from), b: flat(c.to), width: c.shape.width, depth, run: [0, c.shape.length], rolls: false, ...ground }))
        continue
      }

      if (c.rolls) {
        const at = flat(c.from), along = c.along!, went = h.last ? gap(h.mark, at) : 0
        if (!h.last || went < CREEP) {
          // standing, or creeping: one short print under it, pressed again as long as it stands, or the strip it has laid
          // drawn out to where it is
          if (h.last && gap(h.last.a, h.last.b) < 2 * FOOT + 0.001) { again(h.last); continue }
          if (h.last && went > 0 && gap(h.last.b, at) > 0.002) { h.last.b = at; fresh.add(h.last) }
          if (h.last && Math.exp(-(time - h.last.time) / h.last.recover) > 1 - FILLED) continue
          const a = [at[0] - along[0] * FOOT, at[1] - along[1] * FOOT], b = [at[0] + along[0] * FOOT, at[1] + along[1] * FOOT]
          h.mark = at
          fresh.add(h.last = lay({ shape: c.shape, a, b, width: c.shape.width, depth, run: [h.run - FOOT, h.run + FOOT], rolls: true, ...ground }))
          continue
        }
        const q = h.last
        if (gap(q.a, q.b) >= 2 * FOOT + 0.001) q.b = h.mark
        const long = gap(q.a, q.b), way = [(at[0] - h.mark[0]) / went, (at[1] - h.mark[1]) / went]
        const on = ((q.b[0] - q.a[0]) * way[0] + (q.b[1] - q.a[1]) * way[1]) / long
        const start = h.mark
        // forward the way it faces, or back, so its tread is laid the way round it is on the wheel
        const turned = way[0] * along[0] + way[1] * along[1] < 0 ? -went : went
        h.run += turned
        h.mark = at
        if (on > STRAIGHT && long + went < STRIP && long >= CREEP && gap(q.b, start) < 1e-9 && Math.exp(-(time - q.time) / q.recover) > 1 - FILLED) {
          q.b = at; q.depth = [q.depth[0], depth[1]]; q.run = [q.run[0], h.run]
          fresh.add(q)
          continue
        }
        // going the way it faces it is as wide as itself; sliding sideways, about as long as it stands in the ground
        const faced = Math.abs(way[0] * along[0] + way[1] * along[1])
        const width = c.shape.width * (faced + 2 * Math.sqrt(Math.max(0, 1 - faced * faced)))
        fresh.add(h.last = lay({ shape: c.shape, a: start, b: at, width, depth: [q.depth[1], depth[1]], run: [h.run - turned, h.run], rolls: true, ...ground }))
        continue
      }

      const p = h.last
      if (p && Math.max(gap(p.a, flat(c.from)), gap(p.b, flat(c.to))) < Math.min(c.shape.width, c.shape.length) / 6) again(p)
      else fresh.add(h.last = lay({ shape: c.shape, a: flat(c.from), b: flat(c.to), width: c.shape.width, depth, run: [0, c.shape.length], rolls: false, ...ground }))
    }
    for (const [k, h] of held) if (h.seen !== frame) held.delete(k)
    return [...fresh]
  }

  return { press, all: () => (list.length > most ? list.slice(list.length - most) : list), clear() { list = []; held.clear() } }
}

// How far the ground at (x, z) is pressed down at `time` by `list`, in metres: the deepest of its prints there, each
// as sharp as its shape is. The page draws the same, each print's walls spread over its `edge`.
export function pressedAt(list: Print[], x: number, z: number, time: number): number {
  let deep = 0
  for (const p of list) {
    const dx = p.b[0] - p.a[0], dz = p.b[1] - p.a[1], long = Math.hypot(dx, dz)
    if (long < 1e-6) continue
    const s = ((x - p.a[0]) * dx + (z - p.a[1]) * dz) / long, v = ((x - p.a[0]) * -dz + (z - p.a[1]) * dx) / long / p.width
    // a strip runs on past its ends by half its edge, as it is drawn, so one meets the next
    const on = p.rolls ? p.edge / 2 : 0
    if (s < -on || s > long + on || Math.abs(v) > 0.5) continue
    const t = Math.min(1, Math.max(0, s / long)), run = (p.run[0] + (p.run[1] - p.run[0]) * t) / p.shape.length
    const under = p.shape.under(p.rolls ? run - Math.floor(run) : run, v)
    if (under === undefined) continue
    deep = Math.max(deep, (p.depth[0] + (p.depth[1] - p.depth[0]) * t - under) * Math.exp(-Math.max(0, time - p.time) / p.recover))
  }
  return deep
}
