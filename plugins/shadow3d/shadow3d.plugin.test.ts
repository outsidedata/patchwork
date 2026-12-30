// shadow3d on scenes this test writes: a game folder of its own, whose plugin `stand` hands the hero, the room and the
// number that says what stands still (`stand.shadow3d.ts`, each read off `plugins.stand`, which the test sets), lit by
// skydome3d or by environment3d through their own `sun` mods. Each page is the browser halves on a render3d with no
// canvas, and three's draw is a renderer of the test's own that records what it is asked to draw, handed to the
// scene's onBeforeRender as three hands it.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as THREE from 'three'
import { boot, type Scene } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { render3d } from '#plugins/render3d/render3d.plugin.ts'
import { skydome3d, type Look } from '#plugins/skydome3d/skydome3d.plugin.ts'
import { environment3d } from '#plugins/environment3d/environment3d.plugin.ts'
import { settings, shadow3d } from './shadow3d.plugin.ts'

const DAY = 1200
const LOOK: Look = {
  dayZenith: '#2961b3', dayHorizon: '#bdd1e0', nightZenith: '#03050e', nightHorizon: '#090e1a', setZenith: '#47386b', setHorizon: '#fa7a38',
  sunHigh: '#fff2db', sunLow: '#ff6b29', moon: '#8cadff', ground: '#0a1218', exposure: 1.05, nightOpen: 0.35, sunIntensity: 2.4, moonIntensity: 0.35,
  hemiDay: 0.55, hemiNight: 0.12, stars: 1, haze: 0.00075, mist: 0.02, starSize: 0.15, twinkle: 0.4, twinkles: 900, twinkleSpread: 5, sunShrink: [0.05, 0.4],
  sunEdge: 0.85, moonEdge: 0.9, moonSize: 0.0045, radius: 8000, overcast: 0.2, envSun: 0.02, envMix: 0.05, envIntensity: 0.25,
}
const PARTS = {
  near: { at: [0, 0], texels: 512, half: 30, near: 1, far: 200, bias: -0.0003, normalBias: 0.03, blend: 4 },
  far: { at: [512, 0], texels: 512, half: 60, near: 1, far: 200, bias: -0.0003, normalBias: 0.03, step: 10, turn: 0.02 },
  hero: { at: [0, 512], texels: 256, half: 4, near: 0.5, far: 60, bias: -0.00003, normalBias: 0.01 },
  room: { at: [256, 512], texels: 256, near: 0, bias: -0.0003, normalBias: 0.03 },
}
const MODS = { sun: 'skydome3d', hero: 'stand', room: 'stand', still: ['stand'] }
const SHADOW = { map: 1024, parts: PARTS, mods: MODS }
const CAMERA = { fov: 62, near: 0.15, far: 9000, at: [5, 20, 7], look: [0, 0, 0] }
const ENGINE = { width: 320, height: 200, dt: 1 / 30 }

// The game folder: a sky scene and a lit scene, each with the stand plugin's mods.
const dir = mkdtempSync(join(tmpdir(), 'shadow3d-'))
mkdirSync(join(dir, 'plugins/stand'), { recursive: true })
writeFileSync(join(dir, 'plugins/stand/stand.shadow3d.ts'), [
  'export const hero = (plugins) => plugins.stand.root',
  'export const room = (plugins) => plugins.stand.room',
  'export const still = (plugins) => plugins.stand.still',
  '',
].join('\n'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
const files: Record<string, any> = {
  sky: {
    world: { shipped: { plugins: ['stand'] }, skydome3d: { day: DAY, look: LOOK, off: ['shadow'], shadow: { map: 2048, half: 60, near: 1, far: 1600, bias: -0.00002, normalBias: 0.04 } }, shadow3d: SHADOW },
    prefabs: { engine: ENGINE, skydome3d: { t: DAY / 2, rate: 1, doy: 172, lat: 46, phase: 0.5 }, render3d: { camera: CAMERA, tone: 'neutral', shadows: 'soft', ao: { radius: 0.8, thickness: 0.3, falloff: 1, scale: 1.5, intensity: 1, samples: 16 } } },
    actors: [{ is: 'skydome3d' }],
    plugins: ['skydome3d', 'shipped', 'shadow3d', 'render3d'],
  },
  lit: {
    world: { shipped: { plugins: ['stand'] }, shadow3d: { ...SHADOW, mods: { ...MODS, sun: 'environment3d' } } },
    prefabs: { engine: ENGINE, render3d: { camera: CAMERA, tone: 'neutral', shadows: 'hard' }, environment3d: { sun: { at: [10, 20, 5], color: '#ffffff', power: 3 } } },
    actors: [],
    plugins: ['environment3d', 'shipped', 'shadow3d', 'render3d'],
  },
}
for (const [name, f] of Object.entries(files)) {
  writeFileSync(join(dir, `${name}.scene.json`), JSON.stringify(f))
  writeFileSync(join(dir, `${name}.sim.ts`), `
import { skydome3d } from ${path('../skydome3d/skydome3d.sim.ts')}
import file from './${name}.scene.json' with { type: 'json' }
export const sim = { skydome3d }
export const scene = file
`)
}
afterAll(() => rmSync(dir, { recursive: true }))
const top: Scene = {
  prefabs: { engine: { dt: 1 / 60 }, scenemanager: { scenes: { sky: { file: 'sky.scene.json', suspend: false }, lit: { file: 'lit.scene.json', suspend: false } }, dt: 1 / 60, entry: 'sky', port: 0 } },
  actors: [{ is: 'scenemanager' }],
  plugins: ['scenemanager'],
  seats: 1,
}
const worlds = load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)

// three's renderer as shadow3d uses it, recording each draw: the camera, the square of the target it went into and the
// material each object was drawn in.
function renderer(o: { reversed?: boolean; type?: THREE.ShadowMapType; enabled?: boolean } = {}) {
  const drawn: { camera: THREE.Camera; target: any; square: number[]; materials: Map<THREE.Object3D, unknown> }[] = []
  let target: any = 'the frame'
  const r: any = {
    shadowMap: { enabled: o.enabled ?? true, type: o.type ?? THREE.PCFShadowMap },
    state: { buffers: { depth: { getReversed: () => o.reversed ?? false } } },
    autoClear: true,
    getRenderTarget: () => target,
    getActiveCubeFace: () => 3,
    getActiveMipmapLevel: () => 2,
    setRenderTarget(t: unknown, face?: number, level?: number) { target = t; r.put = [face, level] },
    clear(colour: boolean, depth: boolean) { expect([colour, depth, target.scissorTest]).toEqual([false, true, true]) },
    render(root: THREE.Scene, camera: THREE.Camera) {
      expect(root.onBeforeRender).toBe(THREE.Object3D.prototype.onBeforeRender)
      const materials = new Map<THREE.Object3D, unknown>()
      root.traverse(m => { if ((m as THREE.Mesh).material) materials.set(m, (m as THREE.Mesh).material) })
      drawn.push({ camera, target, square: target.viewport.toArray(), materials })
      expect(r.autoClear).toBe(false)
    },
  }
  return { r: r as THREE.WebGLRenderer & { put: number[] }, drawn, target: () => target }
}

// A thing: a box at `at`, casting, moving where asked.
function thing(at: number[], moving = false) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial())
  m.position.fromArray(at)
  m.castShadow = true
  m.userData.moving = moving
  return m
}

async function page(name: 'sky' | 'lit', change?: (f: any) => void) {
  const child = (await worlds).get(name)!
  const scene = structuredClone(files[name])
  change?.(scene)
  scene.world = { ...child.world, ...scene.world, scenemanager: child.world.scenemanager }
  const rows = name === 'sky' ? [{ id: 3, kind: 'skydome3d', data: scene.prefabs.skydome3d }] : []
  // the hero, a casting body and a mesh that casts nothing under one root; a tree that never moves; a cart that moves
  const root = new THREE.Group()
  const body = thing([3, 0, -2], true)
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2), new THREE.MeshBasicMaterial())
  root.add(body, glow)
  const tree = thing([10, 0, 4]), cart = thing([-6, 0, 2], true)
  const stand = { root: root as THREE.Object3D | undefined, room: undefined as any, still: 1 }
  const plugins: any = { wire: { n: 0, rows, scene }, render3d: render3d(), stand }
  plugins.skydome3d = skydome3d()
  plugins.environment3d = environment3d()
  plugins.shadow3d = shadow3d()
  plugins.render3d.scene.add(root, tree, cart)
  const frame = () => {
    plugins.render3d.tick(plugins)
    if (name === 'sky') {
      plugins.skydome3d.tick(plugins)
      plugins.skydome3d.afterTick(plugins)
    } else {
      plugins.environment3d.tick(plugins)
      plugins.environment3d.afterTick(plugins)
    }
    plugins.shadow3d.afterTick(plugins)
    plugins.render3d.scene.updateMatrixWorld()
    plugins.render3d.camera.updateMatrixWorld()
  }
  const sun = (): THREE.DirectionalLight => (name === 'sky' ? plugins.skydome3d.key() : plugins.environment3d.sun())
  const draw = (r: THREE.WebGLRenderer) => {
    const scene3: THREE.Scene = plugins.render3d.scene
    scene3.onBeforeRender(r, scene3, plugins.render3d.camera, null as any, null as any, null as any)
  }
  return { plugins, stand, body, glow, tree, cart, frame, sun, draw, scene }
}

const way = (light: THREE.DirectionalLight) => new THREE.Vector3().setFromMatrixPosition(light.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(light.target.matrixWorld)).normalize()
// which part each draw was, by its square's corner
const which = (d: { square: number[] }) => Object.entries(PARTS).find(([, p]) => p.at[0] === d.square[0] && p.at[1] === d.square[1])![0]
const ROOM = { centre: [4, 1.5, -3], size: [6, 3, 5], turn: 0.3, shape: 'box', reach: 20, colour: new THREE.Color(2, 1.8, 1.5) }

test('world.shadow3d: every key of a part required, each in its range, the squares on the map and apart, a mod for each part that needs one', () => {
  const given = structuredClone(SHADOW)
  expect(settings({ shadow3d: given })).toBe(given)
  const with_ = (f: (b: any) => void) => { const b: any = structuredClone(SHADOW); f(b); return { shadow3d: b } }
  expect(() => settings({})).toThrow('the scene names shadow3d but gives no world.shadow3d')
  expect(() => settings(with_(b => { b.half = 4 }))).toThrow('shadow3d has no half; world.shadow3d gives map, parts and mods')
  expect(() => settings(with_(b => { b.map = 0 }))).toThrow('shadow3d map is 0, not a whole number above 0')
  expect(() => settings(with_(b => { b.parts.side = {} }))).toThrow('shadow3d has no part side; its parts are near, far, hero, room')
  for (const [part, keys] of Object.entries({ near: ['half', 'near', 'far', 'bias', 'normalBias', 'blend'], far: ['step', 'turn'], room: ['near', 'bias', 'normalBias'] })) {
    for (const k of keys) expect(() => settings(with_(b => { delete b.parts[part][k] }))).toThrow(`shadow3d parts.${part}.${k} is missing`)
  }
  expect(() => settings(with_(b => { b.parts.hero.half = '4' }))).toThrow('shadow3d parts.hero.half is "4", not a number')
  expect(() => settings(with_(b => { b.parts.far.step = 0 }))).toThrow('shadow3d parts.far.step is 0, not above 0')
  expect(() => settings(with_(b => { b.parts.hero.near = 60 }))).toThrow('shadow3d parts.hero.near is 60, not from 0 to under far 60')
  expect(() => settings(with_(b => { b.parts.near.blend = 30 }))).toThrow('shadow3d parts.near.blend is 30, not from 0 to under its half 30')
  expect(() => settings(with_(b => { b.parts.hero.at = [0, 1.5] }))).toThrow('shadow3d parts.hero.at is [0,1.5], not [x, y] of whole texels')
  expect(() => settings(with_(b => { b.parts.room.at = [900, 512] }))).toThrow('shadow3d parts.room runs off the map: 256 texels from [900,512], on a map of 1024')
  expect(() => settings(with_(b => { b.parts.hero.at = [400, 400] }))).toThrow('shadow3d parts.near and parts.hero overlap on the map')
  expect(() => settings(with_(b => { delete b.mods.sun }))).toThrow('shadow3d needs world.shadow3d.mods.sun')
  expect(() => settings(with_(b => { delete b.mods.hero }))).toThrow('shadow3d parts.hero needs world.shadow3d.mods.hero')
  expect(() => settings(with_(b => { b.mods.still = [] }))).toThrow('shadow3d parts.far needs world.shadow3d.mods.still')
  expect(() => settings(with_(b => { delete b.parts.room }))).toThrow('shadow3d names world.shadow3d.mods.room, and gives no parts.room')
  // a part left out is not made, nothing standing in for it
  expect(settings(with_(b => { delete b.parts.hero; delete b.mods.hero })).parts.hero).toBeUndefined()
})

test('a scene that lists shadow3d before the sky it reads throws, naming the sky', async () => {
  const { frame } = await page('sky', f => { f.plugins = ['shipped', 'shadow3d', 'skydome3d', 'render3d'] })
  expect(frame).toThrow('shadow3d is listed before skydome3d, whose sun it reads that frame')
})

test('a sun that casts a shadow of its own stops the page, naming the line to change', async () => {
  const { frame } = await page('sky', f => { f.world.skydome3d.off = [] })
  expect(frame).toThrow('shadow3d: the sun skydome3d hands casts a shadow of its own, and shadow3d casts every shadow of the sun; take the sky\'s own off (skydome3d\'s world.skydome3d.off holding "shadow", environment3d with no sun.shadow)')
})

test('outdoors each part is drawn into its own square of the one map: the hero alone, everything else near, what never moves far; the renderer put back', async () => {
  const { plugins, body, glow, tree, cart, frame, draw } = await page('sky')
  frame()
  const { r, drawn, target } = renderer()
  draw(r)
  draw(r)
  expect(drawn.map(which)).toEqual(['hero', 'near', 'far'])
  const rt = plugins.shadow3d.target()
  expect(drawn.every(d => d.target === rt)).toBe(true)
  expect(drawn.map(d => d.square)).toEqual([[0, 512, 256, 256], [0, 0, 512, 512], [512, 0, 512, 512]])
  const parts = plugins.shadow3d.parts()
  expect(drawn.map(d => d.camera)).toEqual([parts.hero.camera, parts.near.camera, parts.far.camera])
  const drew = (d: (typeof drawn)[number], o: THREE.Object3D) => (d.materials.get(o) as THREE.Material).visible
  const [hero, near, far] = drawn
  expect([drew(hero, body), drew(hero, glow), drew(hero, tree), drew(hero, cart)]).toEqual([true, false, false, false])
  expect([drew(near, body), drew(near, glow), drew(near, tree), drew(near, cart)]).toEqual([false, false, true, true])
  expect([drew(far, body), drew(far, glow), drew(far, tree), drew(far, cart)]).toEqual([false, false, true, false])
  // drawn depth only, the material's own back side, and every material put back after
  const depth = hero.materials.get(body) as THREE.MeshDepthMaterial
  expect([depth.isMeshDepthMaterial, depth.colorWrite, depth.side]).toEqual([true, false, THREE.BackSide])
  expect([body.material, tree.material, cart.material].every(m => m instanceof THREE.MeshStandardMaterial)).toBe(true)
  expect(glow.material).toBeInstanceOf(THREE.MeshBasicMaterial)
  expect([target(), r.autoClear, r.put]).toEqual(['the frame', true, [3, 2]])
  expect(Object.fromEntries(Object.entries(parts).map(([k, p]: any) => [k, [p.drawn, p.times]]))).toEqual({ near: [true, 1], far: [true, 1], hero: [true, 1], room: [false, 0] })
  const u = plugins.shadow3d.uniforms()
  expect([u.uShadow3dSun.value, u.uShadow3dRoom.value, u.uShadow3dOn.value]).toEqual([1, 0, [1, 1, 1, 0]])
  expect(u.uShadow3dMap.value).toBe(rt.depthTexture)
})

test('the far part is drawn once over many frames with nothing changed, and again when the camera goes step metres, the sun turns turn radians or a still number changes', async () => {
  const { plugins, stand, frame, draw, sun } = await page('sky')
  const { r, drawn } = renderer()
  const fars = () => drawn.filter(d => which(d) === 'far').length
  for (let i = 0; i < 6; i++) { frame(); draw(r) }
  expect([fars(), drawn.filter(d => which(d) === 'near').length]).toEqual([1, 6])
  // the camera 9 metres on: no; 11: yes
  const camera = plugins.render3d.camera as THREE.Camera
  camera.position.x += 9
  frame(); draw(r)
  expect(fars()).toBe(1)
  camera.position.x += 2
  frame(); draw(r)
  expect(fars()).toBe(2)
  // what stands still changed
  stand.still = 2
  frame(); draw(r)
  expect(fars()).toBe(3)
  frame(); draw(r)
  expect(fars()).toBe(3)
  // the sun turned 0.03 radians (its light moved round its target), more than turn's 0.02
  frame()
  const light = sun()
  const from = light.position.clone().sub(light.target.position)
  light.position.copy(light.target.position).add(from.applyAxisAngle(new THREE.Vector3(0, 1, 0).cross(from).normalize(), 0.03))
  light.updateMatrixWorld()
  draw(r)
  expect(fars()).toBe(4)
  expect(plugins.shadow3d.parts().far.times).toBe(4)
})

test('with the sun at nought no near, far or hero part is drawn; in a room with a way out, the room part alone', async () => {
  const { plugins, stand, frame, draw, sun } = await page('sky')
  const { r, drawn } = renderer()
  frame()
  sun().intensity = 0
  draw(r)
  expect(drawn).toEqual([])
  expect(plugins.shadow3d.uniforms().uShadow3dSun.value).toBe(0)
  stand.room = ROOM
  frame()
  sun().intensity = 0
  draw(r)
  expect(drawn.map(which)).toEqual(['room'])
  const u = plugins.shadow3d.uniforms()
  expect([u.uShadow3dSun.value, u.uShadow3dRoom.value, u.uShadow3dRound.value]).toEqual([0, 1, 0])
  expect(u.uShadow3dRoomColour.value.toArray()).toEqual([2, 1.8, 1.5])
  expect(u.uShadow3dHalf.value.toArray().map((v: number) => +v.toFixed(3))).toEqual([2.99, 1.51, 2.49])
  // the room's box: its camera looks along the sun, from reach metres sunward of the room's far side
  const cam = plugins.shadow3d.parts().room.camera
  const look = new THREE.Vector3()
  cam.getWorldDirection(look)
  expect(look.dot(way(sun()))).toBeCloseTo(-1, 6)
  expect(cam.near).toBe(0)
  // in the room, with the sun lit, no near part either: the room's look has the sky out
  frame()
  draw(r)
  expect(drawn.map(which)).toEqual(['room', 'hero', 'far', 'room'])
})

test('each part\'s lookup takes a point at its box\'s middle to the middle of its square, its depth between 0 and 1', async () => {
  for (const reversed of [false, true]) {
    const { plugins, stand, frame, draw } = await page('sky')
    stand.root!.position.set(7, 0, -9)
    frame()
    draw(renderer({ reversed }).r)
    const parts = plugins.shadow3d.parts()
    for (const name of ['near', 'far', 'hero'] as const) {
      const cam = parts[name].camera
      const middle = new THREE.Vector3(0, 0, -(cam.near + cam.far) / 2).applyMatrix4(cam.matrixWorld)
      const at = middle.applyMatrix4(parts[name].matrix)
      const p = PARTS[name]
      expect(at.x).toBeCloseTo((p.at[0] + p.texels / 2) / 1024, 6)
      expect(at.y).toBeCloseTo((p.at[1] + p.texels / 2) / 1024, 6)
      expect(at.z).toBeCloseTo(0.5, 6)
    }
    // the bias handed over negated under reversed depth
    expect(plugins.shadow3d.uniforms().uShadow3dBias.value[0].x).toBe(reversed ? 0.0003 : -0.0003)
  }
})

test('the near, far and hero boxes look along the sun, half across, snapped to whole texels across it', async () => {
  for (const at of [[3, 0, -2], [3.004, 1.3, -2.011], [-40.5, 7, 12.25]]) {
    const { plugins, stand, frame, draw, sun } = await page('sky')
    stand.root!.position.fromArray(at)
    frame()
    draw(renderer().r)
    const { camera } = plugins.shadow3d.parts().hero
    const toward = way(sun())
    const look = new THREE.Vector3()
    camera.getWorldDirection(look)
    expect(look.dot(toward)).toBeCloseTo(-1, 6)
    expect([camera.left, camera.right, camera.top, camera.bottom, camera.near, camera.far]).toEqual([-4, 4, 4, -4, 0.5, 60])
    const centre = camera.position.clone().addScaledVector(toward, -30)
    const off = centre.clone().sub(new THREE.Vector3().fromArray(at))
    expect(off.dot(toward)).toBeCloseTo(0, 6)
    const texel = 8 / 256
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3()
    new THREE.Matrix4().lookAt(toward, new THREE.Vector3(), camera.up).extractBasis(X, Y, Z)
    for (const axis of [X, Y]) expect(Math.abs(centre.dot(axis) / texel - Math.round(centre.dot(axis) / texel))).toBeLessThan(1e-6)
  }
})

test('lit by environment3d with no sun.shadow, hard shadows: a nearest map, compared', async () => {
  const { plugins, frame, draw } = await page('lit')
  frame()
  const { r, drawn } = renderer({ type: THREE.BasicShadowMap })
  draw(r)
  expect(drawn.map(which)).toEqual(['hero', 'near', 'far'])
  const depth = plugins.shadow3d.target().depthTexture
  expect([depth.magFilter, depth.compareFunction]).toEqual([THREE.NearestFilter, THREE.LessEqualCompare])
  expect(plugins.shadow3d.uniforms().uShadow3dRadius.value).toBe(0)
})

test('no shadows in render3d, or switched off: nothing is drawn and the splice changes nothing', async () => {
  for (const off of ['none', 'switch']) {
    const { plugins, frame, draw } = await page('sky')
    frame()
    if (off === 'switch') plugins.shadow3d.on(false)
    const { r, drawn } = renderer({ enabled: off !== 'none' })
    draw(r)
    expect(drawn).toEqual([])
    const u = plugins.shadow3d.uniforms()
    expect([u.uShadow3dSun.value, u.uShadow3dRoom.value, u.uShadow3dOn.value]).toEqual([0, 0, [0, 0, 0, 0]])
  }
})

test('a draw of the scene inside a hook already there (a glowmap, lights3d\'s atlas) draws no part; the frame\'s own does, once', async () => {
  const { plugins, frame, draw } = await page('sky')
  const scene3: THREE.Scene = plugins.render3d.scene
  let inner = 0
  const { r, drawn } = renderer()
  scene3.onBeforeRender = function (renderer, s3, camera, ...rest) {
    if (inner++ === 0) scene3.onBeforeRender(renderer, s3, camera, ...rest)
  }
  frame()
  draw(r)
  expect([inner, drawn.map(which)]).toEqual([2, ['hero', 'near', 'far']])
})

test('the boxes show as wires round the parts drawn, and close takes every hook and wire off', async () => {
  const { plugins, frame, draw } = await page('sky')
  const scene3: THREE.Scene = plugins.render3d.scene
  const before = scene3.onBeforeRender
  frame()
  plugins.shadow3d.box(true)
  draw(renderer().r)
  const wires = scene3.children.filter(o => o.name.startsWith('shadow3d.'))
  expect(wires.map(w => [w.name, w.visible])).toEqual([['shadow3d.near', true], ['shadow3d.far', true], ['shadow3d.hero', true], ['shadow3d.room', false]])
  const near = wires[0], cam = plugins.shadow3d.parts().near.camera
  expect(near.scale.toArray()).toEqual([30, 30, (cam.far - cam.near) / 2])
  plugins.shadow3d.close()
  expect(scene3.children.filter(o => o.name.startsWith('shadow3d.'))).toEqual([])
  expect(scene3.onBeforeRender).toBe(before)
})

test('the far part, kept, is drawn with what stands still and render3d leaves out of the frame; a frame that owes it none is drawn as it is', async () => {
  const { plugins, tree, frame, draw } = await page('sky')
  const { r, drawn } = renderer()
  let wholes = 0
  plugins.render3d.whole = (f: () => unknown) => { wholes++; tree.visible = true; try { return f() } finally { tree.visible = false } }
  tree.visible = false
  frame()
  draw(r)
  const far = drawn.find(d => which(d) === 'far')!
  expect((far.materials.get(tree) as THREE.Material).visible).toBe(true)
  expect([wholes, tree.visible]).toEqual([1, false])
  frame()
  draw(r)
  expect(wholes).toBe(1)
})
