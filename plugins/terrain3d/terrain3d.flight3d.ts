// terrain3d's mod for flight3d (`addons/scenemanager`'s mods). A scene with
// `world.flight3d.mods: { ground: 'terrain3d' }` gives flight3d this `ground`.
//
// `ground(w, x, z)` is the land's height under a world x, z: terrain3d's heightAt, the water's
// surface where the field floods, so a plane that flies into the sea has hit it.
//
// `land(plugins)`, named beside it as `land: 'terrain3d'`, is the land as this page has it, terrain3d's browser half's
// `ground`, whose `height` is that same height: what flight3d's instruments read the height over the ground from.
// Undefined until the field has come down.
import type { W } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import { heightAt } from './terrain3d.sim.ts'

export const ground = (w: W, x: number, z: number): number => heightAt(w, x, z)
export const land = (plugins: Plugins): { height(x: number, z: number): number } | undefined => plugins.terrain3d.ground
