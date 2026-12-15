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
//   fire        volley3d's: a bolt fired (`volley3d.rpg3d.ts`)
// A function the scene names no plugin for throws the first time it is asked for, naming the key.
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'

export function take<F extends (...args: any[]) => any>(world: Record<string, any>, name: string): F {
  const f = mod<F>(world, 'rpg3d', name)
  if (!f) throw new Error(`rpg3d takes ${name} from a plugin, and world.rpg3d.mods.${name} names none`)
  return f
}
