// The browser half of pbd3d (`pbd3d.sim.ts`, whose header says every field of `world.pbd3d`): the grains on
// the GPU, moved each frame and drawn. Nothing of it is on a row and nothing goes up the wire: every page
// moves its own.
//
// Each frame, in its `afterTick`, it fills every pour its `pours` mods hand that it has not filled (by `id`),
// then moves the grains to the moment the frame draws, `(wire.n − 1 + wire.between) × dt`, at most `most`
// seconds past where they were, in equal substeps no longer than `substep`. A substep is PREDICT, CLEAR and
// BIN for each of the grid's slots, `iterations` rounds of SOLVE and FINISH (`glsl.ts`). The blocks of
// `world.pbd3d.blocks` are filled the first frame.
//
// It needs WebGL2's float targets blended (`EXT_float_blend`, for the MIN that bins the grains) and throws
// without it. It is listed after gpgpu3d when its `solids` mod is gpgpu3d's (`ahead` throws otherwise), and
// before render3d (it throws otherwise).
//
// The grains are drawn as one instanced mesh of balls, each its own size and turned its own way, dressed by
// render3d so the scene's light reaches them. They take shadows and cast none. Only the slots in use are drawn
// and moved.
//
// It hands out `count()`, how many grains there are; `places()`, every grain read back from the GPU as
// [x, y, z, material, …], a readout for a testbed and a test that stalls the frame it is asked in;
// `step(seconds)`, the grains moved by that much now; `hold(on)`, whether the frames stop moving them; and
// `mesh`. `close` frees every target, texture, material and mesh it made.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { ahead, mod, modsOf, provided } from '#addons/scenemanager/scenemanager.addon.ts'
import { blockCheck, check, fill, gridOf, packMaterials, rolls, SLOTS, tableOf, wordsGlsl, type Block, type Pour, type Settings } from './pbd3d.sim.ts'
import { BIN, CLEAR, DRAWN, EMPTY, FILL, FINISH, NOTHING, PREDICT, QUAD, SOLVE } from './glsl.ts'

type Three = typeof import('three')
type Uniforms = Record<string, THREE.IUniform>

// What the grains meet, as the GPU meets it: GLSL defining `int meetCount()` and
// `bool meetOf(int i, vec3 x, vec3 was, float clear, out vec3 normal, out float depth, out vec3 vel)`, and the
// uniforms it reads.
export type Solids = (plugins: Plugins) => { glsl: string; uniforms: Uniforms }
// More blocks to fill, each filled once by its id.
export type Pours = (plugins: Plugins) => Pour[]

const ACROSS = 1024

export function pbd3d() {
  let s: Settings | undefined
  let used = 0, held = false
  let clock = 0, last: number | undefined
  let roll: () => number = Math.random
  const poured = new Set<string>()

  let gpu: {
    T: Three; renderer: THREE.WebGLRenderer
    pw: number; ph: number; cells: number[]
    names: string[]
    state: THREE.WebGLRenderTarget[]; here: number
    pred: THREE.WebGLRenderTarget[]
    slots: THREE.WebGLRenderTarget[]
    params: THREE.DataTexture
    quad: THREE.Mesh; quadScene: THREE.Scene; points: THREE.Points; pointScene: THREE.Scene; camera: THREE.OrthographicCamera
    passes: Record<'empty' | 'fill' | 'predict' | 'clear' | 'bin' | 'solve' | 'finish', THREE.RawShaderMaterial>
    shared: Uniforms
    mesh: THREE.Mesh; drawn: Uniforms
  } | undefined

  const target = (T: Three, w: number, h: number, count: number, format: THREE.PixelFormat = T.RGBAFormat) =>
    new T.WebGLRenderTarget(w, h, { count, type: T.FloatType, format, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false })

  const run = (material: THREE.RawShaderMaterial, into: THREE.WebGLRenderTarget, points?: number) => {
    const g = gpu!
    g.renderer.setRenderTarget(into)
    if (points === undefined) {
      g.quad.material = material
      g.renderer.render(g.quadScene, g.camera)
    } else {
      if (!points) return
      g.points.material = material
      g.points.geometry.setDrawRange(0, points)
      g.renderer.render(g.pointScene, g.camera)
    }
  }

  const around = (f: () => void) => {
    const r = gpu!.renderer
    const was = { target: r.getRenderTarget(), face: r.getActiveCubeFace(), level: r.getActiveMipmapLevel(), autoClear: r.autoClear, xr: r.xr.enabled, shadows: r.shadowMap.autoUpdate }
    r.autoClear = false
    r.xr.enabled = false
    r.shadowMap.autoUpdate = false
    try { f() } finally {
      r.setRenderTarget(was.target, was.face, was.level)
      r.autoClear = was.autoClear
      r.xr.enabled = was.xr
      r.shadowMap.autoUpdate = was.shadows
    }
  }

  const setup = (plugins: Plugins) => {
    if (gpu) return gpu
    const { scene } = plugins.wire
    const world = scene.world!
    const order = scene.plugins!
    if (!plugins.render3d) throw new Error('pbd3d draws through render3d, which this scene does not name')
    if (order.indexOf('render3d') < order.indexOf('pbd3d')) throw new Error('pbd3d is listed after render3d, which would draw the frame before its grains are moved')
    ahead(scene, 'pbd3d', 'solids')
    provided(scene, 'pbd3d', 'pours')
    const table = tableOf(world)
    s = check(world, table)
    roll = rolls(s.seed)
    const { THREE: T, renderer, scene: drawn } = plugins.render3d as { THREE: Three; renderer?: THREE.WebGLRenderer; scene: THREE.Scene }
    if (!renderer) return undefined
    if (!renderer.extensions.has('EXT_float_blend')) throw new Error('pbd3d bins its grains with a MIN blend onto float targets, and this browser cannot blend them (EXT_float_blend)')
    const { cell, cells, origin } = gridOf(s)
    const most = renderer.capabilities.maxTextureSize
    if (cells[0] * cells[1] > most || cells[2] > most) throw new Error(`pbd3d's grid of ${cells.join(' by ')} cells is kept ${cells[0] * cells[1]} by ${cells[2]} texels, more than this GPU's ${most}: make the grains larger or world.pbd3d.area smaller`)
    const pw = Math.min(ACROSS, s.max), ph = Math.ceil(s.max / pw)
    const gw = cells[0] * cells[1], gh = cells[2]
    const packed = packMaterials(s, table)
    const params = new T.DataTexture(packed.data, packed.width, packed.names.length, T.RGBAFormat, T.FloatType)
    params.minFilter = params.magFilter = T.NearestFilter
    params.needsUpdate = true
    const solid = mod<Solids>(world, 'pbd3d', 'solids')?.(plugins)
    const meet = solid?.glsl ?? NOTHING
    const a = s.area
    const shared: Uniforms = {
      gridOrigin: { value: new T.Vector3(...origin) }, cell: { value: cell }, cells: { value: Int32Array.from(cells) },
      pdPw: { value: pw }, dt: { value: 0 }, pdParams: { value: params },
    }
    const raw = (vertexShader: string, fragmentShader: string, uniforms: Uniforms, min = false) => new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false,
      ...(min ? { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.MinEquation } : { blending: T.NoBlending }),
    })
    const state = () => ({ sPos: { value: null }, sVel: { value: null } })
    const passes = {
      empty: raw(QUAD, EMPTY, {}),
      fill: raw(FILL.vertex, FILL.fragment, { fillPos: { value: null }, fillSize: { value: null }, fillW: { value: 1 }, start: { value: 0 }, pdPw: { value: pw }, targetSize: { value: new T.Vector2(pw, ph) } }),
      predict: raw(QUAD, PREDICT, { ...state(), dt: shared.dt, gravity: { value: new T.Vector3(...s.gravity) } }),
      clear: raw(QUAD, CLEAR, {}),
      bin: raw(BIN.vertex, BIN.fragment, { ...shared, pred: { value: null }, before: { value: null }, first: { value: 1 }, gridSize: { value: new T.Vector2(gw, gh) } }, true),
      solve: raw(QUAD, SOLVE(meet, wordsGlsl(table), SLOTS), {
        ...solid?.uniforms, ...shared, ...state(), pred: { value: null },
        ...Object.fromEntries(Array.from({ length: SLOTS }, (_, k) => [`slot${k}`, { value: null }])),
        lo: { value: new T.Vector3(a.at[0] - a.size[0] / 2, a.at[1], a.at[2] - a.size[2] / 2) },
        hi: { value: new T.Vector3(a.at[0] + a.size[0] / 2, a.at[1] + a.size[1], a.at[2] + a.size[2] / 2) },
        friction: { value: s.friction },
      }),
      finish: raw(QUAD, FINISH, { ...state(), pred: { value: null }, dt: shared.dt }),
    }
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2))
    quad.frustumCulled = false
    const quadScene = new T.Scene()
    quadScene.add(quad)
    const points = new T.Points(new T.BufferGeometry())
    points.frustumCulled = false
    const pointScene = new T.Scene()
    pointScene.add(points)
    const ball = new T.IcosahedronGeometry(0.5, 1)
    const geometry = new T.InstancedBufferGeometry()
    geometry.index = ball.index
    geometry.setAttribute('position', ball.getAttribute('position'))
    geometry.setAttribute('normal', ball.getAttribute('normal'))
    geometry.instanceCount = 0
    const look: Uniforms = { pdPosTex: { value: null }, pdVelTex: { value: null }, pdParams: { value: params }, pdPw: { value: pw } }
    const material = plugins.render3d.dress(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { surface: { uniforms: look, vertex: DRAWN.vertex, fragment: DRAWN.fragment } })
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.userData.moving = true
    drawn.add(mesh)
    gpu = {
      T, renderer, pw, ph, cells, names: packed.names,
      state: [target(T, pw, ph, 2), target(T, pw, ph, 2)], here: 0,
      pred: [target(T, pw, ph, 1), target(T, pw, ph, 1)],
      slots: Array.from({ length: SLOTS }, () => target(T, gw, gh, 1, T.RedFormat)),
      params, quad, quadScene, points, pointScene, camera: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), passes, shared, mesh, drawn: look,
    }
    around(() => { for (const t of gpu!.state) run(passes.empty, t) })
    pour(s.blocks)
    return gpu
  }

  // Blocks filled into the next free slots.
  const pour = (blocks: Block[]) => {
    const g = gpu!, T = g.T
    const at: number[] = [], size: number[] = []
    for (const b of blocks) {
      const m = g.names.indexOf(b.material)
      const p = fill(b, s!.materials[b.material], roll)
      for (let i = 0; i < p.length; i += 4) { at.push(p[i], p[i + 1], p[i + 2], m); size.push(p[i + 3], 0, 0, 0) }
    }
    const count = at.length / 4
    if (!count) return
    if (used + count > s!.max) throw new Error(`pbd3d was asked for ${used + count} grains, and world.pbd3d.max is ${s!.max}`)
    const fw = Math.min(count, ACROSS), fh = Math.ceil(count / fw)
    const texture = (values: number[]) => {
      const data = new Float32Array(fw * fh * 4)
      data.set(values)
      const t = new T.DataTexture(data, fw, fh, T.RGBAFormat, T.FloatType)
      t.minFilter = t.magFilter = T.NearestFilter
      t.needsUpdate = true
      return t
    }
    const pos = texture(at), sizes = texture(size)
    around(() => {
      const u = g.passes.fill.uniforms
      u.fillPos.value = pos
      u.fillSize.value = sizes
      u.fillW.value = fw
      u.start.value = used
      g.state[g.here].viewport.set(0, 0, g.pw, g.ph)
      run(g.passes.fill, g.state[g.here], count)
    })
    pos.dispose()
    sizes.dispose()
    used += count
    ;(g.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = used
    const rows = Math.ceil(used / g.pw)
    for (const t of [...g.state, ...g.pred]) t.viewport.set(0, 0, g.pw, rows)
  }

  const bind = (u: Uniforms, k: number) => {
    const t = gpu!.state[k].textures
    u.sPos.value = t[0]
    u.sVel.value = t[1]
  }

  const substep = (h: number) => {
    const g = gpu!, p = g.passes
    g.shared.dt.value = h
    bind(p.predict.uniforms, g.here)
    run(p.predict, g.pred[0])
    let at = 0
    // the grains binned where they would be
    p.bin.uniforms.pred.value = g.pred[0].texture
    g.slots.forEach((slot, k) => {
      run(p.clear, slot)
      p.bin.uniforms.first.value = k ? 0 : 1
      p.bin.uniforms.before.value = k ? g.slots[k - 1].texture : null
      run(p.bin, slot, used)
      p.solve.uniforms[`slot${k}`].value = slot.texture
    })
    bind(p.solve.uniforms, g.here)
    for (let i = 0; i < s!.iterations; i++) {
      p.solve.uniforms.pred.value = g.pred[at].texture
      run(p.solve, g.pred[1 - at])
      at = 1 - at
    }
    bind(p.finish.uniforms, g.here)
    p.finish.uniforms.pred.value = g.pred[at].texture
    run(p.finish, g.state[1 - g.here])
    g.here = 1 - g.here
  }

  const advance = (seconds: number) => {
    if (!gpu || seconds <= 0 || !used) return
    const n = Math.max(1, Math.ceil(seconds / s!.substep - 1e-9))
    around(() => { for (let k = 0; k < n; k++) substep(seconds / n) })
    show()
  }

  const show = () => {
    const t = gpu!.state[gpu!.here].textures
    gpu!.drawn.pdPosTex.value = t[0]
    gpu!.drawn.pdVelTex.value = t[1]
  }

  return {
    get mesh() { return gpu?.mesh },
    count: () => used,
    places(): Float32Array {
      if (!gpu) throw new Error('pbd3d has made no grains yet')
      const out = new Float32Array(gpu.pw * gpu.ph * 4)
      gpu.renderer.readRenderTargetPixels(gpu.state[gpu.here], 0, 0, gpu.pw, gpu.ph, out, undefined, 0)
      return out.slice(0, used * 4)
    },
    step(seconds: number) { advance(seconds) },
    hold(on: boolean) { held = on },
    afterTick(plugins: Plugins) {
      const g = setup(plugins)
      if (!g) return
      const world = plugins.wire.scene.world!
      const handed = modsOf<Pours>(world, 'pbd3d', 'pours').flatMap(f => f(plugins)).filter(p => !poured.has(p.id))
      handed.forEach(p => { blockCheck(p, `pbd3d's pour ${p.id}`, s!.materials); poured.add(p.id) })
      pour(handed)
      const dt = plugins.wire.scene.prefabs.engine?.dt
      if (!dt) throw new Error('scene has no engine prefab with dt')
      clock = (plugins.wire.n - 1 + (plugins.wire.between ?? 1)) * dt
      const elapsed = last === undefined ? 0 : Math.min(Math.max(0, clock - last), s!.most)
      last = clock
      if (!held) advance(elapsed)
      show()
    },
    close() {
      if (!gpu) return
      gpu.mesh.removeFromParent()
      gpu.mesh.geometry.dispose()
      ;(gpu.mesh.material as THREE.Material).dispose()
      for (const t of [...gpu.state, ...gpu.pred, ...gpu.slots]) t.dispose()
      for (const m of Object.values(gpu.passes)) m.dispose()
      gpu.params.dispose()
      gpu.quad.geometry.dispose()
      gpu.points.geometry.dispose()
      gpu = undefined
      used = 0
      poured.clear()
      last = undefined
    },
  }
}
