// world3d's mod for npc3d (`addons/scenemanager`'s mods). A scene with `world.npc3d.mods: { behaviors: ['world3d'] }`
// has npc3d take its behaviours for the people world3d spawns from the place's crowd file (`world3d.sim.ts`, People).
// A verb plays one of its clips, any of them at random.
//   loiter    parked at the landmark it is at (`at`): faces the landmark's yaw and plays a loiter verb of one of the
//             landmark's activities, its own verbs for the activity in place of the activity's, for seconds rolled
//             within `for`, and is over. A landmark with no loiter verb for it changes nothing: it stands on as it was,
//             for as long. Its score is its `weight`.
//   transfer  goes on to another landmark of the chain it is at, any of them (`going`), along npc3d's route
//             (`world.npc3d.mods.route`, nav3d's) at `speed`, on a transfer verb of its transfer activity
//             (`transfer`). It takes the landmark's transfer activity first when the landmark names one it has verbs
//             for and not the one it does: any of them, when it names several. There it is at the landmark (`at`), and
//             loiters as `loiter` does. It never goes to a landmark another person holds (that person's `going`,
//             where it is going or stands); with all of them held it stays and loiters as `loiter` does. Its score
//             is its `weight`; 0 with no other landmark in its chain, or with no transfer activity yet.
// Its `door` (`world.npc3d.mods.door: 'world3d'`): an NPC at a door the solver named on the place's walk
// (`world3d_door`) waits the seconds `opening` hands back, the door opened where it is shut.
// The animals' own, the same two by their own words, reading the animals file (`animalsOf`) and its dens, never the
// crowd file, so an animal's verbs and a person's never meet:
//   den       `loiter`'s, at the den it is at.
//   prowl     `transfer`'s, to another den of its chain, on a transfer activity of the den picked afresh each time, on one of its own clips of the verb (its row's `clips`), at
//             no speed of its own: animal3d's bodies go at the clip's pace.
import { pick, roll, travel, type Behavior, type Body } from '#plugins/npc3d/npc3d.sim.ts'
import type { Row, W } from '#engine/engine.ts'
import { defsOf } from '#plugins/loader/loader.sim.ts'
import { opening, activitiesAt, activitiesOfDen, animalsOf, crowdOf, verbsOf } from './world3d.sim.ts'

// The landmarks of the chain `me` is at, but the one it is at.
const onward = (me: Row): string[] => (me.data.chains as string[][]).find(c => c.includes(me.data.at))!.filter(l => l !== me.data.at)

// The landmarks of `onward(me)` no other person holds: a person holds the landmark in its `going`, the one it is
// going to or, there, the one it is at. A person is a row of a kind whose definition has a behaviour that runs
// `transfer` (its key, or its `as`).
function free(me: Row, w: W): string[] {
  const defs = defsOf(w)
  const kinds = Object.keys(defs).filter(k => Object.entries(defs[k].behaviors ?? {}).some(([key, set]: [string, any]) => (set?.as ?? key) === 'transfer'))
  const held = new Set<string>()
  for (const kind of kinds) for (const r of w.all(kind)) if (r.id !== me.id) held.add(r.data.going)
  return onward(me).filter(l => !held.has(l))
}

// The transfer activity `me` does on leaving where it is: the landmark's, when it names one `me` has verbs for and
// not the one it does; else the one it does ('' for none).
function transferFrom(me: Row, w: W): string {
  const named = activitiesAt(crowdOf(w), me.data.at, me.data.activities, 'transfer')
  return !named.length || named.includes(me.data.transfer) ? me.data.transfer : pick(w, named)
}

// `me` parked at its landmark: faces its way and plays a loiter verb of it, for seconds rolled within `for`.
function loiter(me: Row, w: W, time: number, body: Body, span: number[]) {
  const crowd = crowdOf(w)
  const own = me.data.activities
  const verbs = activitiesAt(crowd, me.data.at, own, 'loiter').flatMap(a => verbsOf(crowd, a, own, 'loiter'))
  if (verbs.length) {
    body.stand(me, w, time, pick(w, pick(w, verbs).clips))
    body.face(me, time, crowd.landmarks[me.data.at].yaw)
  }
  me.data.until = time + roll(w, span)
}

// The transfer activity `me` does leaving the den it is at, any of the den's at random each time it leaves (a bird's den
// has it fly off or walk off), '' with none; and parked at it, as `loiter` is, of the animals file.
function denTransfer(me: Row, w: W): string {
  const named = activitiesOfDen(animalsOf(w), me.data.at, me.data.activities, 'transfer')
  return named.length ? pick(w, named) : ''
}
function denLoiter(me: Row, w: W, time: number, body: Body, span: number[]) {
  const animals = animalsOf(w)
  const own = me.data.activities
  const verbs = activitiesOfDen(animals, me.data.at, own, 'loiter').flatMap(a => verbsOf(animals, a, own, 'loiter'))
  if (verbs.length) {
    body.stand(me, w, time, pick(w, me.data.clips[pick(w, verbs).id] as string[]))
    body.face(me, time, animals.landmarks[me.data.at].yaw)
  }
  me.data.until = time + roll(w, span)
}

export function behaviors(): Record<string, Behavior> {
  const parked: Behavior = {
    score: (_me, _w, set) => set.weight,
    start(me, w, set, time, body) {
      loiter(me, w, time, body, set.for)
    },
  }
  const transfer: Behavior = {
    score: (me, w, set) => (onward(me).length && transferFrom(me, w) ? set.weight : 0),
    start(me, w, set, time, body) {
      const open = free(me, w)
      if (!open.length) return loiter(me, w, time, body, set.for)
      const crowd = crowdOf(w)
      me.data.transfer = transferFrom(me, w)
      me.data.going = pick(w, open)
      const verb = pick(w, verbsOf(crowd, me.data.transfer, me.data.activities, 'transfer'))
      me.data.until = travel(me, w, time, body, crowd.landmarks[me.data.going].at, set.speed, pick(w, verb.clips))
    },
    arrive(me, w, set, time, body) {
      me.data.at = me.data.going
      loiter(me, w, time, body, set.for)
    },
  }
  const den: Behavior = {
    score: (_me, _w, set) => set.weight,
    start(me, w, set, time, body) {
      denLoiter(me, w, time, body, set.for)
    },
  }
  const prowl: Behavior = {
    score: (me, w, set) => (onward(me).length && denTransfer(me, w) ? set.weight : 0),
    start(me, w, _set, time, body) {
      const animals = animalsOf(w)
      me.data.transfer = denTransfer(me, w)
      me.data.going = pick(w, onward(me))
      const verb = pick(w, verbsOf(animals, me.data.transfer, me.data.activities, 'transfer'))
      // no speed: an animal's body goes at the pace of the clip (animal3d's bodies)
      me.data.until = travel(me, w, time, body, animals.landmarks[me.data.going].at, 0, pick(w, me.data.clips[verb.id] as string[]))
    },
    arrive(me, w, set, time, body) {
      me.data.at = me.data.going
      denLoiter(me, w, time, body, set.for)
    },
  }
  return { loiter: parked, transfer, den, prowl }
}

export const door = (w: W, _me: Row, name: string): number => opening(w, name)
