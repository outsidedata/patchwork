// A look (`Look`, `world3d.rooms.ts`), laid on the frame every frame after whatever sets the frame's light (skydome3d
// sets its exposure, its fog and its lights each frame) and before render3d draws: the camera's room's, or the scene's
// indoor or outdoor one (`world3d.plugin.ts`, The look). `looked(three, scene, pass)` makes it, handed render3d's THREE
// and scene and its `pass`; `lay(renderer, look)` lays the look on the frame:
//   exposure  the frame's exposure times it: the renderer's `toneMappingExposure` as the scene left it this frame.
//   ambient   one AmbientLight of its colour and intensity, world3d's own.
//   sky       every DirectionalLight and HemisphereLight of the scene but world3d's own (each named `world3d ...`: its
//             ambient), and the scene's
//             `environmentIntensity`, times it: the light of the sky and the sun. 0 is none of it reaching in, and then
//             the shadow map of each of those DirectionalLights that casts one is not drawn (three's `shadow.autoUpdate`
//             false).
//   fog       the scene's fog, a FogExp2, of its colour and density: the scene's own fog where it has one, world3d's
//             own put on it where it has none. A colour of `sky` leaves the scene's fog the colour the sky gives it.
//   grade     a pass (render3d's `pass`, `world3d grade`) on the frame's light before its tone mapping: each colour
//             times `tint`, its saturation scaled by `saturation` about its luminance, and its contrast by `contrast`
//             about mid grey (0.18).
// A value the scene sets each frame is read again each frame: what it holds when `lay` comes is the scene's, unless it
// is what `lay` wrote the frame before, and then the scene's is the one before that.
import type * as THREE from 'three'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import type { Look } from './world3d.rooms.ts'
import type { Effect } from '#plugins/render3d/render3d.plugin.ts'

const MID = 0.18

const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    tint: { value: null as unknown },
    saturation: { value: 1 },
    contrast: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: [
    'uniform sampler2D tDiffuse; uniform vec3 tint; uniform float saturation; uniform float contrast; varying vec2 vUv;',
    'void main() {',
    '  vec4 c = texture2D(tDiffuse, vUv);',
    '  vec3 v = c.rgb * tint;',
    '  float l = dot(v, vec3(0.2126, 0.7152, 0.0722));',
    '  v = mix(vec3(l), v, saturation);',
    `  v = max(${MID.toFixed(2)} * pow(max(v, vec3(0.0)) / ${MID.toFixed(2)}, vec3(contrast)), vec3(0.0));`,
    '  gl_FragColor = vec4(v, c.a);',
    '}',
  ].join('\n'),
}

export function looked(three: typeof THREE, scene: THREE.Scene, pass: (key: string, effect: Effect) => void) {
  const ambient = new three.AmbientLight(0xffffff, 0)
  ambient.name = 'world3d ambient'
  scene.add(ambient)
  const fog = new three.FogExp2(0xffffff, 0)
  const grade = new ShaderPass({ ...GRADE, uniforms: { ...GRADE.uniforms, tint: { value: new three.Color(1, 1, 1) } } })
  pass('world3d grade', grade as Effect)
  const tint = grade.uniforms.tint.value as THREE.Color

  // each value the scene sets, and what was written over it the frame before
  const wrote = new Map<object, { key: string; scene: any; wrote: any }[]>()
  // a value written over: what `to` makes of the scene's value
  const over = (o: Record<string, any>, key: string, to: (scene: any) => any) => {
    let list = wrote.get(o)
    if (!list) wrote.set(o, list = [])
    let w = list.find(x => x.key === key)
    if (!w) list.push(w = { key, scene: o[key], wrote: NaN })
    if (o[key] !== w.wrote) w.scene = o[key]
    o[key] = w.wrote = to(w.scene)
  }
  const colour = new three.Color()

  return {
    lay(renderer: THREE.WebGLRenderer | undefined, look: Look) {
      if (renderer) over(renderer, 'toneMappingExposure', v => v * look.exposure)
      ambient.color.set(look.ambient.color)
      ambient.intensity = look.ambient.intensity
      scene.traverse(o => {
        if (o.name.startsWith('world3d ')) return
        if ((o as THREE.DirectionalLight).isDirectionalLight || (o as THREE.HemisphereLight).isHemisphereLight) over(o, 'intensity', v => v * look.sky)
        // with none of the sky's light reaching in, its shadow maps are not drawn
        const shadow = (o as THREE.DirectionalLight).isDirectionalLight && (o as THREE.DirectionalLight).castShadow ? (o as THREE.DirectionalLight).shadow : undefined
        if (shadow) over(shadow as unknown as Record<string, any>, 'autoUpdate', on => (look.sky === 0 ? false : on))
      })
      over(scene, 'environmentIntensity', v => v * look.sky)
      if (!scene.fog) scene.fog = fog
      const f = scene.fog as THREE.FogExp2
      // the fog's colour, each of its three numbers, and its density written over as the frame's other values are
      const sky = look.fog.color === 'sky'
      if (!sky) colour.set(look.fog.color)
      over(f.color, 'r', v => (sky ? v : colour.r))
      over(f.color, 'g', v => (sky ? v : colour.g))
      over(f.color, 'b', v => (sky ? v : colour.b))
      over(f, 'density', () => look.fog.density)
      tint.set(look.grade.tint)
      grade.uniforms.saturation.value = look.grade.saturation
      grade.uniforms.contrast.value = look.grade.contrast
    },
    close() {
      scene.remove(ambient)
      ambient.dispose()
      if (scene.fog === fog) scene.fog = null
    },
  }
}
