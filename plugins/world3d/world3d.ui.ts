// world3d's mod of the ui: what a player is shown of the interactive thing they are offered (`world3d.interactions.ts`,
// `offered`) as the seat's own body stands (the row its `player` row holds, `holding`, or else the `player` row itself, at
// its `pos` facing its `yaw`). It delivers the
// ui one word, so a panel of `world.ui` that gives it is drawn as it: a scene names it in
// `world.ui.mods.behaviors: ['world3d']` and lists `world3d` before `ui` in its `plugins`.
//
//   interaction  `{ style, key? }`: the word of the offered thing's present state (its interactions file's
//                `states.<state>.word`, what using it will do: "Open"), in the ui's style `style`, after `key` and a
//                space where the scene gives one ("E Open"), its foot's middle pinned over the point the thing is used
//                from. A seat offered nothing is shown nothing, and a link's target (the place's nav file's links,
//                `linksOf`) is never offered. Every word and number is the scene's and the place's.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { holding, possessed } from '#plugins/player/player.plugin.ts'
import type { Behaviors, Ui } from '../ui/ui.plugin.ts'
import { entry } from './world3d.sim.ts'
import { linksOf, offered, type Held, type Interactions } from './world3d.interactions.ts'

type Interaction = { style: string; key?: string }
type Made = { panel: string; ui: Ui; plugins: Plugins }

export const behaviors = (): Behaviors => ({
  interaction(look: Interaction, { panel, ui, plugins }: Made) {
    const world = plugins.wire.scene.world ?? {}
    const name = entry(world, 'interactions')
    const me = (holding(plugins.wire.rows) ?? possessed(plugins.wire.rows)) as Row | undefined
    const things = plugins.wire.rows.find((r: Row) => r.kind === 'world3d')?.data.things as Record<string, Held> | undefined
    if (!me?.data.pos || !things) return
    const file = json(plugins.wire, name) as Interactions
    const links = linksOf((json(plugins.wire, entry(world, 'nav')) as { places: { data?: Record<string, any> }[] }).places)
    const found = offered(file.things, links, me.data.pos as number[], (me.data.yaw as number | undefined) ?? 0)
    if (!found) return
    const thing = file.things[found]
    const word = thing.states[things[found].state].word
    const { PIXI } = ui
    const t = ui.show(panel, 'interaction', () => {
      const made = new PIXI.Text({ text: '', style: ui.style(look.style) })
      made.anchor.set(0.5, 1)
      return made
    }) as InstanceType<typeof PIXI.Text>
    t.text = look.key ? `${look.key} ${word}` : word
    ui.pin(t, thing.at)
  },
})
