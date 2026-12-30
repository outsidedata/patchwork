// guns3d's mod of the ui: what a player reads of the gun the seat's own row holds (its `player` row, `possessed`), or,
// where that row holds a row of another kind (core's hold functions, `holding`), the gun of the row it holds. It
// delivers the ui its words, so a panel of `world.ui` that gives one is drawn as it: a scene names it in
// `world.ui.mods.behaviors: ['guns3d']` and lists `guns3d` before `ui` in its `plugins` (the ui checks). Every place
// and size is in the panel's own pixels; a style is one of the ui's `styles`.
//
//   ammo     `{ rounds: { style, at }, mode: { style, at } }`: the rounds the gun holds (its feed word's `count`) and
//            the trigger's mode, each a line in its style, its middle at its `at`.
//   rounds   `{ style, at }`: the rounds the gun holds alone, a line in its style, its middle at its `at`.
//   reticle  `{ colour, width, length, gap, per }`: four ticks round the panel's middle, each `length` long and
//            `width` wide, standing off it `gap` and `per` more for each degree across the cone the gun's spread
//            throws in now (every spread word's `degrees` together), so it widens as a burst blooms and closes as it
//            settles. For a gun with sights it fades as the holder goes down them (1 less the gun's `sighted`), since
//            down the sights the gun's own sights are the reticle.
//   marker   `{ colour, width, size, seconds }`: a cross over the middle, each arm `size` long and `width` wide,
//            while the gun's last round met a body no more than `seconds` ago.
//   scope    `{ colour, radius, cover, edge, line, gap }`: the scope's view while it is on, faded in by the gun's
//            `scoped`: `cover` pixels each way from the middle in `colour` but a circle of `radius`, an `edge` pixels wide
//            dark rim inside it, and a cross of `line` pixels wide through the middle, each arm from the rim to
//            `gap` from the middle. A gun that switches no view shows none. The reticle fades out as it fades in.
// The reticle, the marker and the scope are drawn round the panel's middle, so their panel gives a `size`; one with none throws.
// A seat whose row holds no gun shows none of them. Every number is the scene's.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { holding, possessed } from '#plugins/player/player.plugin.ts'
import type { Behaviors, Ui } from '../ui/ui.plugin.ts'
import { reading, type Fired } from './guns3d.sim.ts'

type Line = { style: string; at: [number, number] }
type Ammo = { rounds: Line; mode: Line }
type Reticle = { colour: number; width: number; length: number; gap: number; per: number }
type Marker = { colour: number; width: number; size: number; seconds: number }
type Scope = { colour: number; radius: number; cover: number; edge: number; line: number; gap: number }
type Made = { panel: string; ui: Ui; plugins: Plugins }

// The middle of a panel, which a word drawn round its middle needs the `size` of.
function middle(ui: Ui, panel: string, word: string): [number, number] {
  const box = ui.panel(panel).boundsArea
  if (!box) throw new Error(`guns3d: the ${word} on the panel ${panel} is drawn round its middle, and the panel gives no size`)
  return [box.width / 2, box.height / 2]
}

// The seat's own row and its gun, once guns3d has armed it.
function held(plugins: Plugins): Row | undefined {
  const me = (holding(plugins.wire.rows) ?? possessed(plugins.wire.rows)) as Row | undefined
  return me?.data.gun?.mode !== undefined ? me : undefined
}

export const behaviors = (): Behaviors => ({
  ammo(look: Ammo, { panel, ui, plugins }: Made) {
    const me = held(plugins)
    if (!me) return
    const g = me.data.gun
    const { PIXI } = ui
    const rounds = ui.show(panel, 'rounds', () => new PIXI.Text({ text: '', style: ui.style(look.rounds.style), anchor: 0.5 }))
    rounds.text = String(reading(plugins.wire, g).count)
    rounds.position.set(look.rounds.at[0], look.rounds.at[1])
    const mode = ui.show(panel, 'mode', () => new PIXI.Text({ text: '', style: ui.style(look.mode.style), anchor: 0.5 }))
    mode.text = String(g.mode)
    mode.position.set(look.mode.at[0], look.mode.at[1])
  },
  rounds(look: Line, { panel, ui, plugins }: Made) {
    const me = held(plugins)
    if (!me) return
    const rounds = ui.show(panel, 'rounds', () => new ui.PIXI.Text({ text: '', style: ui.style(look.style), anchor: 0.5 }))
    rounds.text = String(reading(plugins.wire, me.data.gun).count)
    rounds.position.set(look.at[0], look.at[1])
  },
  reticle(look: Reticle, { panel, ui, plugins }: Made) {
    const me = held(plugins)
    if (!me) return
    const off = look.gap + look.per * reading(plugins.wire, me.data.gun).degrees
    const [cx, cy] = middle(ui, panel, 'reticle')
    const ticks = ui.show(panel, 'ticks', () => new ui.PIXI.Graphics())
    ticks.clear()
    const g = me.data.gun
    ticks.alpha = (typeof g.sighted === 'number' ? 1 - g.sighted : 1) * (typeof g.scoped === 'number' ? 1 - g.scoped : 1)
    const w = look.width, l = look.length
    ticks.rect(cx - w / 2, cy - off - l, w, l).rect(cx - w / 2, cy + off, w, l).rect(cx - off - l, cy - w / 2, l, w).rect(cx + off, cy - w / 2, l, w).fill({ color: look.colour })
  },
  marker(look: Marker, { panel, ui, plugins }: Made) {
    const me = held(plugins)
    if (!me) return
    const fired = me.data.gun.fired as Fired[]
    const last = fired[fired.length - 1]
    if (!last || last.what !== 'body' || last.age > look.seconds) return
    const [cx, cy] = middle(ui, panel, 'marker')
    const cross = ui.show(panel, 'cross', () => new ui.PIXI.Graphics())
    const h = look.size / Math.SQRT2
    cross.clear()
      .moveTo(cx - h, cy - h).lineTo(cx - h / 3, cy - h / 3).moveTo(cx + h, cy - h).lineTo(cx + h / 3, cy - h / 3)
      .moveTo(cx - h, cy + h).lineTo(cx - h / 3, cy + h / 3).moveTo(cx + h, cy + h).lineTo(cx + h / 3, cy + h / 3)
      .stroke({ color: look.colour, width: look.width })
  },
  scope(look: Scope, { panel, ui, plugins }: Made) {
    const me = held(plugins)
    if (!me) return
    const k = me.data.gun.scoped
    if (typeof k !== 'number' || !(k > 0)) return
    const [cx, cy] = middle(ui, panel, 'scope')
    const r = look.radius, far = look.cover
    const view = ui.show(panel, 'view', () => new ui.PIXI.Graphics())
    view.alpha = k
    view.clear()
      .rect(cx - far, cy - far, far * 2, far * 2).fill({ color: look.colour })
      .circle(cx, cy, r).cut()
      .circle(cx, cy, r - look.edge / 2).stroke({ color: look.colour, width: look.edge, alpha: 0.6 })
      .moveTo(cx - r, cy).lineTo(cx - look.gap, cy).moveTo(cx + look.gap, cy).lineTo(cx + r, cy)
      .moveTo(cx, cy - r).lineTo(cx, cy - look.gap).moveTo(cx, cy + look.gap).lineTo(cx, cy + r)
      .stroke({ color: look.colour, width: look.line })
  },
})
