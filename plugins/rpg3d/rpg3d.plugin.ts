// rpg3d's page half (`rpg3d.sim.ts` is the plugin, its header the whole of it), what shipped loads with `rpg3d` in
// `world.shipped.plugins`, so its mods (`rpg3d.npc3d.ts`, `rpg3d.hitscan3d.ts`, `rpg3d.kinematics3d.ts`) are found by
// its name. It draws three things, each its own file, every frame in the order here:
//   the cues     `rpg3d.cues.ts`: every tag a row's `gas` carries drawn as its particle3d effect
//   the hud      `rpg3d.hud.ts`: the seat's own row, its bars, bag, gear, quests, talk, shop, forge and enchanter
//   the lineup   `rpg3d.lineup.ts`: the classes to pick from, while the seat has none
// Listed before particle3d, which draws the cues' effects after it.
import type { Plugins } from '#engine/browser.ts'
import { cues } from './rpg3d.cues.ts'
import { hud } from './rpg3d.hud.ts'
import { lineup } from './rpg3d.lineup.ts'

type Part = { tick?: (p: Plugins) => void; afterTick?: (p: Plugins) => void; close?: () => void }

export function rpg3d() {
  const parts: Part[] = [cues(), hud(), lineup()]
  return {
    tick(p: Plugins) { for (const part of parts) part.tick?.(p) },
    afterTick(p: Plugins) { for (const part of parts) part.afterTick?.(p) },
    close() { for (const part of parts) part.close?.() },
  }
}
