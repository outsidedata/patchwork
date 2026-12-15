// The browser half of imprint3d: every ground of the grounds file `world.imprint3d.grounds` names in the
// loader's catalogue (`imprint3d.sim.ts`), held round render3d's camera over the land and pressed by the things
// the `pressed` mod holds. It draws nothing itself: terrain3d draws the soft ground as the land, its own look,
// its drawn surface bent by imprint3d's bend (`bend()`, handed to terrain3d by `imprint3d.terrain3d.ts`, named
// in `world.terrain3d.mods.bends`; `imprint3d.glsl.ts`), pressed down where something has pressed it and moved
// nowhere else, so there is no second surface and no edge to it. Nothing of it is on a row and
// nothing of it goes up the wire: every page draws its own.
//
// Listing. imprint3d reads the land's mod the frame its plugin places its own land, so the plugin the `land`
// mod names (terrain3d) is listed before imprint3d, and so is the `pressed` mod's (gpgpu3d), whose things it
// is pressed by the frame they are filled; it writes its bend's uniforms in its `afterTick`, so it is listed
// before render3d, which draws in its own. Each is checked on every frame, and each throws naming the plugin
// out of place.
//
// The window. The ground is held in textures of N × N texels, N = blocks·BLOCK, one texel a lattice point
// `cell` metres apart (the land's `cell`), each point at texel (x mod N, z mod N), so the window moves a block
// at a time by filling only the blocks that come into it. The field texture holds each point's height, when it
// was last pressed (seconds of this page's clock) and how far it was pressed then (metres); each keeps texture
// the share four grounds cover there. A block that leaves the window is wiped: no height, no ground and nothing
// pressed. Blocks are filled nearest the camera's block first. Each version of the land (its `version`) fills
// every block again, the old one drawn until the new comes, and every block in flight of the old is let go.
// What has been pressed stays pressed.
//
// Workers. Where the page has `Worker` and the land hands a `worker`, blocks are filled off the page in a pool of
// imprint3d's own module workers (`imprint3d.worker.ts`), one fewer than the cores, at least one: each handed the
// land of each version, then BATCH blocks a task, a task in flight for each worker, the least busy worker first.
// What comes back is written into the textures the next frame. Elsewhere, as in node, blocks are filled on the
// page, `budget` milliseconds a frame, one at least.
//
// Prepared places. A land that hands `prepared` `[x, z]` (terrain3d's `prepare`) is about to put the camera
// there: every block the window would hold there and does not hold now is filled ahead and kept off the
// textures, nearest the place first. The frame the camera's block is the place's, every block kept is written
// in. `ready()` is whether imprint3d's share of the place is done: every block of the window there filled, ahead
// or after arriving; true with no place in hand. terrain3d asks it through `imprint3d.terrain3d.ts`, named in
// `world.terrain3d.mods.ready`.
//
// Pressed. Each frame every thing the `pressed` mod holds presses every lattice point round it, as the behavior
// of its word says (`imprint3d.sim.ts`, Pressing; `world.imprint3d.mods.behaviors`), and a thing of a word none
// delivers presses nothing. Each is handed the cell, since a point stands for the cell round it; where the
// underside its word answers is below the ground's top, the point is pressed down to it,
// never below the land, and fills back in from then on over its grounds' `recover` seconds.
//
// The bend. `bend()` is terrain3d's Bend of the window, undefined until there is one: its GLSL, the name of its
// function, the lattice's cell as its step, and its uniforms, made once and kept for as long as the plugin
// lives, so terrain3d's material reads the same objects whatever is made again under them. The grounds file
// changing makes everything again, the bend's GLSL with it, which terrain3d sees and makes its material again.
//
// It hands out `bend()`, `ready()`, `blocks()` (`{ held, of, asked, queued, flight }`: the blocks filled of this
// land's version of those the window holds, those asked of the workers and not come back, those queued and not
// yet asked, and the tasks in flight), `at(i, j)` (lattice point (i, j) as it is held, `{ height, pressedAt,
// pressed, keeps }`, or undefined out of the window) and `close()`, which disposes everything and ends the
// workers.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { ahead, listed, mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { BLOCK, blockOf, check, fill, NOWHERE, pressedTo, shareStep, windowOf, type Filled, type Ground, type Imprint3d, type LandMod, type Numbers, type Press, type Pressed, type Presses, type Rule } from './imprint3d.sim.ts'
import { bendOf } from './imprint3d.glsl.ts'
import type { Bend } from '#plugins/terrain3d/terrain3d.plugin.ts'
import type { Answer, Asked } from './imprint3d.blocks.ts'

// Blocks a task (Workers).
const BATCH = 4

type Three = typeof import('three')
type Texture = { data: Float32Array; tex: THREE.DataTexture }
type Pressing = { pressed: ReturnType<Pressed> | undefined; presses: Record<string, Press> }
type Pooled = { worker: Worker; asked: number }
// Blocks filled ahead for a prepared place (Prepared places): the place's middle block, the blocks kept, every
// block of its window nearest first and how far through them it is, the tasks of it in flight, and whether the
// camera has arrived.
type Ahead = { at: [number, number]; version: string; kept: Map<number, Filled>; queue: [number, number][]; next: number; flight: number; arrived: boolean }
type Made = {
  three: Three; cell: number; step: number; blocks: number; half: number; N: number
  grounds: Ground[]; rules: Rule[][]
  field: Texture; keeps: Texture[]
  version: string | undefined
  origin: [number, number] | undefined
  // The blocks of the window held; those of them held from a land before this version, read until they are
  // filled again; those asked and not come back.
  held: Set<number>
  stale: Set<number>
  asked: Set<number>
  queue: [number, number][]; next: number
  back: Filled[]
  ahead: Ahead | undefined
  bend: Bend
  // The lift pass (The bend): the window's lift, a texel a lattice point, written once a frame.
  lift: { target: THREE.WebGLRenderTarget; scene: THREE.Scene; camera: THREE.OrthographicCamera; quad: THREE.Mesh }
}

const key = (bx: number, bz: number) => (bx + 1048576) * 2097152 + (bz + 1048576)
const unkey = (k: number): [number, number] => [Math.floor(k / 2097152) - 1048576, (k % 2097152) - 1048576]
const mod_ = (a: number, n: number) => ((a % n) + n) % n

// Whether two values are the same, field by field (as grass3d's browser half reads it every frame).
function same(a: unknown, b: unknown): boolean {
  if (a === b || (a !== a && b !== b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) {
    const c = b as unknown[]
    if (a.length !== c.length) return false
    for (let i = 0; i < a.length; i++) if (!same(a[i], c[i])) return false
    return true
  }
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  for (const k in x) if (!same(x[k], y[k])) return false
  for (const k in y) if (!(k in x) && y[k] !== undefined) return false
  return true
}

export function imprint3d() {
  // the bend's uniforms, made once (The bend)
  const uniforms: Record<string, THREE.IUniform> = {}
  let built: Imprint3d | undefined
  let checked = false
  let made: Made | undefined
  let clock = -1
  let press: Pressing | undefined
  let pool: Pooled[] | false | undefined
  const tasks = new Map<number, { done: (a: Answer) => void; on: Pooled }>()
  let nextTask = 0
  let share = true

  function workers(): Pooled[] | false {
    if (pool !== undefined) return pool
    if (typeof Worker === 'undefined') return (pool = false)
    const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2
    pool = Array.from({ length: Math.max(1, cores - 1) }, () => {
      const worker = new Worker(new URL('./imprint3d.worker.ts', import.meta.url), { type: 'module' })
      const on: Pooled = { worker, asked: 0 }
      worker.addEventListener('message', e => {
        const a = (e as MessageEvent).data as Answer
        const t = tasks.get(a.id)
        if (!t) return
        tasks.delete(a.id)
        t.on.asked--
        t.done(a)
      })
      worker.addEventListener('error', e => { throw new Error(`imprint3d's worker failed: ${(e as ErrorEvent).message}`) })
      return on
    })
    return pool
  }

  function work(version: string, blocks: [number, number][]): Promise<Answer> {
    const on = (pool as Pooled[]).reduce((a, b) => (b.asked < a.asked ? b : a))
    on.asked++
    const id = nextTask++
    return new Promise(done => {
      tasks.set(id, { done, on })
      on.worker.postMessage({ type: 'fill', id, version, blocks } satisfies Asked)
    })
  }

  function drop() {
    if (!made) return
    made.field.tex.dispose()
    for (const k of made.keeps) k.tex.dispose()
    made.lift.target.dispose()
    made.lift.quad.geometry.dispose()
    ;(made.lift.quad.material as THREE.Material).dispose()
    made = undefined
  }

  // Everything made for the grounds file over a land of lattice `cell`, the bend's uniforms given its values.
  function make(s: Imprint3d, three: Three, cell: number): Made {
    const grounds = Object.values(s.grounds)
    const { blocks, half } = windowOf(cell, s.reach)
    const N = blocks * BLOCK
    const texture = (): Texture => {
      const data = new Float32Array(N * N * 4)
      const tex = new three.DataTexture(data, N, N, three.RGBAFormat, three.FloatType)
      tex.magFilter = three.NearestFilter
      tex.minFilter = three.NearestFilter
      tex.generateMipmaps = false
      tex.needsUpdate = true
      return { data, tex }
    }
    const field = texture()
    for (let t = 0; t < N * N; t++) field.data[4 * t] = -1e9
    const keeps = Array.from({ length: Math.ceil(grounds.length / 4) }, texture)
    const set = (name: string, value: unknown) => { if (uniforms[name]) uniforms[name].value = value; else uniforms[name] = { value } }
    set('iField', field.tex)
    keeps.forEach((k, t) => set(`iKeeps${t}`, k.tex))
    set('iO', new three.Vector2())
    set('iN', N)
    set('iCell', cell)
    set('iTime', 0)
    set('iCam', new three.Vector3())
    set('iReach', new three.Vector2(s.reach, s.fade))
    set('iDepth', grounds.map(g => g.depth))
    set('iSoft', grounds.map(g => g.soft))
    set('iRecover', grounds.map(g => g.recover))
    const { glsl, at, bake } = bendOf(grounds)
    const target = new three.WebGLRenderTarget(N, N, {
      type: three.HalfFloatType, format: three.RGBAFormat, depthBuffer: false,
      magFilter: three.LinearFilter, minFilter: three.LinearFilter, wrapS: three.RepeatWrapping, wrapT: three.RepeatWrapping, generateMipmaps: false,
    })
    set('iLift', target.texture)
    const quad = new three.Mesh(new three.PlaneGeometry(2, 2), new three.ShaderMaterial({
      uniforms, glslVersion: three.GLSL3, vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: bake, depthTest: false, depthWrite: false,
    }))
    quad.frustumCulled = false
    const scene = new three.Scene()
    scene.add(quad)
    const lift = { target, scene, camera: new three.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad }
    return {
      three, cell, step: shareStep(s.share, cell), blocks, half, N, grounds, rules: grounds.map(g => g.rules), field, keeps,
      version: undefined, origin: undefined, held: new Set(), stale: new Set(), asked: new Set(), queue: [], next: 0, back: [], ahead: undefined,
      bend: { glsl, at, step: cell, uniforms }, lift,
    }
  }

  // The slot a block's texels start at, along one axis.
  const slotOf = (m: Made, b: number) => mod_(b, m.blocks) * BLOCK

  // A row of a block's texels marked to go up to the GPU, in each of `textures`.
  function rows(m: Made, bx: number, bz: number, textures: Texture[]) {
    const sx = slotOf(m, bx), sz = slotOf(m, bz)
    for (const t of textures) {
      for (let j = 0; j < BLOCK; j++) t.tex.addUpdateRange(((sz + j) * m.N + sx) * 4, BLOCK * 4)
      t.tex.needsUpdate = true
    }
  }

  // A block filled written into the textures, and held. What was pressed stays.
  function write(m: Made, f: Filled) {
    const G = m.rules.length, sx = slotOf(m, f.bx), sz = slotOf(m, f.bz)
    for (let j = 0; j < BLOCK; j++) {
      for (let i = 0; i < BLOCK; i++) {
        const n = j * BLOCK + i, t = ((sz + j) * m.N + sx + i) * 4
        m.field.data[t] = f.heights[n]
        for (let g = 0; g < G; g++) m.keeps[g >> 2].data[t + (g & 3)] = f.keeps[n * G + g]
      }
    }
    rows(m, f.bx, f.bz, [m.field, ...m.keeps])
    m.held.add(key(f.bx, f.bz))
    m.stale.delete(key(f.bx, f.bz))
  }

  // Whether block k is held from this version of the land.
  const fresh = (m: Made, k: number) => m.held.has(k) && !m.stale.has(k)

  // A block's texels wiped: no land, no ground, nothing pressed.
  function wipe(m: Made, bx: number, bz: number) {
    const sx = slotOf(m, bx), sz = slotOf(m, bz)
    for (let j = 0; j < BLOCK; j++) {
      for (let i = 0; i < BLOCK; i++) {
        const t = ((sz + j) * m.N + sx + i) * 4
        m.field.data[t] = -1e9; m.field.data[t + 1] = 0; m.field.data[t + 2] = 0; m.field.data[t + 3] = 0
        for (const k of m.keeps) k.data.fill(0, t, t + 4)
      }
    }
    rows(m, bx, bz, [m.field, ...m.keeps])
  }

  // Whether block (bx, bz) lies in the window of origin `o`.
  const inside = (m: Made, o: [number, number], bx: number, bz: number) => bx >= o[0] && bz >= o[1] && bx < o[0] + m.blocks && bz < o[1] + m.blocks

  // Every block of the window round middle block (cx, cz), nearest it first.
  function around(m: Made, cx: number, cz: number): [number, number][] {
    const out: [number, number][] = []
    for (let z = cz - m.half; z <= cz + m.half; z++) for (let x = cx - m.half; x <= cx + m.half; x++) out.push([x, z])
    return out.sort((a, b) => Math.max(Math.abs(a[0] - cx), Math.abs(a[1] - cz)) - Math.max(Math.abs(b[0] - cx), Math.abs(b[1] - cz)) || Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz))
  }

  // The window onto the camera's block: every block leaving it wiped and let go, every block in it not held
  // queued nearest first.
  function follow(m: Made, cx: number, cz: number, again: boolean) {
    const o: [number, number] = [cx - m.half, cz - m.half]
    if (!again && m.origin && m.origin[0] === o[0] && m.origin[1] === o[1]) return
    if (m.origin) {
      for (const k of [...m.held.keys()]) {
        const [bx, bz] = unkey(k)
        if (!inside(m, o, bx, bz)) { m.held.delete(k); m.stale.delete(k); wipe(m, bx, bz) }
      }
    }
    m.origin = o
    ;(uniforms.iO.value as THREE.Vector2).set(o[0] * BLOCK, o[1] * BLOCK)
    m.queue = around(m, cx, cz)
    m.next = 0
  }

  // The texel of lattice point (i, j), or undefined where its block is not held or it has no land.
  function texelOf(m: Made, i: number, j: number): number | undefined {
    if (!m.held.has(key(Math.floor(i / BLOCK), Math.floor(j / BLOCK)))) return undefined
    const t = (mod_(j, m.N) * m.N + mod_(i, m.N)) * 4
    return m.field.data[t] > NOWHERE ? t : undefined
  }

  // Every lattice point round a thing pressed down to its underside where that is below the ground's top.
  function pressDown(m: Made, how: Press, data: unknown, time: number) {
    const { at, reach } = how.span(data), c = m.cell, G = m.grounds.length
    const slack = { cell: c }
    for (let j = Math.floor((at[2] - reach) / c); j <= Math.ceil((at[2] + reach) / c); j++) {
      for (let i = Math.floor((at[0] - reach) / c); i <= Math.ceil((at[0] + reach) / c); i++) {
        const t = texelOf(m, i, j)
        if (t === undefined) continue
        let thick = 0, share = 0, recover = 0
        for (let g = 0; g < G; g++) {
          const s = m.keeps[g >> 2].data[t + (g & 3)]
          thick += s * m.grounds[g].depth; share += s; recover += s * m.grounds[g].recover
        }
        if (thick <= 0) continue
        const under = how.under(data, i * c, j * c, slack)
        if (under === undefined) continue
        const h = m.field.data[t], top = h + thick
        if (under >= top) continue
        const now = m.field.data[t + 2] > 0 ? m.field.data[t + 2] * Math.exp(-Math.max(time - m.field.data[t + 1], 0) / (recover / share)) : 0
        const to = pressedTo(under, top, thick, now)
        if (to <= now) continue
        m.field.data[t + 1] = time
        m.field.data[t + 2] = to
        m.field.tex.addUpdateRange(t, 4)
        m.field.tex.needsUpdate = true
      }
    }
  }

  // The lift at lattice point (i, j) as the bend works it out (`imprint3d.glsl.ts`), on the CPU from the same
  // textures, the same numbers and the page's clock as it last set it.
  function liftAt(m: Made, i: number, j: number): number {
    const b = (k: number) => Math.floor(k / BLOCK)
    const o = m.origin!
    const within = (p: number, q: number) => inside(m, o, b(p), b(q))
    if (!within(i, j)) return 0
    const t = (mod_(j, m.N) * m.N + mod_(i, m.N)) * 4
    if (m.field.data[t] <= NOWHERE) return 0
    const G = m.grounds.length, sh = (tt: number) => m.grounds.map((_, g) => m.keeps[g >> 2].data[tt + (g & 3)])
    const s = sh(t)
    let thick = 0, w = 0, soft = 0
    s.forEach((v, g) => { thick += v * m.grounds[g].depth; w += v; soft += v * m.grounds[g].soft })
    if (thick <= 0) return 0
    const cam = uniforms.iCam.value as THREE.Vector3, reach = uniforms.iReach.value as THREE.Vector2
    const f = Math.min(1, Math.max(0, (reach.x - Math.hypot(i * m.cell - cam.x, j * m.cell - cam.z)) / reach.y))
    soft = w > 1e-6 ? soft / w : 0
    const S = Math.max(...m.grounds.map(g => g.soft)), time = uniforms.iTime.value as number
    let sum = 0, weight = 0
    for (let dz = -S; dz <= S; dz++) {
      for (let dx = -S; dx <= S; dx++) {
        const k = 1 - Math.hypot(dx, dz) / (soft + 1)
        if (k <= 0) continue
        const p = i + dx, q = j + dz
        let dent = 0
        if (within(p, q)) {
          const u = (mod_(q, m.N) * m.N + mod_(p, m.N)) * 4
          if (m.field.data[u + 2] > 0) {
            const su = sh(u)
            let ww = 0, r = 0
            su.forEach((v, g) => { ww += v; r += v * m.grounds[g].recover })
            dent = m.field.data[u + 2] * Math.exp(-Math.max(time - m.field.data[u + 1], 0) / (ww > 1e-6 ? r / ww : 1))
          }
        }
        sum += k * dent; weight += k
      }
    }
    void G
    return -Math.min(thick, sum / weight) * f * f * (3 - 2 * f)
  }

  // Every place in the window where the lift steps between two neighbouring lattice points by more than `more`
  // metres than the press explains, the worst first: each `{ i, j, to, step, why }`, `to` the neighbour, `why`
  // what of the two differs: `unfilled` (one has no land yet), `fade`, `share` or `press`.
  function seams(m: Made, more: number) {
    const out: { i: number; j: number; to: [number, number]; step: number; why: string }[] = []
    const o = m.origin!, i0 = o[0] * BLOCK, j0 = o[1] * BLOCK, held = (p: number, q: number) => fresh(m, key(Math.floor(p / BLOCK), Math.floor(q / BLOCK)))
    const at = (p: number, q: number) => (mod_(q, m.N) * m.N + mod_(p, m.N)) * 4
    for (let j = j0; j < j0 + m.N - 1; j++) {
      for (let i = i0; i < i0 + m.N - 1; i++) {
        const a = liftAt(m, i, j)
        for (const [p, q] of [[i + 1, j], [i, j + 1]] as [number, number][]) {
          const c = liftAt(m, p, q), step = Math.abs(a - c)
          if (step <= more) continue
          const ta = at(i, j), tc = at(p, q)
          const why = !held(i, j) || !held(p, q) ? 'unfilled'
            : m.field.data[ta + 2] > 0 || m.field.data[tc + 2] > 0 ? 'press'
              : m.grounds.some((_, g) => Math.abs(m.keeps[g >> 2].data[ta + (g & 3)] - m.keeps[g >> 2].data[tc + (g & 3)]) > 1e-3) ? 'share' : 'fade'
          out.push({ i, j, to: [p, q], step, why })
        }
      }
    }
    return out.sort((x, y) => y.step - x.step)
  }

  const me = {
    ready: () => share,
    // The lift at lattice point (i, j) as the bend works it out, and every seam in the window: where the lift
    // steps between two neighbours by more than `more` metres, the worst first, each with what differs.
    lift: (i: number, j: number) => (made?.origin ? liftAt(made, i, j) : 0),
    seams: (more: number) => (made?.origin ? seams(made, more) : []),
    // terrain3d's Bend of the window (The bend), undefined until there is one.
    bend: (): Bend | undefined => made?.bend,
    blocks: () => ({
      held: made ? made.held.size - made.stale.size : 0, of: made ? made.blocks * made.blocks : 0,
      asked: made ? made.asked.size : 0, queued: made ? made.queue.length - made.next : 0, flight: tasks.size,
    }),
    // The ground held: lattice point (i, j)'s height, when it was last pressed and how far, and each ground's
    // share covered, or undefined where its block is not in the window.
    at(i: number, j: number) {
      if (!made?.origin) return undefined
      const m = made, bx = Math.floor(i / BLOCK), bz = Math.floor(j / BLOCK)
      if (!inside(m, m.origin!, bx, bz)) return undefined
      const t = (mod_(j, m.N) * m.N + mod_(i, m.N)) * 4
      return {
        height: m.field.data[t], pressedAt: m.field.data[t + 1], pressed: m.field.data[t + 2],
        keeps: m.rules.map((_, g) => m.keeps[g >> 2].data[t + (g & 3)]),
      }
    },

    afterTick(plugins: Plugins) {
      const scene = plugins.wire.scene
      const n = scene.world?.imprint3d as Numbers | undefined
      if (!n) return
      if (!plugins.loader) throw new Error('imprint3d reads its grounds file through the loader, and this scene does not list loader')
      if (typeof n.grounds !== 'string') throw new Error(`imprint3d: world.imprint3d.grounds ${JSON.stringify(n.grounds)} is not the name of the grounds file in the scene's loader catalogue`)
      const s = plugins.loader.get(n.grounds) as Imprint3d | undefined
      if (!s) return
      const render3d = plugins.render3d
      if (!render3d) throw new Error('imprint3d holds its ground round render3d\'s camera, and this scene does not list render3d')
      const order = listed(scene)
      if (order.indexOf('imprint3d') > order.indexOf('render3d')) throw new Error('imprint3d is listed after render3d, which draws in its afterTick before imprint3d has written its bend')
      const world = scene.world!
      if (!world.imprint3d.mods?.land) throw new Error('imprint3d lies on a land, and the scene names no world.imprint3d.mods.land')
      ahead(scene, 'imprint3d', 'land')
      ahead(scene, 'imprint3d', 'pressed')
      if (!built || !same(s, built)) {
        drop()
        built = structuredClone(s)
        checked = false
        share = true
      }
      const land = mod<LandMod>(world, 'imprint3d', 'land')!(plugins)
      const camera = render3d.camera as THREE.PerspectiveCamera | undefined
      if (!land || !camera) return
      if (!checked) { check(s, land.ground); checked = true }
      const three = render3d.THREE as Three
      if (made && made.cell !== land.cell) drop()
      if (!press) {
        const pressed = mod<Pressed>(world, 'imprint3d', 'pressed')?.(plugins)
        const presses: Record<string, Press> = Object.assign({}, ...modsOf<Presses>(world, 'imprint3d', 'behaviors').map(f => f()))
        press = { pressed, presses }
      }
      if (!made) made = make(s, three, land.cell)
      const m = made

      // The page's clock.
      const now = performance.now() / 1000
      if (clock < 0) clock = now
      const time = now - clock
      uniforms.iTime.value = time
      ;(uniforms.iCam.value as THREE.Vector3).copy(camera.position)

      const cx = blockOf(camera.position.x, m.cell), cz = blockOf(camera.position.z, m.cell)
      const moved = land.version !== m.version
      if (moved) {
        m.version = land.version
        m.stale = new Set(m.held.keys())
        m.asked.clear()
        m.back = []
        m.ahead = undefined
        const p = land.worker && workers()
        if (p) for (const w of p) w.worker.postMessage({ type: 'hold', version: land.version, url: land.worker!.url, held: land.worker!.held, cell: m.cell, step: m.step, rules: m.rules } satisfies Asked)
      }
      follow(m, cx, cz, moved)
      const away = !!land.worker && workers() !== false

      // A prepared place: laid out, and arrived at.
      const place = land.prepared ? [blockOf(land.prepared[0], m.cell), blockOf(land.prepared[1], m.cell)] as [number, number] : undefined
      if (!place) m.ahead = undefined
      else if (!m.ahead || m.ahead.at[0] !== place[0] || m.ahead.at[1] !== place[1] || m.ahead.version !== m.version) {
        m.ahead = { at: place, version: m.version!, kept: new Map(), queue: around(m, place[0], place[1]), next: 0, flight: 0, arrived: false }
      }
      const a = m.ahead
      if (a && !a.arrived && cx === a.at[0] && cz === a.at[1]) {
        for (const f of a.kept.values()) if (!fresh(m, key(f.bx, f.bz)) && inside(m, m.origin!, f.bx, f.bz)) write(m, f)
        a.kept.clear()
        a.arrived = true
      }

      // What the workers sent back, written in.
      for (const f of m.back.splice(0)) {
        const k = key(f.bx, f.bz)
        m.asked.delete(k)
        if (inside(m, m.origin!, f.bx, f.bz) && !fresh(m, k)) write(m, f)
      }
      if (away) {
        // Tasks of the window's blocks, then the place's, until one is in flight for each worker.
        const version = m.version!
        const flight = (pool as Pooled[]).length
        while (tasks.size < flight) {
          const batch: [number, number][] = []
          while (batch.length < BATCH && m.next < m.queue.length) {
            const [bx, bz] = m.queue[m.next++]
            const k = key(bx, bz)
            if (fresh(m, k) || m.asked.has(k) || !inside(m, m.origin!, bx, bz)) continue
            batch.push([bx, bz])
          }
          if (!batch.length) break
          for (const [bx, bz] of batch) m.asked.add(key(bx, bz))
          work(version, batch).then(ans => {
            if (made !== m || ans.version !== m.version) return
            if (ans.out.length) m.back.push(...ans.out)
            else for (const [bx, bz] of batch) m.asked.delete(key(bx, bz))
          })
        }
        if (a && !a.arrived) {
          while (a.flight < flight && tasks.size < 2 * flight) {
            const batch: [number, number][] = []
            while (batch.length < BATCH && a.next < a.queue.length) {
              const [bx, bz] = a.queue[a.next++]
              const k = key(bx, bz)
              if (a.kept.has(k) || (fresh(m, k) && inside(m, m.origin!, bx, bz))) continue
              batch.push([bx, bz])
            }
            if (!batch.length) break
            a.flight++
            work(version, batch).then(ans => {
              if (made !== m || m.ahead !== a) return
              a.flight--
              for (const f of ans.out) {
                if (!a.arrived) a.kept.set(key(f.bx, f.bz), f)
                else m.back.push(f)
              }
            })
          }
        }
      } else {
        // Blocks filled here on the page, within `budget`, the window's first, then the place's.
        const start = performance.now()
        let one = false
        while (m.next < m.queue.length && (!one || performance.now() - start < s.budget)) {
          const [bx, bz] = m.queue[m.next++]
          if (fresh(m, key(bx, bz))) continue
          write(m, fill(land.ground, bx, bz, m.cell, m.rules, m.step))
          one = true
        }
        if (a && !a.arrived) {
          while (a.next < a.queue.length && performance.now() - start < s.budget) {
            const [bx, bz] = a.queue[a.next++]
            const k = key(bx, bz)
            if (a.kept.has(k) || (fresh(m, k) && inside(m, m.origin!, bx, bz))) continue
            a.kept.set(k, fill(land.ground, bx, bz, m.cell, m.rules, m.step))
          }
        }
      }
      const filled = () => around(m, cx, cz).every(([bx, bz]) => fresh(m, key(bx, bz)))
      share = !a || (a.arrived ? filled() : a.next >= a.queue.length && a.flight === 0)

      // The things that press the ground.
      for (const thing of press.pressed?.things() ?? []) {
        const word = Object.keys(thing)[0], how = press.presses[word]
        if (how) pressDown(m, how, thing[word], time)
      }

      // The lift pass: the window's lift worked out once for every lattice point, for terrain3d to read.
      const renderer = render3d.renderer as THREE.WebGLRenderer
      const was = renderer.getRenderTarget()
      renderer.setRenderTarget(m.lift.target)
      renderer.render(m.lift.scene, m.lift.camera)
      renderer.setRenderTarget(was)
    },

    close() {
      drop()
      built = undefined
      checked = false
      share = true
      clock = -1
      press = undefined
      for (const p of pool || []) p.worker.terminate()
      pool = undefined
      tasks.clear()
    },
  }

  return me
}
