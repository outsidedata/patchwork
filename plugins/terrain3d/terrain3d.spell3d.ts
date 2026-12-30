// terrain3d's mod for spell3d (`world.spell3d.mods.ground: 'terrain3d'`), the page's: `ground(plugins)` is the ground a spell's
// effect falls to where it lands, terrain3d's live one, or undefined before it is made.
import type { Plugins } from '#engine/browser.ts'

export const ground = (plugins: Plugins): { height(x: number, z: number): number } | undefined => plugins.terrain3d.ground
