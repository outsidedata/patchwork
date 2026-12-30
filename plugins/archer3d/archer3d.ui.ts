// archer3d's mod of the ui: what the player sees of the bow the seat's own row holds. It delivers the ui its word, so a
// panel of `world.ui` that gives it is drawn as it: a scene names it in `world.ui.mods.behaviors: ['archer3d']` and
// lists `archer3d` before `ui` in its `plugins` (the ui checks).
//
//   draw  `{ colour, width, length, open, shut }`, pixels: four ticks round the panel's middle, each `length` long and
//         `width` wide, standing off it `open` until the bow is drawn and closing to `shut` as it goes through its draws
//         (`drawnTo`), so they stand still once the last is reached. The panel gives a `size`. None while the bow is
//         away.
import type { Plugins } from '#engine/browser.ts'
import { possessed } from '#plugins/player/player.plugin.ts'
import type { Behaviors, Ui } from '#plugins/ui/ui.plugin.ts'
import { bowOf, drawnTo } from './archer3d.sim.ts'

type Look = { colour: number; width: number; length: number; open: number; shut: number }

export const behaviors = (): Behaviors => ({
  draw(look: Look, { panel, ui, plugins }: { panel: string; ui: Ui; plugins: Plugins }) {
    const b = possessed(plugins.wire.rows)?.data.bow
    if (typeof b?.state !== 'string' || b.state === 'away') return
    const box = ui.panel(panel).boundsArea
    if (!box) throw new Error(`archer3d: the draw on the panel ${panel} is drawn round its middle, and the panel gives no size`)
    const cx = box.width / 2, cy = box.height / 2, w = look.width, l = look.length
    const off = look.open + (look.shut - look.open) * drawnTo(bowOf(plugins.wire, b.name), b)
    const ticks = ui.show(panel, 'ticks', () => new ui.PIXI.Graphics())
    ticks.clear()
      .rect(cx - w / 2, cy - off - l, w, l).rect(cx - w / 2, cy + off, w, l)
      .rect(cx - off - l, cy - w / 2, l, w).rect(cx + off, cy - w / 2, l, w)
      .fill({ color: look.colour })
  },
})
