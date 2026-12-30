// guns3d's own words, delivered as any plugin's are (`addons/scenemanager`'s mods): named in
// `world.guns3d.mods.behaviors` as `guns3d`, `behaviors()` delivers the words of a gun's own mechanism, the server's.
// Each reads its numbers off the gun's words in the sheet (`guns3d.sheet.ts`), and every move and clip it names is the
// gun's.
//   select   trigger: `{ modes: [{ name, rounds, move, clip }] }`, the selector's modes in the order it turns through
//            them, the first the gun's as it comes to the hand. `rounds` is how many a press lets go (1 for single
//            shots, 3 for a burst), or null for as long as the trigger is held; `move` the act that turns the
//            selector to the mode (a role of the gun's moves); `clip` the gun's own clip that shows the selector
//            there. `next` is the mode after the gun's, round to the first, and its move; none for a gun of one mode.
//   hold     trigger: `{ rounds }`: a trigger with no selector: a press lets go `rounds` rounds, or as many as it is
//            held for at null. Its one mode is `hold`, and it shows no clip.
//   spin     charge: `{ up, down, fire }`: barrels spun up before a round goes (a chaingun's). The gun carries
//            `spin`, 0 to 1, 0 as it is armed, going up over `up` seconds while the trigger is held and down over
//            `down` once it is let go. It is ready once the spin is at `fire`, and the action's rate is times the
//            spin, so it fires slow as it comes up to speed.
//   charge   charge: `{ time }`: a shot charged before it goes (a rail gun's). The gun carries `charge`, 0 to 1, 0 as
//            it is armed, going up over `time` seconds while the trigger is held, and back to 0 at once when it is
//            let go and after each round. It is ready once it is full, so a held trigger fires a charged round
//            every `time` seconds and the action's.
//   cycle    action: `{ rpm }`, rounds a minute: 60 / rpm seconds from one round to the next.
//   steady   action: `{}`: one round a step, a beam's or a laser's: its interval is the step's seconds (`dt`).
//   salvo    action: `{ rounds, gap, wait }`: `rounds` rounds a salvo, `gap` steps from one round of it to the next,
//            and `wait` steps from its last round to the next salvo's first, so a held trigger's whole cycle is
//            wait + (rounds - 1) × gap steps. The gun carries `salvo`, the rounds of this salvo gone, 0 as it is
//            armed; a trigger let go part way ends the salvo there, and the next goes `wait` steps after its last round.
//   box      feed: `{ size }`: `ammo` rounds, fitted full at `size`, with no reload and no move: a round goes while a
//            whole one is left, so a rule that tops it up a fraction of a round at a time (a depot) never lets half
//            a round go. `count` the whole rounds.
//   none     feed: `{}`: nothing is spent: a round is always ready, and it holds none.
//   magazine feed: `{ size, chamber, fire, last, reload, empty, count }`: a box magazine of `size` rounds and a
//            chamber of `chamber`. The holder's gun carries `rounds`, in the magazine, and `chambered`. Full, it is
//            `size` in the magazine and `chamber` in the chamber. A round is ready while one is chambered; taking it,
//            the next is stripped from the magazine into the chamber, and it fires with the move `fire`, or `last`
//            when the magazine held none and the bolt is left back. Reloading plays `reload` with a round chambered
//            and `empty` without, none when the magazine is full; at the act's `done` the magazine is full, and after
//            `empty`, whose bolt runs home, one is taken from it into the chamber. `shown` is the gun's clip
//            `<count> <rounds>` (`count 30`), the magazine holding what it holds; `count` the rounds in the magazine
//            and the chamber together.
//   tube     feed: `{ fire, reload, count }`: a launcher's tube loaded with one round at a time at its muzzle, an RPG-7's.
//            The holder's gun carries `loaded`, 1 with a round in the tube and 0 without; it comes to the hand loaded. A
//            round is ready while one is loaded; taking it empties the tube, and it fires with the move `fire`.
//            Reloading plays `reload` while the tube is empty, none while a round is in it; at the act's `done` the tube
//            holds one. `shown` is the gun's clip `<count> <loaded>` (`count 0`, `count 1`), the tube empty or
//            loaded; `count` the round in the tube.
//   sight    sights:`{ carry, point, fov, in }`: the gun looked down while it is held in the carry `carry` (a role
//            of its moves, `aim`) and no act plays. The holder's gun carries `sighted`, 0 off the sights to 1 down
//            them, going toward the one or the other at 1 / `in` a second. Down the sights the gun's point `point`
//            stands at the holder's sight (the sheet's holder `sight`), the camera looks from there with a field of
//            view of `fov` degrees, and a round leaves from there the way the holder aims; part way, the round's line
//            is the aim word's moved toward the sights' by `sighted`, its start along the straight between them and
//            its way along the arc. The page reads the same numbers (`guns3d.chasecamera3d.ts`), through `down(read)`,
//            `{ point, fov }`.
//   scope    sights: `{ fov, in }`: a scope's view, switched on and off by guns3d's `scope` (its `toggle`), the holder
//            posed no differently. The holder's gun carries `scope`, whether it is on, and `scoped`, 0 off to 1 on,
//            going toward the one or the other at 1 / `in` a second. On, the camera keeps its place and way and looks
//            with a field of view of `fov` degrees, the ui's `scope` draws the scope's ring over the screen, and the
//            round's line is the one it is handed, which goes through the middle of the view. The page reads it
//            through `view(read)`, `{ fov, k }`, `k` the gun's `scoped`.
//   hip      spread: `{ degrees }`: the cone a gun fired off its sights adds: the round's way turned by a roll within a
//            cone `degrees` across, less the share the holder is down the sights (the gun's `sighted`, its sights
//            word's), so down the sights it adds none. Each roll is two of the scene's die, as hitscan3d's `cone`
//            rolls. `degrees` is the cone it adds now. A gun with no sights word that keeps `sighted` throws.
import * as math from '#plugins/math/math.sim.ts'
import { sight as sightLine, type Behavior, type Ctx, type Gun, type Line, type Read } from './guns3d.sim.ts'

type Mode = { name: string; rounds: number | null; move: string; clip: string }

const modeOf = (c: Ctx): Mode => {
  const mode = (c.numbers.modes as Mode[]).find(m => m.name === c.gun.mode)
  if (!mode) throw new Error(`guns3d: the gun ${c.name} is in the mode ${c.gun.mode}, which its select word has not`)
  return mode
}

const select: Behavior = {
  wants(c: Ctx) {
    const { rounds } = modeOf(c)
    return c.gun.held && (rounds === null || c.gun.pressed < rounds)
  },
  first: (c: Ctx) => (c.numbers.modes as Mode[])[0].name,
  next(c: Ctx) {
    const modes: Mode[] = c.numbers.modes
    if (modes.length < 2) return undefined
    const mode = modes[(modes.indexOf(modeOf(c)) + 1) % modes.length]
    return { mode: mode.name, move: mode.move }
  },
  shown: (c: Ctx) => [modeOf(c).clip],
}

const hold: Behavior = {
  wants: (c: Ctx) => c.gun.held && (c.numbers.rounds === null || c.gun.pressed < c.numbers.rounds),
  first: () => 'hold',
  next: () => undefined,
  shown: () => [],
}

// The value `v` taken toward `to` by `step`, no further.
const toward = (v: number, to: number, step: number) => (to > v ? Math.min(to, v + step) : Math.max(to, v - step))

const spin: Behavior = {
  arm(c: Ctx) {
    c.set({ spin: 0 })
  },
  settle(c: Ctx, dt: number) {
    const g = c.gun
    const spun = g.held ? toward(g.spin, 1, dt / c.numbers.up) : toward(g.spin, 0, dt / c.numbers.down)
    if (spun !== g.spin) c.set({ spin: spun })
  },
  ready: (c: Ctx) => c.gun.spin >= c.numbers.fire - 1e-9,
  rate: (c: Ctx) => c.gun.spin,
}

const charge: Behavior = {
  arm(c: Ctx) {
    c.set({ charge: 0 })
  },
  settle(c: Ctx, dt: number) {
    const g = c.gun
    const charged = g.held ? toward(g.charge, 1, dt / c.numbers.time) : 0
    if (charged !== g.charge) c.set({ charge: charged })
  },
  ready: (c: Ctx) => c.gun.charge >= 1 - 1e-9,
  fired(c: Ctx) {
    c.set({ charge: 0 })
  },
}

const cycle: Behavior = {
  interval: (c: Ctx) => 60 / c.numbers.rpm,
}

const steady: Behavior = {
  interval: (c: Ctx) => c.dt,
}

const salvo: Behavior = {
  arm(c: Ctx) {
    c.set({ salvo: 0 })
  },
  settle(c: Ctx, dt: number) {
    if (c.gun.held || c.gun.salvo === 0) return
    // the pause counts the gap from the salvo's last round; it now counts the wait from it
    c.set({ salvo: 0, pause: c.gun.pause + Math.max(0, c.numbers.wait - c.numbers.gap) * dt })
  },
  interval(c: Ctx) {
    const gone = c.gun.salvo + 1
    const last = gone >= c.numbers.rounds
    c.set({ salvo: last ? 0 : gone })
    return (last ? c.numbers.wait : c.numbers.gap) * c.dt
  },
}

const box: Behavior = {
  fill(c: Ctx) {
    c.set({ ammo: c.numbers.size })
  },
  ready: (c: Ctx) => c.gun.ammo >= 1,
  take(c: Ctx) {
    c.set({ ammo: c.gun.ammo - 1 })
    return undefined
  },
  reload: () => undefined,
  loaded: () => undefined,
  shown: () => [],
  count: (r: Read) => Math.floor(r.gun.ammo),
}

const none: Behavior = {
  fill: () => undefined,
  ready: () => true,
  take: () => undefined,
  reload: () => undefined,
  loaded: () => undefined,
  shown: () => [],
  count: () => 0,
}

const magazine: Behavior = {
  fill(c: Ctx) {
    c.set({ rounds: c.numbers.size, chambered: c.numbers.chamber })
  },
  ready: (c: Ctx) => c.gun.chambered > 0,
  take(c: Ctx) {
    const g = c.gun
    const last = g.rounds === 0
    c.set({ chambered: last ? g.chambered - 1 : g.chambered, rounds: last ? 0 : g.rounds - 1 })
    return last ? c.numbers.last : c.numbers.fire
  },
  reload(c: Ctx) {
    if (c.gun.rounds >= c.numbers.size) return undefined
    return c.gun.chambered > 0 ? c.numbers.reload : c.numbers.empty
  },
  loaded(c: Ctx, role: string) {
    if (role !== c.numbers.reload && role !== c.numbers.empty) return
    c.set(role === c.numbers.empty ? { rounds: c.numbers.size - 1, chambered: c.gun.chambered + 1 } : { rounds: c.numbers.size })
  },
  shown: (c: Ctx) => [`${c.numbers.count} ${c.gun.rounds}`],
  count: (r: Read) => r.gun.rounds + r.gun.chambered,
}

const tube: Behavior = {
  fill(c: Ctx) {
    c.set({ loaded: 1 })
  },
  ready: (c: Ctx) => c.gun.loaded > 0,
  take(c: Ctx) {
    c.set({ loaded: 0 })
    return c.numbers.fire
  },
  reload: (c: Ctx) => (c.gun.loaded > 0 ? undefined : c.numbers.reload),
  loaded(c: Ctx, role: string) {
    if (role === c.numbers.reload) c.set({ loaded: 1 })
  },
  shown: (c: Ctx) => [`${c.numbers.count} ${c.gun.loaded}`],
  count: (r: Read) => r.gun.loaded,
}

// Two unit ways, `k` of the way from the first to the second along the arc between them.
function arc(a: number[], b: number[], k: number): number[] {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))
  const angle = Math.acos(dot)
  if (angle < 1e-9) return b
  const sa = Math.sin(angle), wa = Math.sin((1 - k) * angle) / sa, wb = Math.sin(k * angle) / sa
  return [0, 1, 2].map(i => a[i] * wa + b[i] * wb)
}

// A held gun's word: it looks down the gun's points from the holder's sight, so its entry is a held gun's.
const sight: Behavior = {
  arm(c: Ctx) {
    const entry = c.entry as Gun
    if (!(c.numbers.point in entry.points)) throw new Error(`guns3d: the gun ${c.name}'s sight word looks down its point ${c.numbers.point}, which the gun has not: its points are ${Object.keys(entry.points).join(', ')}`)
    if (!(c.numbers.carry in entry.moves)) throw new Error(`guns3d: the gun ${c.name}'s sight word is down the sights in the carry ${c.numbers.carry}, which its moves have not`)
    if (!(c.numbers.in > 0)) throw new Error(`guns3d: the gun ${c.name}'s sight word goes in over ${JSON.stringify(c.numbers.in)} s, and it is seconds above 0`)
    if (!(c.numbers.fov > 0 && c.numbers.fov < 180)) throw new Error(`guns3d: the gun ${c.name}'s sight word gives the fov ${JSON.stringify(c.numbers.fov)}, and it is degrees between 0 and 180`)
    c.set({ sighted: 0 })
  },
  settle(c: Ctx, dt: number) {
    const g = c.gun
    const to = g.carry === c.numbers.carry && !g.act ? 1 : 0
    const step = dt / c.numbers.in
    const sighted = to > g.sighted ? Math.min(to, g.sighted + step) : Math.max(to, g.sighted - step)
    if (sighted !== g.sighted) c.set({ sighted })
  },
  line(c: Ctx, line: Line): Line {
    const k = c.gun.sighted as number
    if (k <= 0) return line
    const down = sightLine(c.w, c.me)
    return { from: line.from.map((v, i) => v + (down.from[i] - v) * k), dir: arc(line.dir, down.dir, k) }
  },
  down: (r: Read) => ({ point: r.numbers.point as string, fov: r.numbers.fov as number }),
}

const scope: Behavior = {
  arm(c: Ctx) {
    if (!(c.numbers.in > 0)) throw new Error(`guns3d: the gun ${c.name}'s scope word goes in over ${JSON.stringify(c.numbers.in)} s, and it is seconds above 0`)
    if (!(c.numbers.fov > 0 && c.numbers.fov < 180)) throw new Error(`guns3d: the gun ${c.name}'s scope word gives the fov ${JSON.stringify(c.numbers.fov)}, and it is degrees between 0 and 180`)
    c.set({ scope: false, scoped: 0 })
  },
  toggle(c: Ctx) {
    c.set({ scope: !c.gun.scope })
  },
  settle(c: Ctx, dt: number) {
    const g = c.gun
    const to = g.scope ? 1 : 0
    const step = dt / c.numbers.in
    const scoped = to > g.scoped ? Math.min(to, g.scoped + step) : Math.max(to, g.scoped - step)
    if (scoped !== g.scoped) c.set({ scoped })
  },
  line: (_c: Ctx, line: Line) => line,
  view: (r: Read) => ({ fov: r.numbers.fov as number, k: r.gun.scoped as number }),
}

// Any unit way square to `d`.
function across(d: number[]): number[] {
  const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const x = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]]
  const l = Math.hypot(x[0], x[1], x[2])
  return [x[0] / l, x[1] / l, x[2] / l]
}

const hip: Behavior = {
  arm(c: Ctx) {
    if (!(c.numbers.degrees >= 0)) throw new Error(`guns3d: the gun ${c.name}'s hip word gives ${JSON.stringify(c.numbers.degrees)} degrees, and it is the cone it adds off the sights, 0 or more`)
    if (typeof c.gun.sighted !== 'number') throw new Error(`guns3d: the gun ${c.name}'s hip word is wider off the sights, and the gun has no sights word that keeps sighted`)
  },
  degrees: (r: Read) => r.numbers.degrees * (1 - r.gun.sighted),
  turn(c: Ctx, dir: number[], die: () => number) {
    const half = (c.numbers.degrees * (1 - c.gun.sighted)) / 2 * (Math.PI / 180)
    const off = half * Math.sqrt(die()), round = 2 * Math.PI * die()
    const u = across(dir)
    const v = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]]
    const s = math.sin(off), k = math.cos(off), cr = math.cos(round), sr = math.sin(round)
    return [0, 1, 2].map(i => dir[i] * k + (u[i] * cr + v[i] * sr) * s)
  },
}

export const behaviors = () => ({ select, hold, spin, charge, cycle, steady, salvo, box, none, magazine, tube, sight, scope, hip })
