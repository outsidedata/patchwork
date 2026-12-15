// skydome3d's `sun` mod for shadow3d: the sky's key light itself, the one that casts the sky's shadow. The
// test draws a real sky (the browser half on render3d, no canvas) and asks the mod, and loads a scene that
// names it as a page loads it.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene } from '#engine/engine.ts'
import { load, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { render3d } from '#plugins/render3d/render3d.plugin.ts'
import { sun } from './skydome3d.shadow3d.ts'
import { skydome3d, type Look } from './skydome3d.plugin.ts'

const DAY = 1200
const LOOK: Look = {
  dayZenith: '#2961b3', dayHorizon: '#bdd1e0', nightZenith: '#03050e', nightHorizon: '#090e1a', setZenith: '#47386b', setHorizon: '#fa7a38',
  sunHigh: '#fff2db', sunLow: '#ff6b29', moon: '#8cadff', ground: '#0a1218', exposure: 1.05, nightOpen: 0.35, sunIntensity: 2.4, moonIntensity: 0.35,
  hemiDay: 0.55, hemiNight: 0.12, stars: 1, haze: 0.00075, mist: 0.02, starSize: 0.15, twinkle: 0.4, twinkles: 900, twinkleSpread: 5, sunShrink: [0.05, 0.4],
  sunEdge: 0.85, moonEdge: 0.9, moonSize: 0.0045, radius: 8000, overcast: 0.2, envSun: 0.02, envMix: 0.05, envIntensity: 0.25,
}
const SHADOW = { map: 2048, half: 60, near: 1, far: 1600, bias: -0.00002, normalBias: 0.04 }

function sky(t: number) {
  const row = { id: 3, kind: 'skydome3d', data: { t, rate: 1, doy: 172, lat: 46, phase: 0.5 } }
  const plugins: any = {
    wire: {
      n: 0, rows: [row],
      scene: {
        plugins: ['skydome3d', 'shadow3d', 'render3d'],
        world: { skydome3d: { day: DAY, look: LOOK, shadow: SHADOW } },
        prefabs: { engine: { width: 320, height: 200, dt: 1 / 30 }, render3d: { camera: { fov: 62, near: 0.15, far: 9000, at: [5, 20, 7], look: [60, 15, -40] }, tone: 'neutral', shadows: 'soft' } },
      },
    },
    render3d: render3d(),
  }
  plugins.skydome3d = skydome3d()
  plugins.render3d.tick(plugins)
  return plugins
}

test('before the sky has drawn there is no sun to hand', () => {
  expect(sun(sky(DAY / 2))).toBeUndefined()
})

test('once it has drawn, the sun is the key light on the scene, casting, shining from the way light() names', () => {
  const plugins = sky(DAY / 2)
  plugins.skydome3d.tick(plugins)
  plugins.skydome3d.afterTick(plugins)
  const light = sun(plugins)!
  expect(light.isDirectionalLight).toBe(true)
  expect(light.castShadow).toBe(true)
  expect(light.parent).toBe(plugins.render3d.scene)
  const way = light.position.clone().sub(light.target.position).normalize()
  const key = plugins.skydome3d.light().key
  expect(way.dot(key)).toBeCloseTo(1, 5)
})

const dir = mkdtempSync(join(tmpdir(), 'skydome3d-shadow3d-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'day.scene.json'), JSON.stringify({
  world: { skydome3d: { day: DAY }, shadow3d: { mods: { sun: 'skydome3d' } } },
  prefabs: { engine: { dt: 1 / 60 }, skydome3d: { t: 0, rate: 1, doy: 172, lat: 46, phase: 0.25 } },
  actors: [{ is: 'skydome3d' }],
}))
writeFileSync(join(dir, 'day.sim.ts'), `
import { skydome3d } from ${path('./skydome3d.sim.ts')}
import file from './day.scene.json' with { type: 'json' }
export const sim = { skydome3d }
export const scene = file
`)
afterAll(() => rmSync(dir, { recursive: true }))
const top: Scene = {
  prefabs: { engine: { dt: 1 / 60 }, scenemanager: { scenes: { day: { file: 'day.scene.json', suspend: false } }, dt: 1 / 60, entry: 'day', port: 0 } },
  actors: [{ is: 'scenemanager' }],
  plugins: ['scenemanager'],
  seats: 1,
}

test('the scene\'s key gives shadow3d this sun, loaded before the first step', async () => {
  const child = (await load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)).get('day')!
  expect(mod(child.world, 'shadow3d', 'sun')).toBe(sun)
})
