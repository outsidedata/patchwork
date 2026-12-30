// closeup3d's mod for rpg3d (`plugins/rpg3d/rpg3d.mods.ts`): the hero is closeup3d's seat, and a scene names closeup3d
// in `world.rpg3d.mods` for each of these (`closeup3d.sim.ts`, A rule calls):
//   use      the hero's talk key: the nearest speaker in reach used
//   leave    the use over: the talk key again, the talk and its service both closed, or the hero dead
//   busy     true from the use until the camera has eased back: the hero stands and its camera is left alone
//   using    the id of the speaker in use, until the use starts easing out
//   closeup  closeup3d's `step`, once a step on the hero's row
export { busy, leave, step as closeup, use, using } from './closeup3d.sim.ts'
