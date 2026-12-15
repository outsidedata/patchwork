// bugs3d's mod for npc3d (`addons/scenemanager`'s mods): a swarm's row as an NPC's body, so npc3d's behaviors are the
// swarm's brain. A scene with `world.npc3d.mods: { bodies: ['bugs3d'] }` gives a kind `"body": "swarm"`, its rows
// swarm rows of a kind `world.bugs3d.swarms` names and its species' `flight.toward` `{ "led": {} }`: the swarm goes
// where npc3d sends it and nowhere of its own, and its members follow it on the page's GPU.
//
// `bodies()` → `{ swarm }`, a Body (`npc3d.sim.ts`):
//   where, facing   its row's `pos`, and the yaw of its `head`
//   go(to)          its `aim`, `to`, and its `goal`; perched, it takes off for it at once
//   moving          whether it has a `goal`
//   stand           no goal, and its flight's time up, so it lands on a thing within range on its next step
//   halt            no goal, its `aim` where it is: it circles there, as a bug that flies at its speed and may not
//                   hover does
//   face(yaw)       its `head` turned to `yaw`
//   hands, hold     nothing: a swarm has neither
//   tick            `lead` flies it (`bugs3d.sim.ts`); within its flight's `near` of its goal it has got there and the
//                   NPC's task ends now
// The row gives `goal`, null, beside a swarm row's fields and npc3d's.
import type { Row, W } from '#engine/engine.ts'
import type { Body } from '#plugins/npc3d/npc3d.sim.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'
import { lead, species, type Sheet } from './bugs3d.sim.ts'

const swarm: Body = {
  continuous: false,
  routes: false,
  where: me => me.data.pos,
  facing: me => math.atan2(me.data.head[0], me.data.head[2]),
  stand(me) {
    me.data.goal = null
    if (me.data.state === 'fly') me.data.tired = 0
  },
  go(me, _w, _time, to) {
    me.data.goal = [to[0], to[1], to[2]]
    me.data.aim = [to[0], to[1], to[2]]
    if (me.data.state === 'perch') me.data.rest = 0
    return 0
  },
  moving: me => me.data.goal !== null,
  halt(me) {
    me.data.goal = null
    me.data.aim = [...me.data.pos]
  },
  face(me, _time, yaw) {
    me.data.head = [math.sin(yaw), 0, math.cos(yaw)]
  },
  hands() {},
  hold() {},
  tick(me: Row, w: W, dt: number, time: number) {
    lead(me, w, dt)
    const g = me.data.goal
    if (!g) return
    const sp = species(json(w, w.world.bugs3d.sheet) as Sheet, w.world.bugs3d.sheet, me.data.swarm)
    const p = me.data.pos
    if (math.hypot(g[0] - p[0], g[1] - p[1], g[2] - p[2]) <= sp.flight!.near) {
      me.data.goal = null
      if (me.data.until === 0) me.data.until = time
      me.data.arrived = true
    }
  },
}

export const bodies = () => ({ swarm })
