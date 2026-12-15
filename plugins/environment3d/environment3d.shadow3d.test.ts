// environment3d's `sun` mod for shadow3d: the sun light it built, its shadow and all. The test builds
// environment3d on a render3d with no canvas and asks the mod, and loads a scene that names it.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene } from '#engine/engine.ts'
import { load, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { render3d } from '#plugins/render3d/render3d.plugin.ts'
import { environment3d } from './environment3d.plugin.ts'
import { sun } from './environment3d.shadow3d.ts'

const SUN = { at: [5, 10, 4], color: '#ffeedd', power: 2, shadow: { map: 1024, half: 20, near: 1, far: 100, distance: 50, bias: -0.0001, normalBias: 0.02 } }
const built = (prefab: any) => {
  const plugins = { wire: { scene: { prefabs: { engine: { width: 800, height: 600 }, environment3d: prefab } }, rows: [] }, render3d: render3d() } as any
  plugins.environment3d = environment3d()
  return plugins
}

test('before its first tick there is no sun; after it, the sun light it built, casting', () => {
  const plugins = built({ sun: SUN })
  expect(sun(plugins)).toBeUndefined()
  plugins.environment3d.tick(plugins)
  const light = sun(plugins)!
  expect(light.isDirectionalLight).toBe(true)
  expect(light.castShadow).toBe(true)
  expect(light.parent).toBe(plugins.render3d.scene)
  expect(light.position.toArray()).toEqual([5, 10, 4])
})

test('a sun with no shadow is still the sun, casting nothing; no sun, none; close lets it go', () => {
  const plain = built({ sun: { at: [1, 1, 0], color: '#ffffff', power: 1 } })
  plain.environment3d.tick(plain)
  expect(sun(plain)!.castShadow).toBe(false)
  const none = built({ sky: { color: 1, ground: 2, power: 1 } })
  none.environment3d.tick(none)
  expect(sun(none)).toBeUndefined()
  plain.environment3d.close()
  expect(sun(plain)).toBeUndefined()
})

const dir = mkdtempSync(join(tmpdir(), 'environment3d-shadow3d-'))
writeFileSync(join(dir, 'lit.scene.json'), JSON.stringify({
  world: { shadow3d: { mods: { sun: 'environment3d' } } },
  prefabs: { engine: { dt: 1 / 60 } },
  actors: [],
}))
writeFileSync(join(dir, 'lit.sim.ts'), `
import file from './lit.scene.json' with { type: 'json' }
export const sim = {}
export const scene = file
`)
afterAll(() => rmSync(dir, { recursive: true }))
const top: Scene = {
  prefabs: { engine: { dt: 1 / 60 }, scenemanager: { scenes: { lit: { file: 'lit.scene.json', suspend: false } }, dt: 1 / 60, entry: 'lit', port: 0 } },
  actors: [{ is: 'scenemanager' }],
  plugins: ['scenemanager'],
  seats: 1,
}

test('the scene\'s key gives shadow3d this sun, loaded before the first step', async () => {
  const child = (await load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)).get('lit')!
  expect(mod(child.world, 'shadow3d', 'sun')).toBe(sun)
})
