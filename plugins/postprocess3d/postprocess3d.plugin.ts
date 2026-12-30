// postprocess3d: a scene's full-screen effects, drawn over render3d's frame in the order the scene lists
// them. It has no row and no server half: its numbers are the scene's `world.postprocess3d`, read off the
// page's own scene on its first tick. It builds on render3d, which it takes out of `plugins`, and throws
// when the scene does not name it.
//
//   effects         the effects, drawn first to last. Each is `{ on, <word>: { … } }`: `on`, whether it
//                   draws at first; `<word>`, which effect it is, and its numbers. One word an entry, and
//                   a word once a list.
//   mods.behaviors  the plugins that deliver the words. postprocess3d's own are in
//                   `postprocess3d.postprocess3d.ts`: `dof`, `aberration`, `vignette` and `dither`.
//
// It knows no effect. A word's owner delivers a Behavior:
//
//   stage   where it draws. `light`: render3d's `pass`, on the frame's light before the overlay, the bloom
//           and the tone mapping, with each pixel's depth. `screen`: render3d's `finish`, on the colours
//           the screen shows, in sRGB, after the tone mapping. Every `light` effect is drawn before any
//           `screen` one, so one listed after a `screen` one throws.
//   fields  each number it takes: `ok`, whether it can draw a value; `says`, what the value has to be, for
//           the throw; `slide`, a dev page's slider for it, [least, most, step]; `optional`, that a scene
//           may leave it out. A number missing, unknown or not `ok` throws, naming it.
//   ratio   the pixels render3d draws per canvas pixel while the effect is on, each shown as a hard square
//           (render3d's `ratio`, as `blocks`), or undefined for render3d's own. One effect of a list may
//           have it.
//   make    the pass, made of its numbers and render3d. Its `set(numbers)` is called with them all when
//           one is written. `Shaded` is the pass of an effect that is one fragment shader.
//
// The effects of a stage are handed to render3d together, in the list's order, the first time one of them
// is on, and never before: a scene whose effects all start off draws as it would without the plugin. From
// then on `enabled` is each one's `on`, and a pass that is not enabled is not drawn. The passes are
// render3d's to dispose once handed over.
//
// `words()` is the list's words, in order, and none before the first tick. `effect(word)` is that effect:
// its `on` and each of its numbers, read and written live, each written value checked as the scene's are.
// `slides(word)` is its numbers' sliders. Nothing written reaches the scene's own copy.
import type * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'
import type { Plugins } from '#engine/browser.ts'
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import type { render3d as Render3d } from '#plugins/render3d/render3d.plugin.ts'

type Render = ReturnType<typeof Render3d>
export type Numbers = Record<string, any>
export type Slide = [number, number, number]
export type Field = { ok: (v: unknown) => boolean; says: string; slide?: Slide; optional?: true }
export type Made = Pass & { set(numbers: Numbers): void }
export type Behavior = {
  stage: 'light' | 'screen'
  fields: Record<string, Field>
  ratio?: (numbers: Numbers) => number | undefined
  make(numbers: Numbers, render3d: Render): Made
}
export type Entry = { on: boolean } & Record<string, unknown>
export type Settings = { effects: Entry[] }
export type Live = { on: boolean } & Numbers

const VERTEX = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const STAGES = ['light', 'screen'] as const
const HAND = { light: 'pass', screen: 'finish' } as const

// The pass of an effect that is one fragment shader: `glsl`, its uniforms and its `main`, each number of
// the effect the uniform of its name but where `uniforms` says otherwise. It is handed `vUv`; `tColor`, the
// frame so far; `size`, the pixels drawn across and down; and, for a `light` effect, `metres(uv)`, how far
// in front of the camera what is drawn there stands. The composer's two targets each carry a depth, and
// after an odd number of passes (the AO, a fog) the one to be written carries the depth being read, which
// WebGL draws nothing for: then it is drawn on a target of its own and copied across.
export class Shaded extends Pass implements Made {
  depth: THREE.DepthTexture | null = null
  material: THREE.ShaderMaterial
  quad: FullScreenQuad
  private aside?: { target: THREE.WebGLRenderTarget; quad: FullScreenQuad; material: THREE.ShaderMaterial }
  private uniforms: (numbers: Numbers) => Numbers
  private render3d: Render

  constructor(render3d: Render, numbers: Numbers, glsl: string, uniforms: (numbers: Numbers) => Numbers = n => n) {
    super()
    this.render3d = render3d
    this.uniforms = uniforms
    this.material = new render3d.THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, size: { value: new render3d.THREE.Vector2(1, 1) }, near: { value: 0 }, far: { value: 0 },
        ...Object.fromEntries(Object.entries(uniforms(numbers)).map(([k, value]) => [k, { value }])),
      },
      vertexShader: VERTEX,
      fragmentShader: [
        '#include <packing>',
        'uniform sampler2D tColor;',
        'uniform sampler2D tDepth;',
        'uniform vec2 size;',
        'uniform float near;',
        'uniform float far;',
        'varying vec2 vUv;',
        'float metres(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }',
        glsl,
      ].join('\n'),
      depthTest: false,
      depthWrite: false,
    })
    this.quad = new FullScreenQuad(this.material)
  }

  set(numbers: Numbers) {
    for (const [k, value] of Object.entries(this.uniforms(numbers))) this.material.uniforms[k].value = value
  }

  setSize(width: number, height: number) {
    this.material.uniforms.size.value.set(width, height)
    this.aside?.target.setSize(width, height)
  }

  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const u = this.material.uniforms, camera = this.render3d.camera!
    u.tColor.value = read.texture
    u.tDepth.value = this.depth
    u.near.value = camera.near
    u.far.value = camera.far
    if (!this.depth || write.depthTexture !== this.depth) {
      renderer.setRenderTarget(this.renderToScreen ? null : write)
      this.quad.render(renderer)
      return
    }
    const { target, quad, material } = (this.aside ??= this.apart(write))
    renderer.setRenderTarget(target)
    this.quad.render(renderer)
    material.uniforms.tColor.value = target.texture
    // the depth on `write` is left for the effects after this one to read
    const was = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(write)
    quad.render(renderer)
    renderer.autoClear = was
  }

  private apart(write: THREE.WebGLRenderTarget) {
    const T = this.render3d.THREE
    const target = new T.WebGLRenderTarget(write.width, write.height, { type: write.texture.type, depthBuffer: false })
    const material = new T.ShaderMaterial({
      uniforms: { tColor: { value: null } },
      vertexShader: VERTEX,
      fragmentShader: 'uniform sampler2D tColor;\nvarying vec2 vUv;\nvoid main() { gl_FragColor = texture2D(tColor, vUv); }',
      depthTest: false,
      depthWrite: false,
    })
    return { target, material, quad: new FullScreenQuad(material) }
  }

  dispose() {
    this.aside?.target.dispose()
    this.aside?.material.dispose()
    this.aside?.quad.dispose()
    this.material.dispose()
    this.quad.dispose()
  }
}

type Held = { word: string; on: boolean; numbers: Numbers; behavior: Behavior; pass?: Made; live: Live }

const checkOn = (word: string, v: unknown) => {
  if (typeof v !== 'boolean') throw new Error(`postprocess3d ${word}'s on is ${v}, and it is true or false`)
}
const checkField = (word: string, k: string, f: Field, v: unknown) => {
  if (v === undefined && f.optional) return
  if (!f.ok(v)) throw new Error(`postprocess3d ${word}'s ${k} is ${JSON.stringify(v)}, and it is ${f.says}`)
}

export function postprocess3d() {
  let list: Held[] | undefined
  let r3: Render | undefined
  const handed = new Set<Behavior['stage']>()
  // The ratio render3d draws at for an effect, undefined while it draws at its own.
  let drawn: number | undefined

  // render3d made to draw as the list says now.
  const apply = () => {
    for (const stage of STAGES) {
      const mine = list!.filter(e => e.behavior.stage === stage)
      if (handed.has(stage) || !mine.some(e => e.on)) continue
      handed.add(stage)
      for (const e of mine) {
        e.pass = e.behavior.make(e.numbers, r3!)
        e.pass.enabled = e.on
        r3![HAND[stage]](`postprocess3d ${e.word}`, e.pass)
      }
    }
    for (const e of list!) if (e.pass) e.pass.enabled = e.on
    const sized = list!.find(e => e.on && e.behavior.ratio)
    const ratio = sized?.behavior.ratio!(sized.numbers)
    if (ratio === drawn) return
    drawn = ratio
    if (ratio === undefined) r3!.ratio()
    else r3!.ratio(ratio, 'blocks')
  }

  // The scene's list, every entry checked, throwing on the first that cannot be drawn.
  const read = (world: Record<string, any>): Held[] => {
    const s = world.postprocess3d as Settings | undefined
    if (!s) throw new Error('the scene names postprocess3d but gives no world.postprocess3d')
    if (!Array.isArray(s.effects)) throw new Error('world.postprocess3d has no effects, the list of what it draws')
    const behaviors: Record<string, Behavior> = Object.assign({}, ...modsOf<() => Record<string, Behavior>>(world, 'postprocess3d', 'behaviors').map(f => f()))
    const held: Held[] = []
    for (const [i, entry] of s.effects.entries()) {
      const words = Object.keys(entry).filter(k => k !== 'on')
      if (words.length !== 1) throw new Error(`postprocess3d effect ${i} names ${words.length ? words.join(' and ') : 'no effect'}, and an entry names one`)
      const [word] = words
      const behavior = behaviors[word]
      if (!behavior) throw new Error(`postprocess3d has no behavior for effect ${i}, of the word ${word}: no plugin world.postprocess3d.mods.behaviors names delivers it`)
      if (held.some(e => e.word === word)) throw new Error(`postprocess3d lists ${word} twice`)
      checkOn(word, entry.on)
      const numbers = structuredClone(entry[word]) as Numbers
      for (const [k, f] of Object.entries(behavior.fields)) checkField(word, k, f, numbers[k])
      for (const k of Object.keys(numbers)) if (!behavior.fields[k]) throw new Error(`postprocess3d ${word} has ${k}, which it does not know: it knows ${Object.keys(behavior.fields).join(', ')}`)
      const before = held.find(e => STAGES.indexOf(e.behavior.stage) > STAGES.indexOf(behavior.stage))
      if (before) throw new Error(`postprocess3d lists ${word} after ${before.word}, and ${word} is drawn on the light, before the tone mapping, which ${before.word} is drawn after`)
      const sized = behavior.ratio && held.find(e => e.behavior.ratio)
      if (sized) throw new Error(`postprocess3d lists ${sized.word} and ${word}, and each sets the pixels drawn`)
      const e: Held = { word, on: entry.on, numbers, behavior, live: {} as Live }
      Object.defineProperty(e.live, 'on', { enumerable: true, get: () => e.on, set: v => { checkOn(word, v); e.on = v; apply() } })
      for (const [k, f] of Object.entries(behavior.fields)) {
        Object.defineProperty(e.live, k, {
          enumerable: true,
          get: () => e.numbers[k],
          set: v => { checkField(word, k, f, v); e.numbers[k] = v; e.pass?.set(e.numbers); apply() },
        })
      }
      held.push(e)
    }
    return held
  }

  const found = (word: string) => {
    const e = list?.find(e => e.word === word)
    if (!e) throw new Error(`postprocess3d has no effect ${word}: ${list ? `the scene lists ${list.map(e => e.word).join(', ') || 'none'}` : 'it has not ticked yet'}`)
    return e
  }

  return {
    words: (): string[] => (list ?? []).map(e => e.word),
    effect: (word: string): Live => found(word).live,
    slides: (word: string): Record<string, Slide> =>
      Object.fromEntries(Object.entries(found(word).behavior.fields).flatMap(([k, f]) => (f.slide ? [[k, f.slide]] : []))),
    tick(plugins: Plugins) {
      if (list) return
      if (!plugins.render3d) throw new Error('postprocess3d needs render3d, which this scene does not name')
      list = read(plugins.wire.scene.world ?? {})
      r3 = plugins.render3d as Render
      apply()
    },
  }
}
