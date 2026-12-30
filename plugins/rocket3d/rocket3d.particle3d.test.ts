// rocket3d's exhaust: the sources it hands particle3d for games/flight's MK2 standing on the ground, and its effects file read
// by particle3d's own check.
import { expect, test } from 'vitest'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Plugins } from '#engine/browser.ts'
import { check, type Effects } from '#plugins/particle3d/particle3d.plugin.ts'
import scene from '#games/flight/rockets.scene.json' with { type: 'json' }
import file from './rocket3d.effects.json' with { type: 'json' }
import { sources } from './rocket3d.particle3d.ts'
import { launch, ready, type Flying, type Rockets } from './rocket3d.sim.ts'

const R = scene.world.rocket3d as Rockets
const thrown = (over: Partial<Flying>, lit = true, type = 'MK2') => {
  const data = {} as Flying
  ready(data, R, type, [0, 0], 0, () => 2)
  if (lit) launch(data)
  return sources({ wire: { n: 1, scene: { world: { rocket3d: R } }, rows: [{ id: 7, kind: 'rocket', data: { ...data, ...over } }] } } as unknown as Plugins)
}

test('MK2 throws an exhaust from the mouth of each of its four engines, by the throttle once it is launched', () => {
  const list = thrown({ throttle: 0.7 })
  expect(list).toHaveLength(4)
  for (const s of list) {
    expect(s.at[1]).toBeCloseTo(2, 5) // it stands on its bells, on ground 2 m up
    expect(s.dir![1]).toBeCloseTo(-1, 5)
    expect(s).toMatchObject({ effect: 'rocket3d/exhaust', floor: 2, drivers: { throttle: 0.7, speed: 0, bell: 3 } })
  }
  for (const s of thrown({ throttle: 0.7 }, false)) expect(s.drivers.throttle).toBe(0)
})

test('MK2-B2\'s boosters throw theirs with the throttle down, until they are empty', () => {
  const open = (over: Partial<Flying>) => thrown(over, true, 'MK2-B2').map(s => s.drivers.throttle)
  expect(open({ throttle: 0 })).toEqual([0, 0, 0, 0, 1, 1])
  expect(open({ throttle: 0.5, fuel: { liquid: 1000, solid: [0, 0] } })).toEqual([0.5, 0.5, 0.5, 0.5, 0, 0])
})

test('with the stick pushed the exhaust leaves the way the nozzles point', () => {
  for (const s of thrown({ throttle: 1, steer: [0, 1, 0] })) expect(s.dir![0]).toBeGreaterThan(0.1)
})

test('particle3d takes the effects file as the scene names it', async () => {
  const at = scene.world.particle3d
  await prepare({} as never, [], { particle3d: at } as never)
  check({ cap: 100, ...file } as unknown as Effects, at, {}, { particle3d: at })
})
