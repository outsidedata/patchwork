// drone3d's mod for postprocess3d: the word `signal`, a drone's analog video on a bad link, on the screen's colours. A scene
// that names `drone3d` in `world.postprocess3d.mods.behaviors` has it.
//
// It draws what it is told and decides nothing. drone3d hands it every number each frame (`drone3d.signal.ts`), so a scene
// lists it with none:
//   loss   how much of the signal is lost now, 0 to 1. With none lost the picture is as it was.
//   snow   how much of the picture static covers with all of it lost, 0 to 1.
//   tear   how far a line of the picture slides sideways then, a share of the picture's width.
//   bleed  how far the colour smears then, a share of the picture's width.
//   chop   the seconds a picture is held now before the next one is let through, give or take half. 0 holds none.
import type * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { Shaded, type Behavior, type Field, type Numbers } from '#plugins/postprocess3d/postprocess3d.plugin.ts'

const number = (says: string, least: number, most: number): Field =>
  ({ says, optional: true, ok: v => typeof v === 'number' && v >= least && v <= most })

const GLSL = /* glsl */ `
uniform float time;
uniform float loss;
uniform float snow;
uniform float tear;
uniform float bleed;
const float LINES = 288.0; // of an analog picture
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.0); }
float wave(float x, float s) { float i = floor(x), f = fract(x); return mix(hash(vec2(i, s)), hash(vec2(i + 1.0, s)), f * f * (3.0 - 2.0 * f)); }
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
void main() {
  float tick = mod(floor(time * 30.0), 997.0), line = floor(vUv.y * LINES);
  // bands of lines slide sideways together, and each line shakes a little by itself
  float band = wave(line / 14.0, tick);
  float slide = (smoothstep(0.6, 1.0, band) + 0.08 * (hash(vec2(line, tick + 3.0)) - 0.5)) * tear * loss;
  // the picture is thrown over at its foot, where a receiver finds the next one
  slide += tear * loss * smoothstep(0.06, 0.0, vUv.y);
  vec2 uv = vec2(fract(vUv.x + slide), vUv.y);
  float light = dot(texture2D(tColor, uv).rgb, LUMA);
  // the colour is coarser than the light, and lags behind it
  vec3 colour = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    vec3 c = texture2D(tColor, vec2(clamp(uv.x - bleed * loss * float(i) / 4.0, 0.0, 1.0), uv.y)).rgb;
    colour += (c - dot(c, LUMA)) / 5.0;
  }
  vec3 seen = light + colour * (1.0 - 0.8 * loss);
  // static, in dashes along the lines, thickest in the bands that slide
  float dash = hash(vec2(floor(vUv.x * 420.0) + tick * 7.0, line + tick * 13.0));
  float cover = clamp(snow * loss * (0.35 + 0.65 * band), 0.0, 1.0);
  seen = mix(seen, vec3(dash), cover);
  // short streaks of white along a few lines
  seen += step(1.0 - 0.06 * loss, hash(vec2(line, tick + 11.0))) * step(0.8, wave(vUv.x * 45.0, line + tick)) * snow;
  seen *= 1.0 - 0.12 * loss * hash(vec2(tick, 5.0));
  seen *= 1.0 - 0.06 * loss * (1.0 - cos(vUv.y * LINES * 6.2831853));
  gl_FragColor = vec4(clamp(seen, 0.0, 1.0), 1.0);
}`

class Signal extends Shaded {
  private three: typeof THREE
  private numbers: Numbers
  private held?: THREE.WebGLRenderTarget // the picture being held
  private until = 0 // when the next one is let through
  private copy: { material: THREE.ShaderMaterial; quad: FullScreenQuad }

  constructor(render3d: ConstructorParameters<typeof Shaded>[0], numbers: Numbers) {
    super(render3d, numbers, GLSL, ({ loss, snow, tear, bleed }) => ({ loss, snow, tear, bleed, time: 0 }))
    this.numbers = numbers
    const material = new render3d.THREE.ShaderMaterial({
      uniforms: { tColor: { value: null } },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tColor;\nvarying vec2 vUv;\nvoid main() { gl_FragColor = texture2D(tColor, vUv); }',
      depthTest: false,
      depthWrite: false,
    })
    this.copy = { material, quad: new FullScreenQuad(material) }
    this.three = render3d.THREE
  }

  setSize(width: number, height: number) {
    super.setSize(width, height)
    this.held?.setSize(width, height)
    this.until = 0
  }

  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const t = performance.now() / 1000, { chop } = this.numbers
    this.material.uniforms.time.value = t
    if (!chop) {
      this.until = 0
      return super.render(renderer, write, read)
    }
    if (t >= this.until) {
      this.until = t + chop * (0.5 + Math.random())
      this.held ??= new this.three.WebGLRenderTarget(read.width, read.height, { type: read.texture.type, depthBuffer: false })
      this.copy.material.uniforms.tColor.value = read.texture
      renderer.setRenderTarget(this.held)
      this.copy.quad.render(renderer)
    }
    super.render(renderer, write, this.held!)
  }

  dispose() {
    super.dispose()
    this.held?.dispose()
    this.copy.material.dispose()
    this.copy.quad.dispose()
  }
}

const signal: Behavior = {
  stage: 'screen',
  fields: {
    loss: number('from 0 to 1', 0, 1),
    snow: number('from 0 to 1', 0, 1),
    tear: number('a share of the width from 0 to 0.5', 0, 0.5),
    bleed: number('a share of the width from 0 to 0.1', 0, 0.1),
    chop: number('seconds from 0 to 1', 0, 1),
  },
  make: (numbers, render3d) => new Signal(render3d, numbers),
}

export const behaviors = (): Record<string, Behavior> => ({ signal })
