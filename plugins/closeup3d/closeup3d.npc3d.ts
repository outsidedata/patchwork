// closeup3d's mod for npc3d (`plugins/npc3d/npc3d.sim.ts`, Choosing). A scene that names it in
// `world.npc3d.mods.behaviors: ['closeup3d']` has one behaviour more:
//   attend  `{ clip?, commit: true }`: the NPC stands where it is on `clip`, or on the clip it plays now where the
//           settings give none (a person seated stays seated), until something else is started. It is never chosen
//           (its score is 0): npc3d's `npc` word of closeup3d starts it while a seat uses the NPC, and starts the
//           offer's `leave` key once the use is over. Give it `commit: true`, so a think does not take the NPC from it.
import type { Behavior } from '#plugins/npc3d/npc3d.sim.ts'

export const behaviors = (): Record<string, Behavior> => ({
  attend: {
    score: () => 0,
    start(me, w, set, time, body) {
      body.stand(me, w, time, set.clip ?? me.data.clip)
      me.data.until = 0
    },
  },
})
