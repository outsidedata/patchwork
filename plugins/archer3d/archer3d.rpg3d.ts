// archer3d's mod for rpg3d (`addons/scenemanager`'s mods), the server's. A scene whose classes file gives a class a `bow`
// (`plugins/rpg3d/rpg3d.classes.ts`) names archer3d in `world.rpg3d.mods` for each of these, and rpg3d's hero shoots that bow
// by them (`rpg3d.hero.ts`, Bows). Each is archer3d's own function, handed the hero's row (`archer3d.sim.ts`):
//   nock(me, held)    `pull`: the draw held or let go
//   lower(me, w)      `drop`: the draw let go of with nothing shot
//   sling(me, w)      `stow`: the bow taken out
//   draw(me, w, dt)   `run`: one step of the bow
export { drop as lower, pull as nock, run as draw, stow as sling } from './archer3d.sim.ts'
