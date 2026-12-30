// spell3d's mod for rpg3d (`addons/scenemanager`'s mods), the server's. A scene whose gas3d file delivers an ability by a
// `spell` names spell3d in `world.rpg3d.mods` for each of these, and rpg3d's hero casts by them (`rpg3d.hero.ts`, Blows):
//   cast(me, w, name, more)  spell3d's own: the spell's key pressed, and the cast begun where it plays
//   channel(me, w, dt)       spell3d's `run`: one step of the spell under way
//   uncast(me)               spell3d's `drop`: the spell under way let go of
export { cast, drop as uncast, run as channel } from './spell3d.sim.ts'
