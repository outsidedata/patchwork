import { describe, expect, it } from 'vitest'
import presets from './world3d.lighting.json' with { type: 'json' }
import { overridden } from './world3d.scenemanager.ts'

const tavern = () => ({
  plugins: ['skydome3d', 'particle3d', 'world3d', 'shadow3d', 'render3d', 'lights3d'],
  world: {
    world3d: { place: 'tavern', lightingOverrides: undefined as unknown },
    skydome3d: { off: ['stars'], shadow: { map: 2048 } },
    lights3d: { grid: [16, 9], slices: 24, shadows: { atlas: 4096, tile: 512 } },
    shadow3d: { map: 2048 },
  },
  prefabs: { engine: { dt: 1 / 60 } },
})

describe('world3d lighting overrides', () => {
  it('leaves a scene that names none as it is', () => {
    const s = tavern()
    delete (s.world.world3d as Record<string, unknown>).lightingOverrides
    expect(overridden(s)).toBe(s)
  })

  it('does every built-in preset, taking out what it says and leaving the rest', () => {
    for (const [name, p] of Object.entries(presets) as [string, any][]) {
      const s = tavern()
      s.world.world3d.lightingOverrides = name
      const before = structuredClone(s)
      const done = overridden(s)
      expect(s).toEqual(before)
      const out = Object.keys(p.plugins ?? {})
      for (const q of out) {
        expect(done.plugins).not.toContain(q)
        expect(done.world![q]).toBeUndefined()
      }
      expect(done.plugins).toEqual(before.plugins.filter(q => !out.includes(q)))
      expect(done.world!.world3d.lit).toEqual({ preset: name, out, place: p.place ?? {} })
      if (p.world?.lights3d?.shadows === null && !out.includes('lights3d')) expect(done.world!.lights3d).toEqual({ grid: [16, 9], slices: 24 })
      if (p.world?.skydome3d?.off) expect(done.world!.skydome3d).toEqual({ off: p.world.skydome3d.off, shadow: { map: 2048 } })
      if (!p.world?.skydome3d) expect(done.world!.skydome3d).toEqual(before.world.skydome3d)
    }
  })

  it("lays the scene's own keys over the preset, and its own presets beside world3d's", () => {
    const s = tavern() as any
    s.world.world3d.lightingPresets = { tiny: { world: { lights3d: { shadows: { atlas: 1024 } } } } }
    s.world.world3d.lightingOverrides = { preset: 'tiny', place: { lamps: { casters: 1 } } }
    const done = overridden(s)
    expect(done.world!.lights3d.shadows).toEqual({ atlas: 1024, tile: 512 })
    expect(done.world!.world3d.lit).toEqual({ preset: 'tiny', out: [], place: { lamps: { casters: 1 } } })
  })
})
