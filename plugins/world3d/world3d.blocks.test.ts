// Every block of world3d.scene.json that turns gpgpu3d on gives it every number it requires, so a place
// holding that block (a baked place with hair) starts without a game adding anything.
import { expect, test } from 'vitest'
import blocks from './world3d.scene.json' with { type: 'json' }
import { check } from '#plugins/gpgpu3d/gpgpu3d.sim.ts'

test.each(Object.entries(blocks as Record<string, any>).filter(([, b]) => b.world?.gpgpu3d))('block %s gives gpgpu3d all it requires', (_, b) => {
  expect(() => check(b.world)).not.toThrow()
})
