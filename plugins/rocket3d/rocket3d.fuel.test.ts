// The rocket's fuel panel, from the one line games/flight's rockets scene gives, by a pen that keeps what it is told to write.
import { afterEach, expect, test, vi } from 'vitest'
import scene from '#games/flight/rockets.scene.json' with { type: 'json' }
import { fuelPanel } from './rocket3d.fuel.ts'
import { ready, type Flying, type Rockets } from './rocket3d.sim.ts'

afterEach(() => { vi.unstubAllGlobals() })
test('the scene\'s line draws what is left of each fuel the rocket the seat holds carries, and without it there is no panel', () => {
  let texts: string[] = []
  const g = new Proxy({} as Record<string, unknown>, { get: (t, k: string) => (k === 'fillText' ? (text: string) => texts.push(text) : t[k] ?? (() => {})) })
  const remove = vi.fn()
  vi.stubGlobal('document', { createElement: () => ({ style: {}, getContext: () => g, remove }) })
  vi.stubGlobal('devicePixelRatio', 1)
  const R = structuredClone(scene.world.rocket3d) as Rockets, data = {} as Flying
  const plugins: any = {
    render3d: { canvas: { after() {} } },
    wire: { rows: [{ id: 1, kind: 'player', data: { mine: true, held: { kind: 'rocket', id: 2 } } }, { id: 2, kind: 'rocket', data }], scene: { world: { rocket3d: R }, prefabs: { engine: { width: 1280, height: 720 } } } },
  }
  const me = fuelPanel(), drawn = () => { texts = []; me.draw(plugins); return texts }
  const stand = (type: string) => ready(data, R, type, [0, 0], 0, () => 0)
  stand('MK2-B2')
  expect(drawn()).toEqual(['LIQUID 100%', 'SOLID 100%'])
  data.fuel = { liquid: data.fuel.liquid / 2, solid: [0, 0] }
  expect(drawn()).toEqual(['LIQUID 50%', 'SOLID 0%'])
  stand('MK1')
  expect(drawn()).toEqual(['LIQUID 100%'])
  stand('MK-S')
  expect(drawn()).toEqual(['SOLID 100%'])
  R.fuel = undefined
  expect(drawn()).toEqual([])
  expect(remove).toHaveBeenCalled()
})
