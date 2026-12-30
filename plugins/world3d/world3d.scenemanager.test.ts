import { describe, expect, it } from 'vitest'
import presets from './world3d.lighting.json' with { type: 'json' }
import { overridden, scene } from './world3d.scenemanager.ts'
import { standardScene, WORLD } from './world3d.fixture.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { warnings } from '#addons/warnings/warnings.addon.ts'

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

describe("a place's LOD3D settings, its solver's", () => {
  const trees = { on: ['land'], rows: { pine: {} }, cell: 10, seed: 1, spacing: 10, density: 0.5, size: [1, 0], item: { shells: 1 } }
  // a scene on terrain3d whose place holds `holds`, its lod3d file, where it has one, at `at`
  const yard = (at: string, holds: string[], settings?: object) => {
    const { scene: s, world } = standardScene(at, { files: { world: { ...WORLD, holds } } })
    delete world.lod3d
    s.plugins.splice(1, 0, 'terrain3d')
    world.loader.assets['yard.lod3d'] = { type: 'json', url: `${at}yard.lod3d.json`, preload: true }
    if (settings) written(`${at}yard.lod3d.json`, JSON.stringify(settings))
    return s
  }

  it("turns lod3d on with the place's settings, and a value the scene gives stands over them", async () => {
    const s = yard('/world3d-scattered/', ['lod3d'], { rings: [300, 1400], budget: 2, layers: { trees }, items: { pine: { kind: 'nature/pine', lod: true } } })
    const bare = await scene(s)
    expect(bare.world!.lod3d).toMatchObject({ rings: [300, 1400], budget: 2, layers: { trees } })
    expect(bare.world!.lod3d.mods).toEqual({ surfaces: ['terrain3d'], seen: ['terrain3d'], behaviors: ['terrain3d', 'instances3d', 'item3d'], hollows: ['world3d'] })
    expect(bare.world!.item3d).toEqual({ items: { pine: { glb: 'yard.pine-glb', file: 'yard.pine-item' } } })
    const order = ['supershader3d', 'item3d', 'instances3d', 'lod3d', 'render3d'].map(p => bare.plugins!.indexOf(p))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(order).not.toContain(-1)

    ;(s.world as Record<string, any>).lod3d = { rings: [60], layers: { trees: { density: 0.1 } } }
    const own = (await scene(s)).world!.lod3d
    expect(own).toMatchObject({ rings: [60], budget: 2, layers: { trees: { ...trees, density: 0.1 } } })
  })

  it('gives a place whose solver has none no lod3d', async () => {
    const done = await scene(yard('/world3d-unscattered/', []))
    expect(done.plugins).not.toContain('lod3d')
    expect(done.world!.lod3d).toEqual({ mods: { hollows: ['world3d'] } })
  })

  it('warns of settings that are not there, and the rest of the scene goes on', async () => {
    const done = await scene(yard('/world3d-lost/', ['lod3d', 'lights3d']))
    expect(done.plugins).not.toContain('lod3d')
    expect(done.plugins).toContain('lights3d')
    expect(warnings().some(w => w.what.includes('yard.lod3d could not be read'))).toBe(true)
  })
})
