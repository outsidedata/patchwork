// The rocket's readings on the panel games/flight's rockets scene gives them, for a rocket climbing.
import { expect, test } from 'vitest'
import scene from '#games/flight/rockets.scene.json' with { type: 'json' }
import { behaviors } from './rocket3d.ui.ts'

test('the scene\'s panel shows the throttle and the climb of the rocket the seat holds', () => {
  const shown: Record<string, { text: string; position: { set(x: number, y: number): void } }> = {}
  const ui = {
    PIXI: { Text: class { text = ''; position = { set() {} } } }, style: () => ({}),
    show: (_: string, key: string, make: () => any) => (shown[key] ??= make()),
  }
  const data = { type: 'MK1', throttle: 0.7, vel: [0, 12.34, 0] }
  const plugins = { wire: { rows: [{ id: 1, kind: 'player', data: { mine: true, held: { kind: 'rocket', id: 2 } } }, { id: 2, kind: 'rocket', data }] } }
  behaviors().readouts(scene.world.ui.panels.hud.readouts, { panel: 'hud', ui, plugins } as any)
  expect(Object.values(shown).map(t => t.text)).toEqual(['THR 70%', 'VS +12.3'])
})
