// animal3d's mod for npc3d (`addons/scenemanager`'s mods): the behaviours animals have that npc3d's own do not.
// `bite` and `bolt` steer a walker body by the speed their settings give it (npc3d's walker body drops the speed
// of an order and walks at its kind's `seekSpeed`, so a body that stalks, rushes or bolts writes its own `want`, as
// melee3d's `fight` does); `roam` and `perch` send a flyer body to a place in the air or on the ground. A scene names it
// in `world.npc3d.mods.behaviors` (`animal3d`), and a key of an NPC's
// `behaviors` named `bite`, `bolt`, `roam` or `perch`, or one whose `as` is one of them, has it.
//
// `bite`, on npc3d's walker body: a body that stalks what it has noticed, rushes it once near, and bites it. Its
// prey is npc3d's `targetOf` of the list `at` names (the nearest it sees now, has noticed and is not `dead`, within
// `range`); it keeps that row while the row stands and is still noticed. Its settings, metres, seconds and metres a
// second:
//   weight   its score while it has prey, times how near the prey is (`nearness`, 0 at `range`); 0 with none, and
//            0 until its row's `bite.after`, the seconds of rest after its last bite.
//   at, range   the list of its definition's that names its prey, and how far it sees prey to.
//   gaits    `[{ within, speed }, …, { speed }]`: the speed it goes at toward its prey, by how far the prey is. The
//            first entry whose `within` is at least that far gives the speed; the last entry has no `within` and
//            gives it beyond them all. So a lion's `[{ within: 14, speed: 7 }, { within: 32, speed: 0.8 }, { speed:
//            1.6 }]` walks up from afar, stalks the last 32 m, and rushes the last 14. Its gait is whichever of its
//            rig's gears that speed asks (anim's `gear`): at 0.8 a lion is on its slow walk, at 7 on its sprint.
//   reach    within this of its prey it stops, faces it and bites.
//   strike   `{ clips, damage, slack }`: it plays a clip picked from `clips` (a rig clip with a `hit` marker, the
//            second its jaws close), and when its playhead gets to the marker, a prey still within `reach` plus
//            `slack` of it is struck: its `hit` act is called, as hitscan3d's is, with `{ damage, by }`.
//   wait     [lo, hi] seconds rolled: how long after a bite it is not drawn to bite again.
// It faces its prey from the first step to the last, its eyes on it. Its row carries `bite` `{ target, clip,
// since, hit, after }`: the id of its prey or null; the clip it bites with; the time its bite began, 0 for none
// yet; whether the bite has struck; and the time its rest ends.
//
// `bolt`, on npc3d's walker body: a body that runs from a threat at a speed of its own, `flee` as a gait. Its
// threat is npc3d's `recall` of the list `from` names, the nearest within `range`. Its settings:
//   weight   its score, times how near the threat is (0 at `range`).
//   from, range   the list of its definition's that names what it runs from, and how near that must be.
//   speed    the speed it runs at.
//   away     metres it runs straight from the threat, aimed afresh each step, kept within `bounds` [x, z] of the
//            middle.
//   safe     it is over, and stands on its next key, once the nearest threat is further than this.
//
// `roam` and `perch`, on npc3d's flyer body (`world.flyer3d`): a body that flies to a place of its own rolling, at a
// height over the ground there, flyer3d's `airOf`. `roam` is over when it gets there. `perch` is a roam whose height
// is the ground (`height` [0, 0]), where it stands on a clip rolled from `clips` for seconds rolled within `for`: it
// lands and rests, and when it ends the bird thinks again and takes off or flies on. Their settings:
//   weight   their score.
//   reach    metres across the ground within which they roll the place, and `bounds` [x, z] of the middle it is kept
//            within.
//   height   [lo, hi] metres over the ground at the place, rolled.
//   speed, clip   passed to the body's `go`, which a flyer takes its pace from its kind's `seekSpeed` for.
//   clips, for   `perch` only.
//
// Its bodies (`world.npc3d.mods.bodies` holding `animal3d`, a definition's `body` naming one): an animal goes at the speed
// of the clip it is told to go on, as anim and motion3d move a body at its clip's speed, and never at a speed a behaviour
// or its kind gives. That speed, its `pace`, is the clip's own (`paceOf`): the metres its row of the animal's measured
// table carries the body over the ground, over the clip's length, times its rate. A clip whose feet plant on nothing (a
// flight) is measured at the speed the measure's `speeds` names for it. Every animal is its own: its clips, its table and
// its numbers are its own config, and nothing of one is taken for another.
//   animal   npc3d's walker body, walked at its clip's pace.
//   bird     npc3d's flyer body in the air, and its walker body on the ground: told to go on a clip its definition's
//            `ground` lists while it stands on the ground, it walks there on walker (its `walker.kinds` entry); on any
//            other clip it flies there on flyer3d (its `flyer3d.kinds` entry), and to a place on the ground it lands.
//            Each at its clip's pace. Its row carries `walking`, true while it walks.
//
// Its bodies on the item3d path, `animal_item` and `bird_item`, play verbs, never clips, and never through anim: what a behaviour hands a body as its clip is a verb of the animal's item (the library's name,
// `walk`, `idle`, `fly`), which the body writes on the row as its `verb`, `clipT` seconds in, and animal3d.plugin draws
// the item posed there. The definition gives `item` (its item3d item) and `measure` (the loader json of the item's
// measured table, `{ table: { <verb>: { dur, forward } } }`, its game's bake's). An animal goes at the pace of the verb it
// is told to go on (`paceOf`, its `forward` over its `dur`), never at a speed a behaviour or its kind gives. `clipT` goes
// round at the verb's `dur`, or stops at its end where the body was stood on it held (`rest`). Neither body takes a route:
// each goes straight to where it is sent, and a walk held up (the definition's `stall`) ends where it got to.
//   animal_item   walker's step on the ground, at its verb's pace.
//   bird_item     flyer3d's step in the air, and walker's on the ground: sent on a verb its definition's `ground` lists while
//                 it stands on the ground, it walks there (its `walker.kinds` entry); on any other verb it flies there (its
//                 `flyer3d.kinds` entry). Each at its verb's pace. Its row carries `walking`, true while it walks.
import type { Arg, Row, W } from '#engine/engine.ts'
import type { Behavior, Body, Settings } from '#plugins/npc3d/npc3d.sim.ts'
import { bodies as npcBodies, bodyOf, listOf, nearness, pick, recall, roll, targetOf, toward, travel } from '#plugins/npc3d/npc3d.sim.ts'
import { def, json } from '#plugins/loader/loader.sim.ts'
import { groundOf, seek, walk } from '#plugins/walker/walker.sim.ts'
import { clipOf, play, rigOf, stop } from '#plugins/anim/anim.sim.ts'
import { airOf, fly, seek as flySeek } from '#plugins/flyer3d/flyer3d.sim.ts'
import * as math from '#plugins/math/math.sim.ts'

type Bite = { target: number | null; clip: string; since: number; hit: boolean; after: number }

// The row `me` bites: the one its `bite` names while it stands and is still noticed, else undefined.
function keeping(me: Row, w: W): Row | undefined {
  const bite = me.data.bite as Bite
  if (bite.target === null) return undefined
  const noticed = me.data.noticing[bite.target]
  const row = noticed && w.all(noticed.kind).find(r => r.id === bite.target)
  return row && !row.data.dead ? row : undefined
}

const bite: Behavior = {
  score(me, w, set, time, _body, k) {
    if (time < (me.data.bite as Bite).after) return 0
    const prey = targetOf(me, w, set, k, time)
    return prey ? set.weight * nearness(prey.far, set.range) : 0
  },
  start(me, w, set, time, body, k) {
    const prey = targetOf(me, w, set, k, time)!
    body.halt(me, time)
    stop(me, w)
    me.data.bite = { target: prey.row.id, clip: '', since: 0, hit: false, after: (me.data.bite as Bite).after }
  },
  tick(me, w, set, time, body) {
    const d = me.data
    const b = d.bite as Bite
    const prey = keeping(me, w)
    if (!prey) {
      d.until = time
      return
    }
    const at = body.where(me, time)
    const there = bodyOf(w.world, prey.kind, def(w, prey.kind)).where(prey, time)
    const far = math.hypot(there[0] - at[0], there[2] - at[2])
    const way = toward(at[0], at[2], there[0], there[2])
    d.gaze = way
    if (b.since > 0) {
      // biting: still, facing it, until its clip is played
      d.want = [0, 0]
      d.face = way
      const marker = clipOf(rigOf(w, me.kind), b.clip).markers.find(m => m.name === 'hit')!
      if (!b.hit && d.state === 'act' && d.clipT >= marker.t) {
        d.bite = { ...b, hit: true }
        if (far <= set.reach + set.strike.slack) w.call(prey, 'hit', -1, { damage: set.strike.damage, by: me.id } as unknown as Arg)
      } else if (d.state !== 'act') {
        d.bite = { ...b, target: null, after: time + roll(w, set.wait) }
        d.until = time
      }
      return
    }
    if (far <= set.reach) {
      const clip = pick(w, set.strike.clips as string[])
      d.bite = { ...b, clip, since: time, hit: false }
      d.want = [0, 0]
      d.face = way
      play(me, clip, { holds: true })
      return
    }
    const gaits = set.gaits as { within?: number; speed: number }[]
    const speed = gaits.find(g => g.within === undefined || far <= g.within)!.speed
    d.want = [math.sin(way) * speed, math.cos(way) * speed]
    d.face = way
  },
}

// The nearest threat `me` remembers of the list `set.from` names, within `set.range`.
const threatOf = (me: Row, w: W, set: Settings, k: Settings, time: number) => {
  const near = recall(me, w, listOf(me.kind, k, set.from), time)[0]
  return near && near.far <= set.range ? near : undefined
}

const bolt: Behavior = {
  score(me, w, set, time, _body, k) {
    const threat = threatOf(me, w, set, k, time)
    return threat ? set.weight * nearness(threat.far, set.range) : 0
  },
  start(me, w, _set, time, body) {
    body.halt(me, time)
    stop(me, w)
  },
  tick(me, w, set, time, body, k) {
    const near = recall(me, w, listOf(me.kind, k, set.from), time)[0]
    if (!near || near.far > set.safe) {
      me.data.until = time
      return
    }
    const at = body.where(me, time)
    const from = near.fact.position
    const run = toward(from[0], from[2], at[0], at[2])
    const x = Math.max(-set.bounds[0], Math.min(set.bounds[0], at[0] + set.away * math.sin(run)))
    const z = Math.max(-set.bounds[1], Math.min(set.bounds[1], at[2] + set.away * math.cos(run)))
    const way = toward(at[0], at[2], x, z)
    me.data.want = [math.sin(way) * set.speed, math.cos(way) * set.speed]
    me.data.face = null
  },
}

// Flies `me` to a place rolled within `set.reach` metres across the ground of where it is, kept within `set.bounds`, at a
// height rolled within `set.height` over the ground there, and writes its `until`.
function flyTo(me: Row, w: W, set: Settings, time: number, body: Body) {
  const at = body.where(me, time)
  const a = 2 * Math.PI * w.die(), r = set.reach * Math.sqrt(w.die())
  const x = Math.max(-set.bounds[0], Math.min(set.bounds[0], at[0] + r * math.sin(a)))
  const z = Math.max(-set.bounds[1], Math.min(set.bounds[1], at[2] + r * math.cos(a)))
  me.data.until = travel(me, w, time, body, [x, airOf(w).height(x, z) + roll(w, set.height), z], set.speed, set.clip)
}

const roam: Behavior = {
  score: (_me, _w, set) => set.weight,
  start: (me, w, set, time, body) => flyTo(me, w, set, time, body),
}

const perch: Behavior = {
  score: (_me, _w, set) => set.weight,
  start: (me, w, set, time, body) => flyTo(me, w, set, time, body),
  arrive(me, w, set, time, body) {
    body.stand(me, w, time, pick(w, set.clips as string[]))
    me.data.until = time + roll(w, set.for)
  },
}

export const behaviors = (): Record<string, Behavior> => ({ bite, bolt, roam, perch })

// The speed the clip `clip` carries `me` over the ground at, m/s (the header's bodies).
export const paceOf = (me: Row, w: W, clip: string): number => clipOf(rigOf(w, me.kind), clip).speed

const walker = npcBodies.walker, flyer = npcBodies.flyer

const animal: Body = {
  ...walker,
  go(me, w, time, to, speed, clip, through, normal) {
    me.data.pace = paceOf(me, w, clip)
    return walker.go(me, w, time, to, speed, clip, through, normal)
  },
}

// Which of its two bodies a bird is in now.
const birdBody = (me: Row): Body => (me.data.walking ? walker : flyer)

const bird: Body = {
  continuous: false,
  routes: false,
  where: me => me.data.pos,
  facing: me => me.data.yaw,
  stand(me, w, time, clip, hold) {
    birdBody(me).stand(me, w, time, clip, hold)
  },
  go(me, w, time, to, speed, clip) {
    const walks = me.data.grounded === true && ((def(w, me.kind) as { ground: string[] }).ground).includes(clip)
    if (walks !== me.data.walking) {
      me.data.walking = walks
      me.data.want = walks ? [0, 0] : [0, 0, 0]
    }
    me.data.pace = paceOf(me, w, clip)
    return birdBody(me).go(me, w, time, to, speed, clip)
  },
  moving: me => me.data.goal !== null,
  halt(me, time) { birdBody(me).halt(me, time) },
  face(me, time, yaw) { birdBody(me).face(me, time, yaw) },
  hands(me, w, time, clip) { birdBody(me).hands(me, w, time, clip) },
  hold() {},
  tick(me, w, dt, time, k) {
    birdBody(me).tick!(me, w, dt, time, k)
  },
}

// The animal's item's measured verbs, the loader json its definition's `measure` names: `{ table: { <verb>: { dur,
// forward } } }`, the item's table its game's bake writes.
type Verbs = Record<string, { dur: number; forward: number }>
const tableOf = (me: Row, w: W): Verbs => (json(w, (def(w, me.kind) as { measure: string }).measure) as { table: Verbs }).table

// The speed the verb `verb` carries `me` over the ground at, m/s: its `forward` over its `dur` (the header's bodies).
export const paceOfVerb = (me: Row, w: W, verb: string): number => {
  const v = tableOf(me, w)[verb]
  return v.forward / v.dur
}

// The verb played on the row from its start, held on its last frame with `hold`.
function playVerb(me: Row, verb: string, hold?: boolean) {
  me.data.verb = verb
  me.data.clipT = 0
  me.data.rest = hold ? verb : null
}

// The row's verb on by `dt`: round again at its `dur`, or held at its end when it is the verb it rests on.
function advance(me: Row, w: W, dt: number) {
  const verb = me.data.verb as string
  if (verb === '') return
  const dur = tableOf(me, w)[verb].dur
  const t = me.data.clipT + dt
  me.data.clipT = me.data.rest === verb ? Math.min(t, dur) : t % dur
}

// A walk on the ground to the row's `goal`, at its `pace`, ended where it got to once it is there or held up (walker's
// body's, with no route), then walker's step.
function onGround(me: Row, w: W, dt: number, time: number, k: Record<string, any>) {
  const ground = groundOf(w)
  if (me.data.goal) {
    const there = seek(me, w, me.data.goal, k.arrive, ground, me.data.pace)
    const gap = math.hypot(me.data.goal[0] - me.data.pos[0], me.data.goal[1] - me.data.pos[2])
    const closing = me.data.gap === null ? Infinity : (me.data.gap - gap) / dt
    me.data.gap = gap
    const stalled = closing < k.stall.speed ? me.data.stalled + dt : 0
    if (stalled !== me.data.stalled) me.data.stalled = stalled
    if (there || stalled >= k.stall.time) {
      me.data.goal = null
      me.data.want = [0, 0]
      me.data.stalled = 0
      me.data.gap = null
      if (me.data.until === 0) me.data.until = time
      me.data.arrived = true
    }
  }
  walk(me, w, dt, ground)
  me.data.jump = false
}

// A flight to the row's `goal` at its `pace`, ended once it is there, then flyer3d's step.
function inAir(me: Row, w: W, dt: number, time: number, k: Record<string, any>) {
  const air = airOf(w)
  if (me.data.goal && flySeek(me, w, me.data.goal, k.arrive, air, me.data.pace)) {
    me.data.goal = null
    if (me.data.until === 0) me.data.until = time
    me.data.arrived = true
  }
  fly(me, w, dt, air)
}

const animalItem: Body = {
  ...walker,
  routes: false,
  stand(me, _w, _time, verb, hold) {
    me.data.goal = null
    me.data.want = [0, 0]
    playVerb(me, verb, hold)
  },
  go(me, w, _time, to, _speed, verb) {
    me.data.face = null
    me.data.goal = [to[0], to[2]]
    me.data.stalled = 0
    me.data.gap = null
    me.data.pace = paceOfVerb(me, w, verb)
    playVerb(me, verb)
    return 0
  },
  tick(me, w, dt, time, k) {
    onGround(me, w, dt, time, k)
    advance(me, w, dt)
  },
}

const birdItem: Body = {
  continuous: false,
  routes: false,
  where: me => me.data.pos,
  facing: me => me.data.yaw,
  stand(me, _w, _time, verb, hold) {
    me.data.goal = null
    me.data.want = me.data.walking ? [0, 0] : [0, 0, 0]
    playVerb(me, verb, hold)
  },
  go(me, w, _time, to, _speed, verb) {
    const walks = me.data.grounded === true && ((def(w, me.kind) as { ground: string[] }).ground).includes(verb)
    if (walks !== me.data.walking) me.data.walking = walks
    me.data.face = null
    me.data.goal = walks ? [to[0], to[2]] : [to[0], to[1], to[2]]
    me.data.want = walks ? [0, 0] : [0, 0, 0]
    me.data.stalled = 0
    me.data.gap = null
    me.data.pace = paceOfVerb(me, w, verb)
    playVerb(me, verb)
    return 0
  },
  moving: me => me.data.goal !== null,
  halt(me, time) { (me.data.walking ? walker : flyer).halt(me, time) },
  face(me, time, yaw) { (me.data.walking ? walker : flyer).face(me, time, yaw) },
  hands() {},
  hold() {},
  tick(me, w, dt, time, k) {
    if (me.data.walking) onGround(me, w, dt, time, k)
    else inAir(me, w, dt, time, k)
    advance(me, w, dt)
  },
}

export const bodies = (): Record<string, Body> => ({ animal, bird, animal_item: animalItem, bird_item: birdItem })
