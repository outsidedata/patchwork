// supershader3d's cost view: the frame painted as heat by what it costs the GPU to draw, switched by
// `uniforms.lookCost` (0 off, 1 material cost, 2 overdraw, 3 triangles), its numbers `world.supershader3d.cost`.
//
// The measuring. The first time the switch goes above 0, and again on `measure()`, each material of the looks file is
// timed on the page's own GPU with WebGL2's timer queries (`EXT_disjoint_timer_query_webgl2`): a quad wearing its
// call's own material, so its own program, lights3d's splices and three's lights as the scene has them, each vertex
// tagged with the material's number, is put `measure.distance` metres in front of the camera filling its view, every
// other mesh, point, line and sprite hidden for the time, and drawn `measure.draws` times into a target
// `measure.size` pixels square inside one query; that is done `measure.rounds` times and the middle round kept. Its
// cost is that time over the pixels drawn, in milliseconds per million pixels. For the timing only the quad is drawn
// with every pixel added in (one plus one) and no depth, so a tile GPU (Apple's) can throw away none of the draws as
// hidden behind the next, and three's shadow maps are not drawn again. A plain unlit quad is timed the same way first,
// the baseline. `measure.perFrame` materials are started a frame and each is read back on a later one; a round the
// GPU says was disjoint is run again. A page whose WebGL has no timer queries measures nothing and says so.
//
// The cost pass. While the switch is above 0 the scene's outermost draw draws the scene again first, through the
// camera that draws it, into one half-float target the drawing buffer's size, every mesh in a cost material: a
// supershader3d material's mesh writes its material's measured cost (red) and a one (green), every other mesh a one in
// blue, and every mesh the length in pixels of the triangle edges there (alpha); points, lines and sprites are left
// out. Each cost material keeps its mesh's own material's side, see-through-ness, depth test and depth write, so three
// sorts and tests them as it does the scene. In overdraw every pixel is added in, so a pixel holds the sum of every
// shade that passed the depth test, in the scene's own order; elsewhere the nearest wins. A tile GPU throws away some
// of an opaque surface hidden behind another before shading it, so overdraw shows what a GPU that does not would
// shade. A mesh posed by a `surfaced` material's own vertex code is drawn unposed, as the glowmap draws it.
//
// The triangles. The first time the triangles setting meets a geometry it gives it `costEdge`, at each vertex the
// mean length of the triangle edges that meet there, which the pass scales by the mesh's own scale and turns into
// pixels at the fragment's distance. That is the per-vertex cost: a triangle shorter than a pixel or two is shaded
// four pixels at a time for the one it covers, and its vertices are run all the same.
//
// The heat. A render3d finish pass, after the tone mapping, so no AO, bloom or tone mapping bends the colours,
// paints the target over the frame: in material cost and overdraw `colours` from `scale` (or `overdraw`) cold to hot,
// `unmeasured` while the materials have no time, `other` where only another plugin's mesh drew; in triangles
// `colours` from `triangles[1]` pixels (cold) to `triangles[0]` (hot); `empty` where nothing drew.
import type * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'
import { VERTEX } from './supershader3d.glowmap.ts'
import type { Call, Looks } from './supershader3d.plugin.ts'

type RGB = [number, number, number]
export type CostSettings = {
  scale: [number, number]
  overdraw: [number, number]
  triangles: [number, number]
  colours: RGB[]
  other: RGB
  unmeasured: RGB
  empty: RGB
  measure: { size: number; draws: number; rounds: number; distance: number; perFrame: number }
}
// What has been measured: each material of the file in its order, its milliseconds per million pixels once timed.
export type Costs = {
  state: 'idle' | 'measuring' | 'done' | 'unavailable'
  why?: string
  baseline?: number
  materials: { name: string; look: string; call: Call; ms?: number }[]
}
export type Mode = 0 | 1 | 2 | 3

const rgb = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && n >= 0 && n <= 1)
const whole = (v: unknown) => Number.isInteger(v) && (v as number) >= 1

// `world.supershader3d.cost`, checked: throws naming the first field it cannot draw with.
export function checkedCost(s: unknown): CostSettings {
  if (!s || typeof s !== 'object') throw new Error('supershader3d: lookCost needs world.supershader3d.cost, which this scene does not give')
  const c = s as CostSettings
  for (const k of ['scale', 'overdraw'] as const) {
    const v = c[k]
    if (!(Array.isArray(v) && v.length === 2 && v[0] >= 0 && v[1] > v[0])) throw new Error(`supershader3d cost ${k} ${JSON.stringify(v)} is not [cold, hot] with 0 <= cold < hot`)
  }
  const t = c.triangles
  if (!(Array.isArray(t) && t.length === 2 && t[0] > 0 && t[1] > t[0])) throw new Error(`supershader3d cost triangles ${JSON.stringify(t)} is not [hot, cold] pixels with 0 < hot < cold`)
  if (!(Array.isArray(c.colours) && c.colours.length >= 2 && c.colours.length <= 8 && c.colours.every(rgb))) throw new Error(`supershader3d cost colours ${JSON.stringify(c.colours)} is not 2 to 8 [r, g, b] from 0 to 1`)
  for (const k of ['other', 'unmeasured', 'empty'] as const) if (!rgb(c[k])) throw new Error(`supershader3d cost ${k} ${JSON.stringify(c[k])} is not [r, g, b] from 0 to 1`)
  const m = c.measure
  if (!m || typeof m !== 'object') throw new Error('supershader3d cost measure is not { size, draws, rounds, distance, perFrame }')
  for (const k of ['size', 'draws', 'rounds', 'perFrame'] as const) if (!whole(m[k])) throw new Error(`supershader3d cost measure ${k} ${m[k]} is not a whole number from 1`)
  if (!(m.distance > 0)) throw new Error(`supershader3d cost measure distance ${m.distance} is not above 0`)
  return c
}

// The materials most costly first, the unmeasured last, each `{ name, look, call, ms }`.
export const ranked = (c: Costs) => [...c.materials].sort((a, b) => (b.ms ?? -1) - (a.ms ?? -1))

// The middle of a round's times.
export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

// At each vertex, the mean length of the triangle edges meeting there.
export function edges(position: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }, index: ArrayLike<number> | null) {
  const n = position.count
  const sum = new Float32Array(n), count = new Uint32Array(n)
  const tris = index ? index.length / 3 : n / 3
  const at = (t: number, k: number) => (index ? index[t * 3 + k] : t * 3 + k)
  const len = (a: number, b: number) => Math.hypot(position.getX(a) - position.getX(b), position.getY(a) - position.getY(b), position.getZ(a) - position.getZ(b))
  for (let t = 0; t < tris; t++) {
    const a = at(t, 0), b = at(t, 1), c = at(t, 2)
    const ab = len(a, b), bc = len(b, c), ca = len(c, a)
    sum[a] += ab + ca; sum[b] += ab + bc; sum[c] += bc + ca
    count[a] += 2; count[b] += 2; count[c] += 2
  }
  for (let i = 0; i < n; i++) sum[i] = count[i] ? sum[i] / count[i] : 0
  return sum
}

// The pass's vertex side: the glowmap's, with the edge length at the vertex in world metres.
export const VERT = (looks?: Looks) => {
  const v = VERTEX(looks)
  if (!v.includes('varying vec3 glView;') || !v.includes('glView = mvPosition.xyz;')) throw new Error('supershader3d cost: the glowmap\'s vertex side has no glView to follow')
  return v
    .replace('varying vec3 glView;', 'varying vec3 glView;\n  attribute float costEdge;\n  varying float cEdge;')
    .replace('glView = mvPosition.xyz;', `glView = mvPosition.xyz;
    float cScale = length( ( modelMatrix * vec4( 1.0, 0.0, 0.0, 0.0 ) ).xyz );
    #ifdef USE_INSTANCING
      cScale *= length( instanceMatrix[ 0 ].xyz );
    #endif
    cEdge = costEdge * cScale;`)
}

// The looks' own declaration of `vLookId`, as their vertex side writes it.
export const idLine = (looks: Looks) => {
  const m = looks.vertexPars.match(/^(?:flat )?varying \S+ vLookId;/m)
  if (!m) throw new Error('supershader3d cost: the looks\' vertex side declares no vLookId')
  return m[0]
}

// A supershader3d mesh's pixel: its material's cost, a one in green, the edge in pixels.
export const OURS = (looks: Looks) => `
  ${idLine(looks)}
  varying vec3 glView;
  varying float cEdge;
  uniform highp sampler2D costTable;
  uniform float costPixel;
  void main() {
    float ms = texelFetch( costTable, ivec2( int( vLookId + 0.5 ), 0 ), 0 ).r;
    gl_FragColor = vec4( ms, 1.0, 0.0, cEdge / max( - glView.z * costPixel, 1e-6 ) );
  }`

// Every other mesh's pixel: a one in blue, the edge in pixels.
export const OTHER = `
  varying vec3 glView;
  varying float cEdge;
  uniform float costPixel;
  void main() { gl_FragColor = vec4( 0.0, 0.0, 1.0, cEdge / max( - glView.z * costPixel, 1e-6 ) ); }`

const QUAD = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }'

// The target painted as heat.
export const HEAT = `
  uniform highp sampler2D costMap;
  uniform int costMode;
  uniform vec2 costEnds;
  uniform vec3 costStops[ 8 ];
  uniform int costCount;
  uniform vec3 costOther;
  uniform vec3 costUnmeasured;
  uniform vec3 costEmpty;
  uniform float costReady;
  varying vec2 vUv;
  vec3 heat( float t ) {
    float x = clamp( t, 0.0, 1.0 ) * float( costCount - 1 );
    int i = min( int( floor( x ) ), costCount - 2 );
    return mix( costStops[ i ], costStops[ i + 1 ], x - float( i ) );
  }
  void main() {
    vec4 c = texture2D( costMap, vUv );
    vec3 o = costEmpty;
    if ( costMode == 3 ) {
      if ( c.g + c.b > 0.0 ) o = heat( ( costEnds.y - c.a ) / ( costEnds.y - costEnds.x ) );
    } else if ( c.g > 0.0 ) {
      o = costReady > 0.5 ? heat( ( c.r - costEnds.x ) / ( costEnds.y - costEnds.x ) ) : costUnmeasured;
    } else if ( c.b > 0.0 ) o = costOther;
    gl_FragColor = vec4( o, 1.0 );
  }`

// The heat, drawn over the tone-mapped frame by render3d's `finish`.
export class Heat extends Pass {
  material: THREE.ShaderMaterial
  quad: FullScreenQuad
  constructor(T: typeof THREE) {
    super()
    this.material = new T.ShaderMaterial({
      vertexShader: QUAD, fragmentShader: HEAT, depthTest: false, depthWrite: false,
      uniforms: {
        costMap: { value: null }, costMode: { value: 1 }, costEnds: { value: new T.Vector2() },
        costStops: { value: Array.from({ length: 8 }, () => new T.Vector3()) }, costCount: { value: 2 },
        costOther: { value: new T.Vector3() }, costUnmeasured: { value: new T.Vector3() }, costEmpty: { value: new T.Vector3() },
        costReady: { value: 0 },
      },
    })
    this.quad = new FullScreenQuad(this.material)
  }
  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget) {
    renderer.setRenderTarget(this.renderToScreen ? null : write)
    this.quad.render(renderer)
  }
  dispose() {
    this.material.dispose()
    this.quad.dispose()
  }
}

type Job = { id: number; query?: WebGLQuery }

// The cost view of one looks file: `own()` the materials supershader3d made, `callMaterial(call)` each call's.
export function makeCost(T: typeof THREE, settings: CostSettings, looks: Looks, uniforms: Record<string, THREE.IUniform>, own: () => Set<THREE.Material>, callMaterial: (call: Call) => THREE.Material | undefined) {
  const s = settings
  const n = looks.materials.length
  const costs: Costs = { state: 'idle', materials: looks.materials.map(m => ({ name: m.name, look: m.look, call: m.call })) }
  const table = new T.DataTexture(new Float32Array(Math.max(n, 1) * 4), Math.max(n, 1), 1, T.RGBAFormat, T.FloatType)
  table.magFilter = table.minFilter = T.NearestFilter
  table.generateMipmaps = false
  table.needsUpdate = true
  const pixel = { value: 0 }
  const heat = new Heat(T)
  const size = new T.Vector2()
  let screen: THREE.WebGLRenderTarget | undefined
  const mats = new Map<string, THREE.ShaderMaterial>()
  const edged = new WeakSet<THREE.BufferGeometry>()

  // the measuring: the jobs to start, the ones started and not read, each material's rounds
  let todo: Job[] = []
  const pending: Job[] = []
  let rounds = new Map<number, number[]>()
  let quad: THREE.Mesh | undefined
  let plain: THREE.MeshBasicMaterial | undefined
  let measured: THREE.WebGLRenderTarget | undefined

  function costMaterial(ours: boolean, of: THREE.Material, mode: Mode) {
    const key = `${ours}|${of.side}|${of.transparent}|${of.depthTest}|${of.depthWrite}|${mode === 2}`
    let m = mats.get(key)
    if (!m) {
      m = new T.ShaderMaterial({
        vertexShader: VERT(ours ? looks : undefined), fragmentShader: ours ? OURS(looks) : OTHER,
        uniforms: ours ? { ...uniforms, costTable: { value: table }, costPixel: pixel } : { costPixel: pixel },
        side: of.side, transparent: of.transparent, depthTest: of.depthTest, depthWrite: of.depthWrite,
      })
      if (mode === 2) {
        m.blending = T.CustomBlending
        m.blendSrc = m.blendDst = T.OneFactor
        m.blendSrcAlpha = m.blendDstAlpha = T.OneFactor
        m.blendEquation = T.AddEquation
      } else m.blending = T.NoBlending
      mats.set(key, m)
    }
    return m
  }

  function edge(g: THREE.BufferGeometry) {
    if (edged.has(g) || g.attributes.costEdge) return
    const p = g.attributes.position
    if (!p) return
    g.setAttribute('costEdge', new T.BufferAttribute(edges(p, g.index ? g.index.array : null), 1))
    edged.add(g)
  }

  function start() {
    costs.materials.forEach(m => delete m.ms)
    delete costs.baseline
    delete costs.why
    rounds = new Map()
    todo = []
    for (let r = 0; r < s.measure.rounds; r++) for (let id = -1; id < n; id++) todo.push({ id })
    costs.state = 'measuring'
    uniformsOf(heat).costReady.value = 0
  }

  const uniformsOf = (h: Heat) => h.material.uniforms

  // The quad the materials are timed on, made once.
  function made() {
    if (quad) return quad
    const g = new T.PlaneGeometry(1, 1)
    g.setAttribute('lookId', new T.BufferAttribute(new Float32Array(4), 1))
    g.setAttribute('lookInfo', new T.BufferAttribute(new Float32Array(12), 3))
    quad = new T.Mesh(g)
    quad.frustumCulled = false
    plain = new T.MeshBasicMaterial({ color: 0x808080 })
    return quad
  }

  // The quad, its lookId the job's material, in front of `camera` filling its view.
  function place(camera: THREE.PerspectiveCamera, id: number) {
    const quad = made()
    const g = quad.geometry
    ;(g.attributes.lookId.array as Float32Array).fill(Math.max(id, 0))
    const info = g.attributes.lookInfo.array as Float32Array
    for (let v = 0; v < 4; v++) info.set([Math.max(id, 0), 0, 0], v * 3)
    g.attributes.lookId.needsUpdate = g.attributes.lookInfo.needsUpdate = true
    const d = s.measure.distance
    const h = 2 * d * Math.tan(((camera.fov ?? 60) * Math.PI) / 360) * 1.5
    camera.getWorldPosition(quad.position)
    camera.getWorldQuaternion(quad.quaternion)
    quad.position.add(new T.Vector3(0, 0, -d).applyQuaternion(quad.quaternion))
    quad.scale.set(h * Math.max(camera.aspect ?? 1, 1), h, 1)
    // uv in metres
    const uv = g.attributes.uv.array as Float32Array
    const base = [0, 1, 1, 1, 0, 0, 1, 0]
    for (let i = 0; i < 8; i++) uv[i] = base[i] * (i % 2 ? quad.scale.y : quad.scale.x)
    g.attributes.uv.needsUpdate = true
    quad.updateMatrixWorld(true)
    const material = id < 0 ? plain! : callMaterial(looks.materials[id].call)
    if (!material) throw new Error(`supershader3d cost: the call ${looks.materials[id].call} of material ${looks.materials[id].name} has no material`)
    quad.material = material
    return material
  }

  // Up to `perFrame` jobs started and every finished one read back.
  function measuring(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const gl = renderer.getContext() as WebGL2RenderingContext
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    if (!ext) {
      costs.state = 'unavailable'
      costs.why = 'this page\'s WebGL has no EXT_disjoint_timer_query_webgl2, so the GPU cannot be timed'
      return
    }
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT)
    for (let i = pending.length - 1; i >= 0; i--) {
      const job = pending[i]
      if (!gl.getQueryParameter(job.query!, gl.QUERY_RESULT_AVAILABLE)) continue
      pending.splice(i, 1)
      const ns = gl.getQueryParameter(job.query!, gl.QUERY_RESULT) as number
      gl.deleteQuery(job.query!)
      if (disjoint) { todo.push({ id: job.id }); continue }
      const mpx = (s.measure.draws * s.measure.size * s.measure.size) / 1e6
      const list = rounds.get(job.id) ?? []
      list.push(ns / 1e6 / mpx)
      rounds.set(job.id, list)
    }
    if (todo.length) {
      const jobs = todo.splice(0, s.measure.perFrame)
      if (!measured || measured.width !== s.measure.size) {
        measured?.dispose()
        measured = new T.WebGLRenderTarget(s.measure.size, s.measure.size, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false })
      }
      alone(renderer, scene, () => {
        renderer.setRenderTarget(measured!)
        for (const job of jobs) {
          const m = place(camera, job.id)
          const was = { blending: m.blending, blendSrc: m.blendSrc, blendDst: m.blendDst, blendEquation: m.blendEquation, depthTest: m.depthTest, depthWrite: m.depthWrite }
          Object.assign(m, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation, depthTest: false, depthWrite: false })
          try {
            // drawn once untimed, so a program still to compile (the baseline's) is not in the time
            renderer.render(scene, camera)
            const q = gl.createQuery()!
            gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
            for (let k = 0; k < s.measure.draws; k++) renderer.render(scene, camera)
            gl.endQuery(ext.TIME_ELAPSED_EXT)
            job.query = q
            pending.push(job)
          } finally {
            Object.assign(m, was)
          }
        }
      }, made())
    }
    if (!todo.length && !pending.length) {
      const data = table.image.data as Float32Array
      costs.baseline = median(rounds.get(-1) ?? [0])
      costs.materials.forEach((m, id) => {
        m.ms = median(rounds.get(id) ?? [0])
        data[id * 4] = m.ms
      })
      table.needsUpdate = true
      costs.state = 'done'
      uniformsOf(heat).costReady.value = 1
    }
  }

  // `draw` with every mesh, point, line and sprite of `scene` hidden but `keep`, and three's shadow maps, the scene's
  // hooks, backdrop and fog let alone; everything put back after.
  function alone(renderer: THREE.WebGLRenderer, scene: THREE.Scene, draw: () => void, keep: THREE.Object3D) {
    const hidden: THREE.Object3D[] = []
    scene.traverseVisible(o => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) hidden.push(o)
    })
    for (const o of hidden) o.visible = false
    scene.add(keep)
    const { onBeforeRender, onAfterRender, background, environment, fog, overrideMaterial } = scene
    const auto = renderer.shadowMap.autoUpdate, needs = renderer.shadowMap.needsUpdate
    Object.assign(scene, { onBeforeRender: () => {}, onAfterRender: () => {}, background: null, environment: null, fog: null, overrideMaterial: null })
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = false
    try {
      draw()
    } finally {
      scene.remove(keep)
      for (const o of hidden) o.visible = true
      Object.assign(scene, { onBeforeRender, onAfterRender, background, environment, fog, overrideMaterial })
      renderer.shadowMap.autoUpdate = auto
      renderer.shadowMap.needsUpdate = needs
    }
  }

  // The heat's numbers for `mode`.
  function paint(mode: Mode) {
    const u = uniformsOf(heat)
    u.costMode.value = mode
    const ends = mode === 1 ? s.scale : mode === 2 ? s.overdraw : s.triangles
    ;(u.costEnds.value as THREE.Vector2).set(ends[0], ends[1])
    s.colours.forEach((c, i) => (u.costStops.value[i] as THREE.Vector3).set(c[0], c[1], c[2]))
    u.costCount.value = s.colours.length
    ;(u.costOther.value as THREE.Vector3).fromArray(s.other)
    ;(u.costUnmeasured.value as THREE.Vector3).fromArray(s.unmeasured)
    ;(u.costEmpty.value as THREE.Vector3).fromArray(s.empty)
  }

  return {
    pass: heat,
    costs: () => costs,
    measure: start,
    // This frame: the measuring carried on, then the scene drawn into the cost target through `camera`. Every number
    // of `cost` is read each frame.
    draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, mode: Mode) {
      if (mode === 0) return
      if (costs.state === 'idle') start()
      const was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel()
      const auto = renderer.autoClear
      const clear = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha()
      renderer.autoClear = false
      try {
        if (costs.state === 'measuring') measuring(renderer, scene, camera as THREE.PerspectiveCamera)
        renderer.getDrawingBufferSize(size)
        if (!screen || screen.width !== size.x || screen.height !== size.y) {
          screen?.dispose()
          screen = new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, depthBuffer: true })
        }
        const p = (camera as THREE.PerspectiveCamera).projectionMatrix.elements
        // the world's height a pixel covers a metre away
        pixel.value = 2 / (p[5] * size.y)
        const mine = own()
        const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []
        const hidden: THREE.Object3D[] = []
        scene.traverseVisible(o => {
          const m = o as THREE.Mesh
          if (m.isMesh) {
            if (mode === 3) edge(m.geometry)
            swapped.push([m, m.material])
            const pick = (x: THREE.Material) => costMaterial(mine.has(x), x, mode)
            m.material = Array.isArray(m.material) ? m.material.map(pick) : pick(m.material)
          } else if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) {
            o.visible = false
            hidden.push(o)
          }
        })
        const { onBeforeRender, onAfterRender, background, environment, fog, overrideMaterial } = scene
        Object.assign(scene, { onBeforeRender: () => {}, onAfterRender: () => {}, background: null, environment: null, fog: null, overrideMaterial: null })
        renderer.setRenderTarget(screen)
        renderer.setClearColor(0x000000, 0)
        renderer.clear()
        try {
          renderer.render(scene, camera)
        } finally {
          for (const [m, w] of swapped) m.material = w
          for (const o of hidden) o.visible = true
          Object.assign(scene, { onBeforeRender, onAfterRender, background, environment, fog, overrideMaterial })
        }
        uniformsOf(heat).costMap.value = screen.texture
        paint(mode)
      } finally {
        renderer.setClearColor(clear, alpha)
        renderer.autoClear = auto
        renderer.setRenderTarget(was, face, level)
      }
    },
    // Everything made but the heat pass, which render3d holds and disposes.
    dispose() {
      screen?.dispose()
      measured?.dispose()
      table.dispose()
      for (const m of mats.values()) m.dispose()
      mats.clear()
      quad?.geometry.dispose()
      plain?.dispose()
    },
  }
}
