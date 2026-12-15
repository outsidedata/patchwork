// animal3d: what every animal the engine ships with shares (the library's rigged animals of the pro-ng kit, a bear, a
// lion, an alligator), the one plugin for them. Its server half is this file, its browser half `animal3d.plugin.ts`, and
// its mod for npc3d `animal3d.npc3d.ts` (the behaviours `bite`, `bolt`, `roam` and `perch`). It has no row and no numbers of its
// own: it reads every number off the definition of the kind whose row it is handed, in the file `world.defs` names.
//
// `animal` is the rule each animal kind of a game hands out as its own (`export const bear = animal`). Each step it is npc3d's
// (`plugins/npc3d`, `npc`: it senses, chooses, walks on walker's ground, or swims in swimmer3d's water on npc3d's
// swimmer body, and is animated by anim), and after that the body
// lies along the land (`lie`, below). Its definition gives npc3d's numbers and `tilt`.
//
// Lying on a slope. walker stands a body at one height, level, as it stands a person; an animal 2.5 to 3.9 m long has
// to lie along the land. Each step, after walker has moved it, `lie` reads the land under the body (`rawAt`, the bed under
// the water, as walker stands it): the definition's `tilt.along` metres ahead of it and behind it, and `tilt.across`
// metres to its left and its right. Its `pitch` is the slope from its tail to its nose, `atan2(ahead − behind,
// 2·along)`, positive nose up, and its `roll` the slope from its right to its left, `atan2(left − right, 2·across)`,
// positive left side up, each radians, eased toward that a fraction `tilt.ease`·dt of the way each step (at most all of
// it). Both are fields of the row, so every seat draws the same tilt; the browser half lays them on the body anim draws.
// A body that is swimming (its row's `swimming` true, npc3d's swimmer body in the water) is laid by swimmer3d, on its
// turn, its rise and the swell it floats on, and does not lie along the bed under it: `lie` leaves it as it is, and eases
// it back onto the land from there once it walks out.
//
// A kind's definition, in `tilt`: `{ along, across, ease }`, metres, metres and a second.
//
// The animal body, `animalBody`, is animal3d's body for an animal: it walks, paddles at the water's surface, swims under it and flies.
// A rule (a seat's `controlled` below, or any other) sets the intents on the animal's row and calls `animalBody.step(me, w, dt)`; the body
// does the rest: it turns the animal, moves it, stands it on the land or the water, lies it along the slope and plays the verb of what it
// is doing. The row's `as` names the animal, as walker's does (else its kind), and the animal's numbers are its definition, the entry of
// that name. The intents are `go` [x, z], the way to go walking or paddling (0, 0 to stand); `stick` [right, ahead], each -1 to 1, read
// swimming and flying; `rise`, -1 to 1, down or up underwater; and `press`, the name of a slot pressed, or null. Its fields are `mode`
// (`walk`, `paddle`, `swim` or `fly`), `pos` [x, y, z], `vel` [x, y, z] (m/s, its last move), `yaw` (it faces (sin yaw, cos yaw)), `pitch`
// and `roll` (`lie`'s), `verb` and `clipT` (the verb it plays and the seconds into that verb), `doing` (the act it is in, null or
// `{ slot, phase }`), `phase` (that act's phase, "" for none), and flying `flight` (`takeoff`, `flap`, `coast`, `land`, "" not
// flying), `step` (the verb of a takeoff or landing it is on), `base` (m) and `vy` (m/s). The land, the water's surface and its depth are terrain3d's (`rawAt`,
// `heightAt`, `depthAt`).
//
// Slots. The scene's `world.animal3d.slots` is the vocabulary, each slot with its shape: `move` and `stand` (the verbs played walking
// and standing), `paddle` and `float` (moving and still at the surface), `swim` (underwater), `fly` (flying; pressing it takes off
// and lands), `takeoff`, `glide` and `land` (flying's other verbs),
// `once` (a verb played once when the slot is pressed, an attack) and `state` (a verb to go in, one held, and one to come out, a sleep).
// An animal's definition has `item` (its item3d item), `measure` (the loader's json of its verbs measured, its bake's
// `<animal>.verbs.json`: a row each, `dur` and `forward`), `turn` (radians a second), `tilt`, `water` { wade, float, climb } (metres of
// water it walks in, metres its `pos` lies under the surface paddling, m/s up and down underwater), `air` { climb, gravity, lift, flap,
// sag, floor, reach, launch } (m/s, m/s², m/s², m/s², m, m, m, m/s: flying, above) and `slots`, the slots it has, each filled with one of its own verbs: `{ move: "walk", stand: "idle", paddle: "swim", float:
// "swim", fly: "fly", attack: "attack", sleep: { in, hold, out } }`, a `state`'s `in` and `out` optional. The body knows slots only, never
// a verb, and trusts the definition to fill a slot only with a verb the animal has. A slot the animal does not fill does nothing, and a
// mode whose slot it does not fill is never entered.
//
// Each step, by mode:
//   walk     with `go` held, `yaw` eases toward `go` at `turn` and it goes along `yaw` at the pace of its move verb, `forward` over `dur`,
//            on the bed (`rawAt`), lying along it; still, it plays its stand verb. Into water deeper than its `wade` it paddles where it
//            fills `paddle`, and goes no further where it does not. A pressed `once` slot plays its verb once and then the animal is as it
//            was; a pressed `state` slot plays `in` and holds `hold` until it is pressed again and then plays `out`; in an act it does
//            not move. An act is a walking animal's alone.
//   paddle   as walking, at its paddle verb's pace, its height the surface less `float`; still, its float verb. In water no deeper than
//            its `wade` it walks. `rise` below 0 takes an animal that fills `swim` under the surface.
//   swim     forward along `yaw` at its swim verb's pace times `stick` ahead (back is nothing), `yaw` turned by `turn` times `stick` right
//            (A left, D right), up at `water.climb` times `rise`, through kinematics3d on the `water` word (`animal3d.kinematics3d.ts`),
//            between the bed and the surface less `float`. Back at that surface with `rise` not below 0 it paddles; in water no deeper
//            than its `wade` it walks.
//   fly      a press of the `fly` slot walking or paddling takes off: its `takeoff` verbs play in turn, each at its own pace, the
//            last leaping off at `air.launch` m/s up and speeding to its fly verb's pace, and then it flaps. Flying, `flight` is `flap` or `coast`: forward along `yaw` at its fly
//            verb's pace, `yaw` turned as swimming, through kinematics3d on the `air` word. Its vertical speed `vy` gains
//            `air.flap − air.gravity` a second flapping (to at most `air.climb`) and `air.lift − air.gravity` coasting (to at least
//            −`air.climb`). S flaps up and W coasts down at `air.climb`, each setting `base` to the height it reaches; let go, it flaps
//            up to `base`, coasts, and flaps again once `air.sag` under it. It never goes under the land or the water's surface plus
//            `air.floor`, and never lands by touching it. A press of `fly` within `air.reach` of that surface lands: its `land` verbs
//            play in turn, each at its own pace, coming down at `air.climb`, and then it walks, or paddles where the place gives it
//            that. Coasting plays its `glide` verb, else its fly verb; without `takeoff` it flaps at once, without `land` it stands
//            at once. `takeoff` and `land` are a verb or a list.
// Walking, `pitch` and `roll` lie along the land; in the other modes they ease to 0 at `tilt.ease`. `clipT` rises by `dt`, wraps at the
// verb's `dur` (an act's verb ends at it), and is 0 where the verb or the phase changes. `stand(me, w, x, z, yaw)` puts the animal at
// (x, z) in the mode the place gives it: paddling in water deeper than its wade where it paddles, else walking.
//
// `controlled` is the rule of a seat's animal, handed out as a game's `player` (`player: controlled`): the `player` row is the animal.
// Its `stick` [x, y] (right and forward, each -1 to 1) is turned to the way the camera looks (`look` { yaw, pitch, dist }, `lift`: the
// chasecamera3d orbit) and becomes `go`. Its acts are `stick(x, y)` (y down, as a stick reads), `look(dyaw, dpitch)`, `zoom(by)` and
// `slot(name)`, `rise(v)` (-1 to 1) and `animal(dir)` (1 or -1: the next or previous of the player definition's `animals`, in place, in
// the mode the place gives it); each refuses arguments of the wrong kind. Its `start` actor is `{ slot, pos, yaw }`. The player's own definition has
// `camera` { minPitch, maxPitch, minDist, maxDist, zoom }.
import type { Kind, Row, W } from '#engine/engine.ts'
import { def, json } from '#plugins/loader/loader.sim.ts'
import { atan2, cos, exp, sin } from '#plugins/math/math.sim.ts'
import { depthAt, heightAt, rawAt } from '#plugins/terrain3d/terrain3d.sim.ts'
import { npc } from '#plugins/npc3d/npc3d.sim.ts'
import { step as move } from '#plugins/kinematics3d/kinematics3d.sim.ts'

export type Tilt = { along: number; across: number; ease: number }

// The body lying along the land: the pitch and the roll the land under its ends and its sides gives, eased toward at
// `ease` a second.
export function lie(me: Row, w: W, dt: number, t: Tilt) {
  const [x, , z] = me.data.pos as number[]
  const yaw = me.data.yaw as number
  const ax = sin(yaw) * t.along, az = cos(yaw) * t.along
  const lx = cos(yaw) * t.across, lz = -sin(yaw) * t.across
  const pitch = atan2(rawAt(w, x + ax, z + az) - rawAt(w, x - ax, z - az), 2 * t.along)
  const roll = atan2(rawAt(w, x + lx, z + lz) - rawAt(w, x - lx, z - lz), 2 * t.across)
  const k = Math.min(1, t.ease * dt)
  me.data.pitch = me.data.pitch + (pitch - me.data.pitch) * k
  me.data.roll = me.data.roll + (roll - me.data.roll) * k
}

export const animal: Kind = {
  tick(me, dt, w) {
    npc.tick!(me, dt, w)
    if (me.data.swimming !== true) lie(me, w, dt, (def(w, me.kind) as { tilt: Tilt }).tilt)
  },
  acts: npc.acts,
}

const wrap = (a: number) => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const finite = (...v: unknown[]) => v.every(x => typeof x === 'number' && Number.isFinite(x))

type Fill = string | string[] | { in?: string; hold: string; out?: string }
type Animal = {
  item: string; measure: string; turn: number; tilt: Tilt; slots: Record<string, Fill>
  water: { wade: number; float: number; climb: number }
  air?: { climb: number; gravity: number; lift: number; flap: number; sag: number; floor: number; reach: number; launch: number }
}
type Doing = { slot: string; phase: 'once' | 'in' | 'hold' | 'out' }
type Verbs = Record<string, { dur: number; forward: number }>
type Mode = 'walk' | 'paddle' | 'swim' | 'fly'

const vocabulary = (w: W) => (w.world.animal3d as { slots: Record<string, string> }).slots
export const animalOf = (me: Row, w: W) => def(w, typeof me.data.as === 'string' ? me.data.as : me.kind) as Animal
const slotOfShape = (w: W, shape: string) => Object.keys(vocabulary(w)).find(k => vocabulary(w)[k] === shape)!
const verbOf = (fill: Fill, phase: Doing['phase']) => (typeof fill === 'string' ? fill : Array.isArray(fill) ? fill[0] : fill[phase === 'hold' ? 'hold' : (phase as 'in' | 'out')]!)
// The animal's fill of the slot of a shape, undefined where it fills none.
const fillOf = (k: Animal, w: W, shape: string) => k.slots[slotOfShape(w, shape)] as string | undefined
// The verbs the animal fills a slot of a shape with, in order (one verb or a list), undefined where it fills none.
const listOf = (k: Animal, w: W, shape: string) => {
  const f = k.slots[slotOfShape(w, shape)] as string | string[] | undefined
  return f === undefined ? undefined : typeof f === 'string' ? [f] : f
}
type Flight = 'takeoff' | 'flap' | 'coast' | 'land'
// The verb each mode plays going and still.
const SHAPES: Record<Mode, [going: string, still: string]> = { walk: ['move', 'stand'], paddle: ['paddle', 'float'], swim: ['swim', 'swim'], fly: ['fly', 'fly'] }
// A verb's pace, metres a second: its measured travel over its length.
const paceOf = (table: Verbs, verb: string) => table[verb].forward / table[verb].dur
// The height the body stands at in a mode at (x, z): the bed walking, the surface less its float paddling.
const heightIn = (w: W, k: Animal, mode: Mode, x: number, z: number) => (mode === 'paddle' ? Math.max(rawAt(w, x, z), heightAt(w, x, z) - k.water.float) : rawAt(w, x, z))
// The mode a place gives an animal standing there: paddling in water deeper than it wades where it paddles, else walking.
const modeAt = (w: W, k: Animal, x: number, z: number): Mode => (depthAt(w, x, z) > k.water.wade && fillOf(k, w, 'paddle') !== undefined ? 'paddle' : 'walk')

export const animalBody = {
  // The row stood once at `pos` [x, z], in the mode the place gives it.
  stand(me: Row, w: W, x: number, z: number, yaw: number) {
    const k = animalOf(me, w)
    const mode = modeAt(w, k, x, z)
    me.data.mode = mode
    me.data.pos = [x, heightIn(w, k, mode, x, z), z]
    me.data.vel = [0, 0, 0]
    me.data.yaw = yaw
    me.data.flight = ''
  },
  step(me: Row, w: W, dt: number) {
    const k = animalOf(me, w)
    const vocab = vocabulary(w)
    const table = json(w, k.measure) as Verbs
    const press = me.data.press as string | null
    me.data.press = null
    let mode = me.data.mode as Mode
    let doing = me.data.doing as Doing | null
    if (press !== null && vocab[press] !== undefined && k.slots[press] !== undefined) {
      const fill = k.slots[press]
      // K takes off from the ground or the water; an act (attack, sleep) is a walking animal's
      if (vocab[press] === 'fly' && (mode === 'walk' || mode === 'paddle') && doing === null) {
        mode = 'fly'
        me.data.flight = listOf(k, w, 'takeoff') !== undefined ? 'takeoff' : 'flap'
        me.data.step = 0
        me.data.vy = 0
        me.data.base = me.data.pos[1] + k.air!.floor
      } else if (vocab[press] === 'fly' && mode === 'fly' && (me.data.flight === 'flap' || me.data.flight === 'coast')) {
        // K lands only within reach of what is under it
        const [px, py, pz] = me.data.pos as number[]
        if (py <= heightAt(w, px, pz) + k.air!.reach) {
          me.data.flight = 'land'
          me.data.step = 0
          if (listOf(k, w, 'land') === undefined) {
            mode = modeAt(w, k, px, pz)
            me.data.pos = [px, heightIn(w, k, mode, px, pz), pz]
            me.data.flight = ''
          }
        }
      }
      else if (mode === 'walk' && vocab[press] === 'once' && doing === null) doing = { slot: press, phase: 'once' }
      else if (mode === 'walk' && vocab[press] === 'state') {
        const f = fill as { in?: string; out?: string }
        if (doing === null) doing = { slot: press, phase: f.in !== undefined ? 'in' : 'hold' }
        else if (doing.slot === press && doing.phase === 'hold') doing = f.out !== undefined ? { slot: press, phase: 'out' } : null
      }
    }
    // Q held at the surface takes an animal that swims under it.
    if (mode === 'paddle' && me.data.rise < 0 && fillOf(k, w, 'swim') !== undefined) mode = 'swim'
    let going = false
    const [x, y, z] = me.data.pos as number[]
    if (mode === 'walk' || mode === 'paddle') {
      const [gx, gz] = me.data.go as number[]
      going = doing === null && (gx !== 0 || gz !== 0)
      let [nx, nz] = [x, z]
      if (going) {
        me.data.yaw = wrap(me.data.yaw + clamp(wrap(atan2(gx, gz) - me.data.yaw), -k.turn * dt, k.turn * dt))
        const pace = paceOf(table, fillOf(k, w, SHAPES[mode][0])!)
        nx = x + sin(me.data.yaw) * pace * dt
        nz = z + cos(me.data.yaw) * pace * dt
      }
      const deep = depthAt(w, nx, nz) > k.water.wade
      if (deep && mode === 'walk') {
        // water deeper than it wades: it paddles in, or goes no further
        if (fillOf(k, w, 'paddle') !== undefined) mode = 'paddle'
        else [nx, nz] = [x, z]
      } else if (!deep && mode === 'paddle') mode = 'walk'
      me.data.pos = [nx, heightIn(w, k, mode, nx, nz), nz]
      me.data.vel = [(nx - x) / dt, 0, (nz - z) / dt]
    } else if (mode === 'fly') {
      // flying: forward along its yaw, turned by A and D, its height its own vertical speed, moved through kinematics3d
      const [right, ahead] = me.data.stick as number[]
      const air = k.air!
      me.data.yaw = wrap(me.data.yaw - right * k.turn * dt)
      let flight = me.data.flight as Flight | ''
      const list = flight === 'takeoff' || flight === 'land' ? listOf(k, w, flight)! : null
      let forward = paceOf(table, fillOf(k, w, 'fly')!)
      let vy = me.data.vy as number
      const floor = heightAt(w, x, z) + air.floor
      if (flight === 'takeoff' && me.data.step === list!.length - 1) {
        // the last verb of a takeoff leaps off at `air.launch` and flaps on from there, its speed forward going from its
        // verb's pace to its fly verb's over the verb
        const verb = list![me.data.step]
        const t = verb === me.data.verb ? me.data.clipT : 0
        if (t === 0) vy = air.launch
        else vy = Math.min(air.launch, vy + (air.flap - air.gravity) * dt)
        const from = paceOf(table, verb)
        forward = from + (forward - from) * Math.min(1, t / table[verb].dur)
      } else if (list !== null) {
        // the run-up of a takeoff goes at its verb's pace on the ground; a landing comes down at its verbs' pace
        forward = paceOf(table, list[me.data.step])
        vy = flight === 'land' ? -air.climb : 0
      } else if (ahead < 0) {
        // S: up, flapping
        flight = 'flap'
        vy = Math.min(air.climb, vy + (air.flap - air.gravity) * dt)
      } else if (ahead > 0) {
        // W: down, coasting, to its floor over the land and no lower
        flight = 'coast'
        vy = -air.climb
      } else {
        if (flight === 'flap' && y >= me.data.base) flight = 'coast'
        else if (flight === 'coast' && y < me.data.base - air.sag) flight = 'flap'
        vy = flight === 'flap' ? Math.min(air.climb, vy + (air.flap - air.gravity) * dt) : Math.max(-air.climb, vy + (air.lift - air.gravity) * dt)
      }
      const want = [sin(me.data.yaw) * forward, vy, cos(me.data.yaw) * forward]
      let [nx, ny, nz] = move(w, { air: {} }, [x, y, z], want, dt, me) as number[]
      if (flight !== 'takeoff' && flight !== 'land' && ny < heightAt(w, nx, nz) + air.floor) {
        ny = heightAt(w, nx, nz) + air.floor
        vy = Math.max(0, vy)
      }
      if (flight !== 'takeoff' && flight !== 'land' && ahead !== 0) me.data.base = Math.max(ny, floor)
      me.data.pos = [nx, ny, nz]
      me.data.vel = [(nx - x) / dt, (ny - y) / dt, (nz - z) / dt]
      going = true
      if (list !== null) {
        // the verbs of a takeoff or a landing play in turn; after the last the takeoff flies on flapping and the
        // landing stands on what is under it
        const verb = list[me.data.step]
        if (verb === me.data.verb && me.data.clipT + dt >= table[verb].dur) {
          if (me.data.step + 1 < list.length) me.data.step = me.data.step + 1
          else if (flight === 'takeoff') {
            flight = 'flap'
            me.data.base = Math.max(ny, heightAt(w, nx, nz) + air.floor)
          } else {
            mode = modeAt(w, k, nx, nz)
            me.data.pos = [nx, heightIn(w, k, mode, nx, nz), nz]
            me.data.vel = [0, 0, 0]
            flight = ''
          }
        }
      }
      me.data.flight = flight
      me.data.vy = vy
    } else {
      // swimming: forward along its yaw at its verb's pace, turned by A and D, moved through kinematics3d
      const [right, ahead] = me.data.stick as number[]
      me.data.yaw = wrap(me.data.yaw - right * k.turn * dt)
      const pace = paceOf(table, fillOf(k, w, SHAPES[mode][0])!)
      const forward = pace * Math.max(0, ahead)
      const up = k.water.climb * me.data.rise
      going = forward !== 0 || up !== 0
      const want = [sin(me.data.yaw) * forward, up, cos(me.data.yaw) * forward]
      me.data.vel = want
      const [nx, ny, nz] = move(w, { water: {} }, [x, y, z], want, dt, me) as number[]
      me.data.pos = [nx, ny, nz]
      if (depthAt(w, nx, nz) <= k.water.wade) {
        mode = 'walk'
        me.data.pos = [nx, rawAt(w, nx, nz), nz]
      } else if (me.data.rise >= 0 && ny >= heightIn(w, k, 'paddle', nx, nz)) mode = 'paddle'
    }
    me.data.mode = mode
    if (mode === 'walk') lie(me, w, dt, k.tilt)
    else {
      const e = Math.min(1, k.tilt.ease * dt)
      me.data.pitch = me.data.pitch * (1 - e)
      me.data.roll = me.data.roll * (1 - e)
    }
    const flight = me.data.flight as Flight
    const verb =
      doing !== null ? verbOf(k.slots[doing.slot], doing.phase)
      : mode !== 'fly' ? fillOf(k, w, SHAPES[mode][going ? 0 : 1])!
      : flight === 'takeoff' || flight === 'land' ? listOf(k, w, flight)![me.data.step]
      : flight === 'coast' ? (fillOf(k, w, 'glide') ?? fillOf(k, w, 'fly')!)
      : fillOf(k, w, 'fly')!
    const phase = doing === null ? '' : doing.phase
    const same = verb === me.data.verb && phase === me.data.phase
    let t = same ? me.data.clipT + dt : 0
    const dur = table[verb].dur
    if (doing !== null && doing.phase !== 'hold' && t >= dur) {
      t = 0
      doing = doing.phase === 'in' ? { slot: doing.slot, phase: 'hold' } : null
    } else t = t % dur
    me.data.doing = doing
    me.data.verb = verb
    me.data.phase = phase
    me.data.clipT = t
  },
}

export const controlled: Kind = {
  before(me, _dt, w) {
    if (me.data.stood) return
    const start = w.find('start', s => s.data.slot === me.data.seat).data
    animalBody.stand(me, w, start.pos[0], start.pos[2], start.yaw)
    me.data.look = { ...me.data.look, yaw: start.yaw }
    me.data.stood = true
  },
  tick(me, dt, w) {
    if (!me.data.stood) return
    const [right, ahead] = me.data.stick as number[]
    const s = sin(me.data.look.yaw), c = cos(me.data.look.yaw)
    me.data.go = [s * ahead - c * right, c * ahead + s * right]
    animalBody.step(me, w, dt)
  },
  acts: {
    stick(me, _w, _seat, x: unknown, y: unknown) {
      if (!finite(x, y)) return
      me.data.stick = [clamp(x as number, -1, 1), clamp(0 - (y as number), -1, 1)]
    },
    look(me, w, _seat, dyaw: unknown, dpitch: unknown) {
      if (!finite(dyaw, dpitch)) return
      const c = (def(w, me.kind) as { camera: { minPitch: number; maxPitch: number } }).camera
      const l = me.data.look
      me.data.look = { ...l, yaw: wrap(l.yaw + (dyaw as number)), pitch: clamp(l.pitch + (dpitch as number), c.minPitch, c.maxPitch) }
    },
    zoom(me, w, _seat, by: unknown) {
      if (!finite(by)) return
      const c = (def(w, me.kind) as { camera: { minDist: number; maxDist: number; zoom: number } }).camera
      const l = me.data.look
      me.data.look = { ...l, dist: clamp(l.dist * exp((by as number) * c.zoom), c.minDist, c.maxDist) }
    },
    animal(me, w, _seat, dir: unknown) {
      if (dir !== 1 && dir !== -1) return
      const list = (def(w, me.kind) as { animals: string[] }).animals
      const at = list.indexOf(me.data.as)
      me.data.as = list[(at + (dir as number) + list.length) % list.length]
      me.data.doing = null
      me.data.press = null
      animalBody.stand(me, w, me.data.pos[0], me.data.pos[2], me.data.yaw)
      me.data.verb = ''
    },
    slot(me, _w, _seat, name: unknown) {
      if (typeof name === 'string') me.data.press = name
    },
    rise(me, _w, _seat, v: unknown) {
      if (finite(v)) me.data.rise = clamp(v as number, -1, 1)
    },
  },
}
