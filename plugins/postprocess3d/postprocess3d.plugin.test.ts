// postprocess3d on render3d with a canvas, in node. Node has no WebGL, so the renderer is a stand-in for
// three's WebGLRenderer that keeps its pixel ratio and size and writes down every draw it was asked for,
// as render3d's own test has it; the composer, its passes and the materials are three's own. What the
// shaders draw is looked at on a page.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import * as THREE from 'three'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { render3d } from '#plugins/render3d/render3d.plugin.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { postprocess3d, type Entry } from './postprocess3d.plugin.ts'

const gpu = vi.hoisted(() => ({ made: [] as any[], draws: [] as { scene: any; target: unknown }[] }))

vi.mock('three', async importOriginal => {
  const three = await importOriginal<typeof import('three')>()
  class WebGLRenderer {
    target: any = null
    pixelRatio = 1
    size = [0, 0]
    autoClear = true
    toneMapping: number = three.NoToneMapping
    toneMappingExposure = 1
    outputColorSpace = three.SRGBColorSpace
    shadowMap = { enabled: false, type: three.PCFShadowMap as number }
    debug = {} as Record<string, unknown>
    constructor() { gpu.made.push(this) }
    setPixelRatio(r: number) { this.pixelRatio = r }
    getPixelRatio() { return this.pixelRatio }
    setSize(w: number, h: number) { this.size = [w, h] }
    getSize(to: THREE.Vector2) { return to.set(this.size[0], this.size[1]) }
    setRenderTarget(t: any) { this.target = t }
    getRenderTarget() { return this.target }
    getClearColor(to: THREE.Color) { return to }
    setClearColor() {}
    getClearAlpha() { return 1 }
    setClearAlpha() {}
    clear() {}
    clearDepth() {}
    render(scene: any) { gpu.draws.push({ scene, target: this.target }) }
    dispose() {}
    forceContextLoss() {}
    // a GPU with no KHR_parallel_shader_compile, so render3d holds nothing back while it compiles
    extensions = { get: () => null }
  }
  return { ...three, WebGLRenderer }
})

// Each test sets the screen's pixel ratio, and puts back what it found.
const screen = (globalThis as any).devicePixelRatio
beforeEach(() => { gpu.made.length = 0; gpu.draws.length = 0 })
afterEach(() => { (globalThis as any).devicePixelRatio = screen })

const W = 1280, H = 720
const PSX = [-4, 0, -3, 1, 2, -2, 3, -1, -3, 1, -4, 0, 3, -1, 2, -2]
const DOF = { focus: 9, range: 1, falloff: 8, blur: 0.02, samples: 32 }
const VIGNETTE = { radius: 0.4, strength: 0.7 }
const DITHER = { bits: 5, matrix: PSX, ratio: 0.25 }
const all = (on: Partial<Record<'dof' | 'aberration' | 'vignette' | 'dither', boolean>>): Entry[] => [
  { on: !!on.dof, dof: DOF }, { on: !!on.aberration, aberration: { shift: 0.01 } },
  { on: !!on.vignette, vignette: VIGNETTE }, { on: !!on.dither, dither: DITHER },
]

// A page of render3d with a canvas, its prefab drawn at a pixel ratio of 2 on a screen of 2, and
// postprocess3d before it, its own words loaded as a scene's mods are.
async function page(effects: unknown) {
  ;(globalThis as any).devicePixelRatio = 2
  const world: Record<string, any> = { postprocess3d: { mods: { behaviors: ['postprocess3d'] }, effects } }
  await prepare({}, [], world)
  const canvas = { style: {} as Record<string, string>, width: W, height: H, remove() {} }
  const plugins: any = {
    wire: { rows: [], scene: { world, prefabs: { engine: { width: W, height: H }, render3d: { camera: { fov: 60, near: 0.1, far: 100, at: [0, 0, 5], look: [0, 0, 0] }, pixelRatio: 2 } } } },
    render3d: render3d(),
  }
  plugins.render3d.mount(canvas)
  const me = postprocess3d()
  const frame = () => {
    me.tick(plugins)
    plugins.render3d.tick(plugins)
    plugins.render3d.afterTick(plugins)
  }
  return { world, plugins, me, frame, canvas, renderer: () => gpu.made.at(-1) }
}

// Which effects the last frame drew, in the order it drew them, told by a uniform only each has, and
// where the tone mapping came among them.
const MARKS: Record<string, string> = { focus: 'dof', shift: 'aberration', strength: 'vignette', levels: 'dither' }
const drew = (frame: () => void) => {
  gpu.draws.length = 0
  frame()
  return gpu.draws.flatMap(({ scene }) => {
    const m = scene.material
    if (!m?.uniforms) return []
    if (m.name === 'OutputShader') return ['tone']
    return Object.keys(MARKS).filter(k => k in m.uniforms).map(k => MARKS[k])
  })
}

test('the effects that are on are drawn in the scene\'s order, the ones on the light before the tone mapping and the rest after, the last to the canvas', async () => {
  const { frame, plugins } = await page(all({ dof: true, aberration: true, vignette: true, dither: true }))
  frame()
  expect(drew(frame)).toEqual(['dof', 'tone', 'aberration', 'vignette', 'dither'])
  expect(gpu.draws.at(-1)!.target).toBeNull()
  expect(plugins.render3d.composer.passes.find((p: unknown) => p instanceof OutputPass)).toBeDefined()
})

test('a scene whose effects all start off is drawn as it is without the plugin', async () => {
  const { frame, plugins, canvas, renderer } = await page(all({}))
  frame()
  expect(drew(frame)).toEqual([])
  expect(plugins.render3d.composer).toBeUndefined()
  expect([renderer().pixelRatio, canvas.style.imageRendering]).toEqual([2, ''])
})

test('turned on and off in any order while it runs, each is drawn from the next frame, still in the scene\'s order', async () => {
  const { me, frame } = await page(all({}))
  frame()
  me.effect('dither').on = true
  expect(drew(frame)).toEqual(['tone', 'dither'])
  me.effect('aberration').on = true
  me.effect('dof').on = true
  expect(drew(frame)).toEqual(['dof', 'tone', 'aberration', 'dither'])
  me.effect('dither').on = false
  me.effect('dof').on = false
  expect(drew(frame)).toEqual(['tone', 'aberration'])
})

test('the dither lowers the pixels drawn while it is on, and gives them back when it goes off', async () => {
  const { me, frame, renderer, canvas } = await page(all({ vignette: true, dither: true }))
  frame()
  expect([renderer().pixelRatio, canvas.style.imageRendering]).toEqual([0.25, 'pixelated'])
  me.effect('dither').ratio = 0.5
  expect(renderer().pixelRatio).toBe(0.5)
  me.effect('dither').on = false
  expect([renderer().pixelRatio, canvas.style.imageRendering]).toEqual([2, ''])
  me.effect('dither').ratio = undefined
  me.effect('dither').on = true
  expect(renderer().pixelRatio).toBe(2)
})

test('a number written while it runs is the next frame\'s, one written before it was ever on is the one it starts with, and the scene\'s own stays', async () => {
  const { me, frame, world } = await page(all({ vignette: true }))
  frame()
  const uniforms = (key: string) => gpu.draws.map(d => d.scene.material?.uniforms).find(u => u && key in u)
  me.effect('vignette').strength = 0.2
  drew(frame)
  expect(uniforms('strength').strength.value).toBe(0.2)
  me.effect('dither').bits = 3
  me.effect('dither').on = true
  drew(frame)
  expect(uniforms('levels').levels.value).toBe(8)
  expect(world.postprocess3d.effects).toEqual(all({ vignette: true }))
})

test('a list that cannot be drawn stops the scene, naming what is wrong; so does a number written while it runs', async () => {
  const bad: [unknown, string][] = [
    [undefined, 'world.postprocess3d has no effects'],
    [[{ on: true, blur: {} }], 'postprocess3d has no behavior for effect 0, of the word blur: no plugin world.postprocess3d.mods.behaviors names delivers it'],
    [[{ on: true, vignette: { radius: 0.4 } }], 'postprocess3d vignette\'s strength is undefined, and it is from 0 to 1'],
    [[{ on: true, vignette: { ...VIGNETTE, colour: 'red' } }], 'postprocess3d vignette has colour, which it does not know: it knows radius, strength'],
    [[{ on: true, dither: { ...DITHER, bits: 9 } }], 'postprocess3d dither\'s bits is 9, and it is a whole number from 1 to 8'],
    [[{ vignette: VIGNETTE }], 'postprocess3d vignette\'s on is undefined, and it is true or false'],
    [[{ on: true, vignette: VIGNETTE }, { on: false, vignette: VIGNETTE }], 'postprocess3d lists vignette twice'],
    [[{ on: true, vignette: VIGNETTE }, { on: true, dof: DOF }], 'postprocess3d lists dof after vignette'],
  ]
  for (const [effects, message] of bad) expect((await page(effects)).frame).toThrow(message)
  const { me, frame } = await page(all({ vignette: true }))
  frame()
  expect(() => { me.effect('vignette').strength = 2 }).toThrow('postprocess3d vignette\'s strength is 2, and it is from 0 to 1')
})
