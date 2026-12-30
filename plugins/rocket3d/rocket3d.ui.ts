// rocket3d's mod of the ui: a rocket's readings. It delivers the ui one word, `readouts`: a scene names it in
// `world.ui.mods.behaviors: ['rocket3d']`, lists `rocket3d` before `ui` in its `plugins`, and gives the word to a panel of
// `world.ui`. It reads the rocket the page's own seat holds.
//
//   readouts   `lines: { left, right }`, each a list of lines in `style`, one of the ui's `styles`, one every `line` pixels of
//              the panel down from `left` and from `right`. A line is words with readings in braces, `"THR {throttle}%"`:
//                `throttle`, the lever, %; `climb`, m/s up
import type * as PIXI from 'pixi.js'
import { holding } from '#plugins/player/player.plugin.ts'
import type { Behaviors, Ui } from '../ui/ui.plugin.ts'
import type { Plugins } from '#engine/browser.ts'
import type { Flying } from './rocket3d.sim.ts'

type At = [number, number]
export type Readouts = { style: string; line: number; left: At; right: At; lines: { left: string[]; right: string[] } }

export const behaviors = (): Behaviors => ({
  readouts(k: Readouts, { panel, ui, plugins }: { panel: string; ui: Ui; plugins: Plugins }) {
    const row = holding(plugins.wire.rows)
    if (!row) return
    const p = row.data as Flying, up = p.vel[1]
    const has: Record<string, string> = { throttle: String(Math.round(p.throttle * 100)), climb: `${up >= 0 ? '+' : '−'}${Math.abs(up).toFixed(1)}` }
    for (const side of ['left', 'right'] as const) {
      k.lines[side].forEach((line, i) => {
        const t = ui.show(panel, `${side} ${i}`, () => new ui.PIXI.Text({ style: ui.style(k.style) })) as PIXI.Text
        t.text = line.replace(/\{(\w+)\}/g, (_, name: string) => has[name])
        t.position.set(k[side][0], k[side][1] + i * k.line)
      })
    }
  },
})
