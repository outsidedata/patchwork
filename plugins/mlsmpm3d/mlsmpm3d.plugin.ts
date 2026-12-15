// The browser half of mlsmpm3d (`mlsmpm3d.sim.ts`, whose header says every field of `world.mlsmpm3d`): the
// particles and the grid on the GPU, moved each frame and drawn. Nothing of it is on a row and nothing goes
// up the wire: every page moves its own, and two seats never see exactly the same grains.
//
// Each frame, in its `afterTick`, it fills every pour its `pours` mods hand that it has not filled (by `id`),
// then moves the material to the moment the frame draws, `(wire.n − 1 + wire.between) × dt`, at most `most`
// seconds past where it was, in equal substeps no longer than `substep`. A substep is CLEAR, P2G, GRID and
// G2P (`glsl.ts`). The blocks of `world.mlsmpm3d.blocks` are filled the first frame.
//
// It needs WebGL2's float targets blended (`EXT_float_blend`) and eight draw buffers, and throws without them. It is listed after
// gpgpu3d when its `solids` mod is gpgpu3d's, which fills what it meets in its own `afterTick` (`ahead`
// throws otherwise), and before render3d (it throws otherwise), so the frame draws the material where this
// frame has it.
//
// The particles are drawn as one instanced mesh of small balls, `size` metres across, in their materials'
// colours, dressed by render3d so the scene's light reaches them. They take shadows and cast none.
//
// It hands out `count()`, how many particles there are; `places()`, every particle read back from the GPU as
// [x, y, z, material, …] (the material its place in `world.mlsmpm3d.materials`), a readout for a testbed and
// a test that stalls the frame it is asked in; `step(seconds)`, the material moved by that much now, for a
// testbed's single step; `hold(on)`, whether the frames stop moving it; and `mesh`. `close` frees every
// target, texture, material and mesh it made.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { ahead, mod, modsOf, provided } from '#addons/scenemanager/scenemanager.addon.ts'
import { blockCheck, check, fill, gridOf, packMaterials, tableOf, wordsGlsl, type Block, type Pour, type Settings } from './mlsmpm3d.sim.ts'
import { DRAWN, EMPTY, FILL, G2P, GRID, NOTHING, P2G, QUAD } from './glsl.ts'

type Three = typeof import('three')
type Uniforms = Record<string, THREE.IUniform>

// What the material meets, as the GPU meets it: GLSL defining `int meetCount()` and
// `bool meetOf(int i, vec3 x, vec3 was, float clear, out vec3 normal, out float depth, out vec3 vel)`, and the
// uniforms it reads.
export type Solids = (plugins: Plugins) => { glsl: string; uniforms: Uniforms }
// More blocks to fill, each filled once by its id.
export type Pours = (plugins: Plugins) => Pour[]

// Particles across the particle textures.
const ACROSS = 1024

export function mlsmpm3d() {
  let s: Settings | undefined
  let used = 0, held = false
  let clock = 0, last: number | undefined
  const poured = new Set<string>()

  let gpu: {
    T: Three; renderer: THREE.WebGLRenderer; scene: THREE.Scene
    pw: number; ph: number; cells: number[]; origin: number[]
    names: string[]
    state: THREE.WebGLRenderTarget[]; here: number
    sum: THREE.WebGLRenderTarget; vel: THREE.WebGLRenderTarget
    params: THREE.DataTexture
    quad: THREE.Mesh; quadScene: THREE.Scene; points: THREE.Points; pointScene: THREE.Scene; camera: THREE.OrthographicCamera
    passes: Record<'empty' | 'fill' | 'p2g' | 'grid' | 'g2p', THREE.RawShaderMaterial>
    shared: Uniforms
    mesh: THREE.Mesh; drawn: Uniforms
  } | undefined

  const target = (T: Three, w: number, h: number, count: number) =>
    new T.WebGLRenderTarget(w, h, { count, type: T.FloatType, format: T.RGBAFormat, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false })

  // Draw `material` into `into`, over the whole of it with the quad, or as `points` points.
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

  // Everything the renderer is changed for while the passes run, put back after.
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

  const bindState = (u: Uniforms, k: number) => {
    const t = gpu!.state[k].textures
    ;['sPos', 'sVel', 'sF0', 'sF1', 'sF2', 'sA0', 'sA1', 'sA2'].forEach((name, i) => { u[name].value = t[i] })
  }

  const setup = (plugins: Plugins) => {
    if (gpu) return gpu
    const { scene } = plugins.wire
    const world = scene.world!
    const order = scene.plugins!
    if (!plugins.render3d) throw new Error('mlsmpm3d draws through render3d, which this scene does not name')
    if (order.indexOf('render3d') < order.indexOf('mlsmpm3d')) throw new Error('mlsmpm3d is listed after render3d, which would draw the frame before its material is moved')
    ahead(scene, 'mlsmpm3d', 'solids')
    provided(scene, 'mlsmpm3d', 'pours')
    const table = tableOf(world)
    s = check(world, table)
    const { THREE: T, renderer, scene: drawn } = plugins.render3d as { THREE: Three; renderer?: THREE.WebGLRenderer; scene: THREE.Scene }
    if (!renderer) return undefined
    if (!renderer.extensions.has('EXT_float_blend')) throw new Error('mlsmpm3d sums its particles onto float targets, and this browser cannot blend them (EXT_float_blend)')
    const gl = renderer.getContext() as WebGL2RenderingContext
    const buffers = gl.getParameter(gl.MAX_DRAW_BUFFERS)
    if (buffers < 8) throw new Error(`mlsmpm3d writes a particle's eight textures in one draw, and this browser draws into ${buffers} at once`)
    const { cells, origin } = gridOf(s)
    const most = renderer.capabilities.maxTextureSize
    if (cells[0] * cells[1] > most || cells[2] > most) throw new Error(`mlsmpm3d's grid of ${cells.join(' by ')} cells is kept ${cells[0] * cells[1]} by ${cells[2]} texels, more than this GPU's ${most}: make world.mlsmpm3d.cell larger or the area smaller`)
    const pw = Math.min(ACROSS, s.max), ph = Math.ceil(s.max / pw)
    const packed = packMaterials(s, table)
    const params = new T.DataTexture(packed.data, packed.width, packed.names.length, T.RGBAFormat, T.FloatType)
    params.minFilter = params.magFilter = T.NearestFilter
    params.needsUpdate = true
    const solid = mod<Solids>(world, 'mlsmpm3d', 'solids')?.(plugins)
    const meet = solid?.glsl ?? NOTHING
    const words = wordsGlsl(table)
    const shared: Uniforms = {
      gridOrigin: { value: new T.Vector3(...origin) }, dx: { value: s.cell }, cells: { value: Int32Array.from(cells) },
      mpPw: { value: pw }, dt: { value: 0 }, vol: { value: s.spacing ** 3 }, mpParams: { value: params },
    }
    const state = () => ({ sPos: { value: null }, sVel: { value: null }, sF0: { value: null }, sF1: { value: null }, sF2: { value: null }, sA0: { value: null }, sA1: { value: null }, sA2: { value: null } })
    const raw = (vertexShader: string, fragmentShader: string, uniforms: Uniforms, add = false) => new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false,
      ...(add ? { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation } : { blending: T.NoBlending }),
    })
    const fillUniforms = () => ({ fillTex: { value: null }, fillW: { value: 1 }, start: { value: 0 }, mpPw: { value: pw }, targetSize: { value: new T.Vector2(pw, ph) } })
    const passes = {
      empty: raw(QUAD, EMPTY, { first: { value: 1 } }),
      fill: raw(FILL.vertex, FILL.fragment, fillUniforms()),
      p2g: raw(P2G.vertex, P2G.fragment, { ...shared, ...state(), gridSize: { value: new T.Vector2(cells[0] * cells[1], cells[2]) } }, true),
      grid: raw(QUAD, GRID(meet), { ...solid?.uniforms, ...shared, gridSum: { value: null }, gravity: { value: new T.Vector3(...s.gravity) }, friction: { value: s.friction } }),
      g2p: raw(QUAD, G2P(meet, words), { ...solid?.uniforms, ...shared, ...state(), gridVel: { value: null } }),
    }
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2))
    quad.frustumCulled = false
    const quadScene = new T.Scene()
    quadScene.add(quad)
    const points = new T.Points(new T.BufferGeometry())
    points.frustumCulled = false
    const pointScene = new T.Scene()
    pointScene.add(points)
    // the particles drawn: a ball for each slot, an empty one far below
    const ball = new T.IcosahedronGeometry(0.5, 1)
    const geometry = new T.InstancedBufferGeometry()
    geometry.index = ball.index
    geometry.setAttribute('position', ball.getAttribute('position'))
    geometry.setAttribute('normal', ball.getAttribute('normal'))
    geometry.instanceCount = 0
    const look: Uniforms = { mpPosTex: { value: null }, mpParams: { value: params }, mpPw: { value: pw }, mpSize: { value: s.size } }
    const material = plugins.render3d.dress(new T.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), { surface: { uniforms: look, vertex: DRAWN.vertex, fragment: DRAWN.fragment } })
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.userData.moving = true
    drawn.add(mesh)
    gpu = {
      T, renderer, scene: drawn, pw, ph, cells, origin, names: packed.names,
      state: [target(T, pw, ph, 8), target(T, pw, ph, 8)], here: 0,
      sum: target(T, cells[0] * cells[1], cells[2], 1), vel: target(T, cells[0] * cells[1], cells[2], 1),
      params, quad, quadScene, points, pointScene, camera: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), passes, shared, mesh, drawn: look,
    }
    around(() => {
      passes.empty.uniforms.first.value = 1
      for (const t of gpu!.state) run(passes.empty, t)
    })
    pour(s.blocks)
    return gpu
  }

  // Blocks filled into the next free slots.
  const pour = (blocks: Block[]) => {
    const g = gpu!, T = g.T
    const at: number[] = []
    for (const b of blocks) {
      const m = g.names.indexOf(b.material)
      const p = fill(b, s!.spacing)
      for (let i = 0; i < p.length; i += 3) at.push(p[i], p[i + 1], p[i + 2], m)
    }
    const count = at.length / 4
    if (!count) return
    if (used + count > s!.max) throw new Error(`mlsmpm3d was asked for ${used + count} particles, and world.mlsmpm3d.max is ${s!.max}`)
    const fw = Math.min(count, ACROSS), fh = Math.ceil(count / fw)
    const data = new Float32Array(fw * fh * 4)
    data.set(at)
    const tex = new T.DataTexture(data, fw, fh, T.RGBAFormat, T.FloatType)
    tex.minFilter = tex.magFilter = T.NearestFilter
    tex.needsUpdate = true
    around(() => {
      const u = g.passes.fill.uniforms
      u.fillTex.value = tex
      u.fillW.value = fw
      u.start.value = used
      g.state[g.here].viewport.set(0, 0, g.pw, g.ph)
      run(g.passes.fill, g.state[g.here], count)
    })
    tex.dispose()
    used += count
    // only the slots in use are drawn, and moved: the rows of slots from the first to the last one used
    ;(g.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = used
    for (const t of g.state) t.viewport.set(0, 0, g.pw, Math.ceil(used / g.pw))
  }

  // One substep of `h` seconds.
  const substep = (h: number) => {
    const g = gpu!, p = g.passes
    g.shared.dt.value = h
    p.empty.uniforms.first.value = 0
    run(p.empty, g.sum)
    bindState(p.p2g.uniforms, g.here)
    run(p.p2g, g.sum, used * 27)
    p.grid.uniforms.gridSum.value = g.sum.texture
    run(p.grid, g.vel)
    const there = 1 - g.here
    bindState(p.g2p.uniforms, g.here)
    p.g2p.uniforms.gridVel.value = g.vel.texture
    run(p.g2p, g.state[there])
    g.here = there
  }

  const advance = (seconds: number) => {
    if (!gpu || seconds <= 0 || !used) return
    const n = Math.max(1, Math.ceil(seconds / s!.substep - 1e-9))
    around(() => { for (let k = 0; k < n; k++) substep(seconds / n) })
    gpu.drawn.mpPosTex.value = gpu.state[gpu.here].textures[0]
  }

  return {
    get mesh() { return gpu?.mesh },
    count: () => used,
    places(): Float32Array {
      if (!gpu) throw new Error('mlsmpm3d has made no particles yet')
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
      const handed = modsOf<Pours>(world, 'mlsmpm3d', 'pours').flatMap(f => f(plugins)).filter(p => !poured.has(p.id))
      handed.forEach(p => { blockCheck(p, `mlsmpm3d's pour ${p.id}`, s!.materials); poured.add(p.id) })
      pour(handed)
      const dt = plugins.wire.scene.prefabs.engine?.dt
      if (!dt) throw new Error('scene has no engine prefab with dt')
      clock = (plugins.wire.n - 1 + (plugins.wire.between ?? 1)) * dt
      const elapsed = last === undefined ? 0 : Math.min(Math.max(0, clock - last), s!.most)
      last = clock
      if (!held) advance(elapsed)
      g.drawn.mpPosTex.value = g.state[g.here].textures[0]
    },
    close() {
      if (!gpu) return
      gpu.scene.remove(gpu.mesh)
      gpu.mesh.geometry.dispose()
      ;(gpu.mesh.material as THREE.Material).dispose()
      for (const t of gpu.state) t.dispose()
      gpu.sum.dispose(); gpu.vel.dispose(); gpu.params.dispose()
      for (const m of Object.values(gpu.passes)) m.dispose()
      gpu.quad.geometry.dispose(); gpu.points.geometry.dispose()
      gpu = undefined
      used = 0
      poured.clear()
      last = undefined
    },
  }
}
