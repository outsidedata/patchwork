// What rpg3d takes from other plugins, each through a mod the scene names in `world.rpg3d.mods`, never an import:
//   play        anim's: a clip played on a mob's row (`anim.rpg3d.ts`)
//   rigBody     anim's: a kind's rig and body name, for the frame a mob's blow lands on
//   strike      hitscan3d's: a body struck by a blow, its `hit` act handed the `Struck` (`hitscan3d.rpg3d.ts`)
//   hittable    hitscan3d's: every body a blow may strike now
//   press, drive, activityOf, motionOf, clipOf, playKind, rigOf
//               motion3d's: the hero's moves pressed and driven, and what plays (`motion3d.rpg3d.ts`)
//   nearest, relative
//               kinematics3d's: the ground under a point, and the stick turned by the look (`kinematics3d.rpg3d.ts`)
//   graph       nav3d's: a place's graph, for the start (`nav3d.rpg3d.ts`)
//   swung       a `touch` ability landed by what the swing meets: melee3d's (`melee3d.rpg3d.ts`), or, where the bodies it lands
//               on are frozen, shoved and bent too, fight3d's (`fight3d.rpg3d.ts`). A scene with no `touch` ability names none
//   wound, freeze, shoved, settle
//               fight3d's: a mob a swing lands on frozen, shoved, bent and knocked down. A scene that names none has its
//               mobs do none of it (`brawls`)
//   cast, channel, uncast
//               spell3d's: a spell cast, one step of it, and it let go of (`spell3d.rpg3d.ts`). A scene with no ability delivered by a
//               `spell` names none
//   arm, run, pull, reload, carry, fed
//               guns3d's: the gun a class holds armed, stepped, its trigger pulled, reloaded, carried, and whether a
//               round is there to fire (`guns3d.rpg3d.ts`). A scene whose classes hold no gun names none
//   nock, lower, sling, draw
//               archer3d's: the bow a class shoots drawn or let go, let down, taken out, and stepped (`archer3d.rpg3d.ts`)
//   loose       volley3d's: its arrow flown (`volley3d.rpg3d.ts`). A scene whose classes shoot no bow names none of these
//   use, leave, busy, using, closeup
//               closeup3d's: the hero walking up to a speaker and using it (`closeup3d.rpg3d.ts`)
// A function the scene names no plugin for throws the first time it is asked for, naming the key.
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'

export function take<F extends (...args: any[]) => any>(world: Record<string, any>, name: string): F {
  const f = mod<F>(world, 'rpg3d', name)
  if (!f) throw new Error(`rpg3d takes ${name} from a plugin, and world.rpg3d.mods.${name} names none`)
  return f
}

// Whether the scene's mobs are struck by fight3d's blows: it names the plugin that wounds them.
export const brawls = (world: Record<string, any>): boolean => world.rpg3d.mods.wound !== undefined
