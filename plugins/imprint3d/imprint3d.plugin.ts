// The browser half of imprint3d: the list of prints (`imprint3d.sim.ts`) kept for the whole world and drawn into maps
// round render3d's camera, which terrain3d bends its ground by. It draws nothing on the scene itself. Nothing of it is
// on a row and nothing goes up the wire: every page keeps its own prints.
//
// Each `afterTick`:
//   1. on a new step, every plugin the `contacts` mods name says what of its own may be in the ground, wherever it is, and the list
//      takes them: every print laid or changed comes back;
//   2. each map follows the camera. A map is a texture of the ground that wraps round, so as the camera moves only the
//      ground that comes into it is drawn, every print of the list on it, and a cut to anywhere is whole the same frame;
//   3. the prints laid or changed this frame are drawn into every map they are in.
// A frame with nothing new draws nothing. The prints in a map fill in together, one small pass over it each time the
// quickest ground has filled in by a two-hundredth (`imprint3d.glsl.ts`), the maps in turn, one a frame.
//
// Listing. After the plugin `land` names (terrain3d) and every plugin `contacts` names, whose things it reads as they
// are this frame, and before render3d, which draws; out of place, it throws naming the plugin.
//
// It hands out `bend()`, terrain3d's Bend, undefined until it has a land; `prints()`, the list; `at(x, z)`, the
// metres the ground is pressed there now, off the list; `drawn(x, z)`, the same read back off the finest map there, for
// a dev page (it stalls the GPU); `counts()`, `{ kept, drawn }`, the prints kept and those drawn last frame; `close()`.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { ahead, listed, mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Bend } from '#plugins/terrain3d/terrain3d.plugin.ts'
import { check, pressedAt, prints as listOf, type Contacts, type LandMod, type Map3, type Numbers, type Print, type Shape } from './imprint3d.sim.ts'
import { bendOf, FILL, PRINT } from './imprint3d.glsl.ts'

type Three = typeof import('three')
// A map's window moves this many texels at a time.
const STEP = 32
// A shape's grid in the texture, along and across, and what stands for no underside there, metres.
const LONG = 128, WIDE = 64, NONE = 1
// A map is filled in each time its quickest ground has filled by this share.
const FILLS = 0.005

type Rect = [number, number, number, number]
// A map: its texels across, its two textures, the one drawn from and the one it is filled into, and when it was filled.
type Map = Map3 & { N: number; target: THREE.WebGLRenderTarget; other: THREE.WebGLRenderTarget; origin: [number, number] | undefined; filled: number }
type Made = {
  three: Three; maps: Map[]; bend: Bend; uniforms: Record<string, THREE.IUniform>
  scene: THREE.Scene; camera: THREE.Camera; mesh: THREE.Mesh; material: THREE.RawShaderMaterial; data: THREE.InterleavedBuffer; room: number
  fill: { scene: THREE.Scene; mesh: THREE.Mesh; material: THREE.RawShaderMaterial }
  shapes: { tex: THREE.DataArrayTexture; layers: globalThis.Map<Shape, number>; most: number }
}

export function imprint3d() {
  let text = '', numbers: Numbers | undefined, made: Made | undefined
  let list: ReturnType<typeof listOf> | undefined
  let step = -1, time = 0, fastest = 0, last = 0

  function drop() {
    if (!made) return
    for (const m of made.maps) { m.target.dispose(); m.other.dispose() }
    made.fill.mesh.geometry.dispose(); made.fill.material.dispose()
    made.mesh.geometry.dispose(); made.material.dispose(); made.shapes.tex.dispose()
    made = undefined
  }

  const shapesOf = (three: Three, most: number) => {
    const tex = new three.DataArrayTexture(new Uint16Array(LONG * WIDE * most), LONG, WIDE, most)
    tex.format = three.RedFormat; tex.type = three.HalfFloatType
    tex.minFilter = tex.magFilter = three.LinearFilter
    tex.unpackAlignment = 2
    tex.needsUpdate = true
    return tex
  }

  // Room for `room` prints drawn at once.
  function geometry(three: Three, room: number) {
    const data = new three.InterleavedBuffer(new Float32Array(room * 4 * 16), 16)
    data.setUsage(three.DynamicDrawUsage)
    const g = new three.BufferGeometry()
    ;['pA', 'pB', 'pC', 'pD'].forEach((name, k) => g.setAttribute(name, new three.InterleavedBufferAttribute(data, 4, 4 * k)))
    const index = new Uint32Array(room * 6)
    for (let i = 0; i < room; i++) index.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3], 6 * i)
    g.setIndex(new three.BufferAttribute(index, 1))
    return { g, data }
  }

  function make(n: Numbers, three: Three, cell: number): Made {
    const uniforms: Record<string, THREE.IUniform> = { iCam: { value: new three.Vector3() } }
    const maps = n.maps.map((m, k): Map => {
      const N = Math.ceil(m.reach / m.cell / STEP + 1) * 2 * STEP
      const make = () => new three.WebGLRenderTarget(N, N, {
        type: three.HalfFloatType, format: three.RGBAFormat, depthBuffer: false, generateMipmaps: false,
        minFilter: three.LinearFilter, magFilter: three.LinearFilter, wrapS: three.RepeatWrapping, wrapT: three.RepeatWrapping,
      })
      const target = make()
      uniforms[`iMap${k}`] = { value: target.texture }
      return { ...m, N, target, other: make(), origin: undefined, filled: time }
    })
    const shapes = { tex: shapesOf(three, 16), layers: new globalThis.Map<Shape, number>(), most: 16 }
    const material = new three.RawShaderMaterial({
      glslVersion: three.GLSL3, vertexShader: PRINT.vertex, fragmentShader: PRINT.fragment,
      uniforms: { mBase: { value: new three.Vector4() }, mShapes: { value: shapes.tex } },
      depthTest: false, depthWrite: false, side: three.DoubleSide,
      blending: three.CustomBlending, blendEquation: three.MaxEquation, blendSrc: three.OneFactor, blendDst: three.OneFactor,
    })
    const { g, data } = geometry(three, 256), mesh = new three.Mesh(g, material), scene = new three.Scene()
    mesh.frustumCulled = false
    scene.add(mesh)
    const filler = new three.RawShaderMaterial({
      glslVersion: three.GLSL3, vertexShader: FILL.vertex, fragmentShader: FILL.fragment,
      uniforms: { mFrom: { value: null }, mFor: { value: 0 } }, depthTest: false, depthWrite: false, blending: three.NoBlending,
    })
    const fill = { scene: new three.Scene(), mesh: new three.Mesh(new three.PlaneGeometry(2, 2), filler), material: filler }
    fill.mesh.frustumCulled = false
    fill.scene.add(fill.mesh)
    return {
      fill, three, maps, uniforms, scene, camera: new three.Camera(), mesh, material, data, room: 256, shapes,
      bend: { ...bendOf(n.maps, maps.map(m => m.N), cell, n.moves), step: maps[0].cell, uniforms },
    }
  }

  // The layer of the texture a shape is in, written the first time it is asked for.
  function layerOf(m: Made, shape: Shape): number {
    const s = m.shapes
    let k = s.layers.get(shape)
    if (k !== undefined) return k
    k = s.layers.size
    if (k >= s.most) {
      const tex = shapesOf(m.three, s.most * 2)
      ;(tex.image.data as unknown as Uint16Array).set(s.tex.image.data as unknown as Uint16Array)
      s.tex.dispose()
      s.tex = tex; s.most *= 2
      m.material.uniforms.mShapes.value = tex
    }
    const data = s.tex.image.data as unknown as Uint16Array
    for (let j = 0; j < WIDE; j++) for (let i = 0; i < LONG; i++) {
      data[(k * WIDE + j) * LONG + i] = m.three.DataUtils.toHalfFloat(Math.min(NONE, shape.under((i + 0.5) / LONG, (j + 0.5) / WIDE - 0.5) ?? NONE))
    }
    s.tex.needsUpdate = true
    s.layers.set(shape, k)
    return k
  }

  // The prints of `from` on the ground `r` of map `map`, in its texels, drawn there, over nothing when `clear`.
  function draw(m: Made, renderer: THREE.WebGLRenderer, map: Map, r: Rect, from: Print[], clear: boolean) {
    const { cell, N } = map, x0 = r[0] * cell, z0 = r[1] * cell, x1 = r[2] * cell, z1 = r[3] * cell
    const on: Print[] = []
    for (const p of from) {
      const e = p.width / 2 + Math.max(p.edge, 2 * cell)
      if (Math.min(p.a[0], p.b[0]) - e < x1 && Math.max(p.a[0], p.b[0]) + e > x0 && Math.min(p.a[1], p.b[1]) - e < z1 && Math.max(p.a[1], p.b[1]) + e > z0) on.push(p)
    }
    if (!on.length && !clear) return 0
    if (on.length > m.room) {
      while (m.room < on.length) m.room *= 2
      m.mesh.geometry.dispose()
      const { g, data } = geometry(m.three, m.room)
      m.mesh.geometry = g; m.data = data
    }
    const out = m.data.array as Float32Array
    on.forEach((p, i) => {
      const dx = p.b[0] - p.a[0], dz = p.b[1] - p.a[1], long = Math.max(1e-4, Math.hypot(dx, dz)), ux = dx / long, uz = dz / long
      // its walls are never thinner than the map can hold
      const edge = Math.max(p.edge, 2 * cell), grow = edge / 2, half = p.width / 2 + grow
      const rest = [long, p.width, p.depth[0], p.depth[1], p.run[0], p.run[1], p.shape.length * (p.rolls ? -1 : 1), layerOf(m, p.shape), Math.exp((p.time - map.filled) / p.recover), 1 / p.recover, edge, 0]
      ;[[-grow, -half], [long + grow, -half], [long + grow, half], [-grow, half]].forEach(([s, v], c) => {
        const at = (4 * i + c) * 16
        out[at] = p.a[0] + ux * s - uz * v; out[at + 1] = p.a[1] + uz * s + ux * v; out[at + 2] = s; out[at + 3] = v
        out.set(rest, at + 4)
      })
    })
    m.data.clearUpdateRanges()
    m.data.addUpdateRange(0, on.length * 64)
    m.data.needsUpdate = true
    m.mesh.geometry.setDrawRange(0, on.length * 6)
    // the map wraps: each copy of its square the ground lies over is drawn into it apart
    for (let kz = Math.floor(r[1] / N); kz <= Math.floor((r[3] - 1) / N); kz++) {
      for (let kx = Math.floor(r[0] / N); kx <= Math.floor((r[2] - 1) / N); kx++) {
        const sx = Math.max(r[0] - kx * N, 0), sz = Math.max(r[1] - kz * N, 0)
        map.target.scissor.set(sx, sz, Math.min(r[2] - kx * N, N) - sx, Math.min(r[3] - kz * N, N) - sz)
        map.target.scissorTest = true
        m.material.uniforms.mBase.value.set(kx * N * cell, kz * N * cell, N * cell, 0)
        renderer.setRenderTarget(map.target)
        if (clear) renderer.clearColor()
        if (on.length) renderer.render(m.scene, m.camera)
      }
    }
    return on.length
  }

  const me = {
    bend: (): Bend | undefined => made?.bend,
    prints: () => list?.all() ?? [],
    at: (x: number, z: number) => (list ? pressedAt(list.all(), x, z, time) : 0),
    counts: () => ({ kept: list?.all().length ?? 0, drawn: last }),
    drawn(plugins: Plugins, x: number, z: number, k = 0) {
      if (!made) return 0
      const { target, N, cell } = made.maps[k], wrap = (v: number) => ((Math.floor(v / cell) % N) + N) % N
      const got = new Uint16Array(4)
      ;(plugins.render3d.renderer as THREE.WebGLRenderer).readRenderTargetPixels(target, wrap(x), wrap(z), 1, 1, got)
      const half = made.three.DataUtils.fromHalfFloat
      return half(got[0]) * Math.exp(-(time - made.maps[k].filled) * half(got[1]))
    },

    afterTick(plugins: Plugins) {
      const scene = plugins.wire.scene, n = scene.world?.imprint3d as Numbers | undefined
      if (!n) return
      const now = JSON.stringify(n)
      if (now !== text) { check(n); drop(); list = undefined; text = now; numbers = n }
      const render3d = plugins.render3d
      if (!render3d) throw new Error('imprint3d draws round render3d\'s camera, and this scene does not list render3d')
      const order = listed(scene)
      if (order.indexOf('imprint3d') > order.indexOf('render3d')) throw new Error('imprint3d is listed after render3d, which draws before imprint3d has pressed the ground')
      ahead(scene, 'imprint3d', 'land')
      ahead(scene, 'imprint3d', 'contacts')
      const land = mod<LandMod>(scene.world!, 'imprint3d', 'land')!(plugins)
      const camera = render3d.camera as THREE.PerspectiveCamera | undefined
      if (!land || !camera) return
      if (!land.softens) throw new Error(`imprint3d has no soft ground to press: no ground layer of the land gives \`soft\` (world.imprint3d.mods.land, ${numbers!.mods!.land})`)
      if (!made) made = make(numbers!, render3d.THREE as Three, land.cell)
      if (!list) list = listOf(numbers!.most, numbers!.still)
      const m = made
      // the world's own clock: things stand where the newest step put them until render3d draws, so they press once a step
      let fresh: Print[] = []
      if (plugins.wire.n !== step) {
        step = plugins.wire.n
        time = Math.max(time, step * scene.prefabs.engine.dt)
        fresh = list.press(modsOf<Contacts>(scene.world!, 'imprint3d', 'contacts').flatMap(f => f(plugins)), land, time)
      }
      for (const p of fresh) fastest = Math.max(fastest, 1 / p.recover)

      ;(m.uniforms.iCam.value as THREE.Vector3).copy(camera.position)

      const renderer = render3d.renderer as THREE.WebGLRenderer
      last = 0
      let was: { target: THREE.WebGLRenderTarget | null; clear: boolean; colour: THREE.Color; alpha: number } | undefined
      const begin = () => {
        if (was) return
        was = { target: renderer.getRenderTarget(), clear: renderer.autoClear, colour: renderer.getClearColor(new m.three.Color()), alpha: renderer.getClearAlpha() }
        renderer.autoClear = false
        renderer.setClearColor(0x000000, 0)
      }
      // the map longest unfilled, filled in
      const due = m.maps.reduce((a, b) => (b.filled < a.filled ? b : a))
      if (due.origin && (time - due.filled) * fastest > FILLS) {
        begin()
        m.fill.material.uniforms.mFrom.value = due.target.texture
        m.fill.material.uniforms.mFor.value = time - due.filled
        due.other.scissorTest = false
        renderer.setRenderTarget(due.other)
        renderer.render(m.fill.scene, m.camera)
        ;[due.target, due.other] = [due.other, due.target]
        due.filled = time
        m.uniforms[`iMap${m.maps.indexOf(due)}`].value = due.target.texture
      }
      const paint = (map: Map, r: Rect, from: Print[], clear: boolean) => {
        begin()
        last += draw(m, renderer, map, r, from, clear)
      }
      for (const map of m.maps) {
        const { N, cell } = map, o = [camera.position.x, camera.position.z].map(v => (Math.round(v / cell / STEP) - N / 2 / STEP) * STEP) as [number, number]
        const p = map.origin, dx = p ? o[0] - p[0] : N, dz = p ? o[1] - p[1] : N
        map.origin = o
        if (Math.abs(dx) >= N || Math.abs(dz) >= N) { paint(map, [o[0], o[1], o[0] + N, o[1] + N], list.all(), true); continue }
        if (dx) paint(map, dx > 0 ? [o[0] + N - dx, o[1], o[0] + N, o[1] + N] : [o[0], o[1], o[0] - dx, o[1] + N], list.all(), true)
        if (dz) paint(map, dz > 0 ? [o[0], o[1] + N - dz, o[0] + N, o[1] + N] : [o[0], o[1], o[0] + N, o[1] - dz], list.all(), true)
        if (fresh.length) paint(map, [o[0], o[1], o[0] + N, o[1] + N], fresh, false)
      }
      if (was) {
        renderer.setRenderTarget(was.target)
        renderer.autoClear = was.clear
        renderer.setClearColor(was.colour, was.alpha)
      }
    },

    close() {
      drop()
      list = undefined; text = ''; step = -1; time = 0; fastest = 0
    },
  }
  return me
}
