// bugs3d's swarms on the page's GPU: every member of every swarm row a texel of four float textures, moved one step
// for each step of the truth the page is sent, and drawn as copies of its species' items, one instanced mesh for each
// state the species names an item for and each of that item's calls.
//
// A swarm row (`bugs3d.sim.ts`) is the whole swarm as the server knows it: its species, home, range, count, seed,
// and where it is going and whether it flies, lands or rests (`lead`). Its members are the page's alone: started from
// the swarm's `seed`, so every page starts them alike, and moved by its species' move word (`moves.ts`), so each page
// may drift from another after. A member is
//   A  place [x, y, z] (its feet), state      B  the way its head points, its flap's phase
//   C  the way its back faces, its swarm      D  its speed [x, y, z] metres a second, spare
// Member `n` of a swarm is texel `first + n`, the texture `WIDE` texels across; each swarm has whole rows of its own,
// laid out in the order of the rows' ids, every swarm together within `world.bugs3d.cap`.
//
// Each step, for each swarm, its passes: a flock word's members summed into its grid of cells (where each cell's
// members are on the whole and how they fly, `cellP` and `cellV`); the step, member by member (`moveStep`); a scent
// word's walking members dropping scent into its field, and the field fading and spreading. A swarm whose row lands on
// a thing has each member's own spot of it worked out on the CPU, `spot(shape, u, v)` of the word the `perches` mods
// deliver, `u` and `v` rolled from the swarm's seed and the member's number, and handed to the GPU; every page rolls
// the same, so every page puts each member on the same spot. A swarm row's `hold` lays its members in rows at its
// home, a side `2 · range / ⌈√count⌉` metres apart, their heads along −z and their backs up, in that state, still.
//
// The steps it runs in a frame are the truth's steps since the frame before, at most `world.bugs3d.catch`; a paused
// page is sent none, and its swarms hold where they are.
//
// Drawing. A species' `items` names the item a member is drawn as in each state (`world.bugs3d.mods.items`, item3d's
// `rig`): every member is a copy of each of them, the one of its own state at its place, its head along `head` and its
// back to `up`, the others drawn to nothing. Each copy is posed by the item's own bones: each bone by the clip of the
// item that starts on and moves it (the last such), sampled `FRAMES` times over the clip's seconds into a texture once
// an item, at `fract(clock / seconds + phase / 2π)` of the clip, its clock the steps' clock (the client's step and the
// share of the next one the page has drawn to, times the step's seconds) and `phase` the member's own, so a beat of
// `rate` a second is at `2π rate clock + phase` of it; a bone no clip moves stands as the item was built. A state whose
// item has not landed draws nothing until it has.
//
// It throws for a trail that follows paths in a scene that names no `paths` mod, for a browser that cannot blend float targets (its grids and fields are sums drawn into them), for
// swarms that need more rows than `cap` gives, and for a grid or field wider than a texture holds.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row, W } from '#engine/engine.ts'
import { ahead, mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { checkSwarms, species, type Sheet, type Species } from './bugs3d.sim.ts'
import { f, speciesWords, wordsOf, type Move } from './words.ts'
import type { Items, Rig } from './bugs3d.plugin.ts'

export const WIDE = 64
export const STATES = ['fly', 'walk', 'fall', 'settle', 'rest']
const MOST = 8192
// the frames a clip is sampled at for the GPU
export const FRAMES = 32

// The hash the GPU rolls by, the same on the CPU to the bit: pcg's.
const pcg = (v: number) => {
  const s = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0
  return ((w >>> 22) ^ w) >>> 0
}
export const roll = (seed: number, n: number, k: number) => (pcg(pcg(pcg(seed) ^ n) ^ Math.imul(k, 2654435761)) & 0xffffff) / 16777216

const QUAD = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`

const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
#define FLY 0.0
#define WALK 1.0
#define FALL 2.0
#define SETTLE 3.0
#define REST 4.0
#define ROW_FLY 0
#define ROW_LAND 1
#define ROW_PERCH 2
#define WIDE ${WIDE}
uniform sampler2D sA, sB, sC, sD, spotA, spotB, aggP, aggV, scentTex, pathTex;
uniform int first, count, hold, rowState, pathCount;
uniform uint seed;
uniform float dt, stepN, range, gridCell, scentCell;
uniform vec3 home, aim, gridOrigin, scentOrigin;
uniform ivec3 gridDims, scentDims;
struct Member { vec3 p; float state; vec3 h; float phase; vec3 u; float swarm; vec3 v; float spare; };
ivec2 texelOf(int i) { return ivec2(i % WIDE, i / WIDE); }
Member load(int i) {
  ivec2 c = texelOf(i);
  vec4 a = texelFetch(sA, c, 0), b = texelFetch(sB, c, 0), cc = texelFetch(sC, c, 0), d = texelFetch(sD, c, 0);
  return Member(a.xyz, a.w, b.xyz, b.w, cc.xyz, cc.w, d.xyz, d.w);
}
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float roll(int n, int k) { return float(pcg(pcg(pcg(seed) ^ uint(n)) ^ (uint(k) * 2654435761u)) & 0xffffffu) / 16777216.0; }
vec3 about(vec3 v, vec3 axis, float a) { float c = cos(a), s = sin(a); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c); }
vec3 turnToward(vec3 h, vec3 w, float by) {
  float angle = acos(clamp(dot(h, w), -1.0, 1.0));
  if (angle < 1e-6) return w;
  vec3 axis = cross(h, w);
  if (length(axis) < 1e-6) axis = abs(h.y) < 0.9 ? cross(h, vec3(0.0, 1.0, 0.0)) : cross(h, vec3(1.0, 0.0, 0.0));
  return normalize(about(h, normalize(axis), min(by, angle)));
}
float sideOf(vec3 h, vec3 w, vec3 u) { return atan(dot(cross(h, w), u), dot(h, w)); }
vec3 squareTo(vec3 h, vec3 up) {
  vec3 u = up - h * dot(up, h);
  if (length(u) > 1e-6) return normalize(u);
  return normalize(abs(h.x) < 0.9 ? cross(h, vec3(1.0, 0.0, 0.0)) : cross(h, vec3(0.0, 0.0, 1.0)));
}
ivec3 cellOf(vec3 p) { return ivec3(floor((p - gridOrigin) / gridCell)); }
vec4 cellP(ivec3 k) { return texelFetch(aggP, ivec2(k.x + k.y * gridDims.x, k.z), 0); }
vec4 cellV(ivec3 k) { return texelFetch(aggV, ivec2(k.x + k.y * gridDims.x, k.z), 0); }
float scentAt(vec3 p) {
  ivec3 k = ivec3(floor((p - scentOrigin) / scentCell));
  if (any(lessThan(k, ivec3(0))) || any(greaterThanEqual(k, scentDims))) return 0.0;
  return texelFetch(scentTex, ivec2(k.x + k.y * scentDims.x, k.z), 0).r;
}
vec3 pathA(int i) { return texelFetch(pathTex, ivec2(2 * i, 0), 0).xyz; }
vec3 pathB(int i) { return texelFetch(pathTex, ivec2(2 * i + 1, 0), 0).xyz; }
void spotOf(int n, out vec3 at, out vec3 normal) {
  ivec2 c = texelOf(first + n);
  at = texelFetch(spotA, c, 0).xyz;
  normal = texelFetch(spotB, c, 0).xyz;
}
`

// What is in the way: the solids mod's GLSL, and the floor, the swarm's home's height, under everything.
const MEET = (solids: boolean) => /* glsl */ `
bool meet(vec3 o, vec3 d, float far, out float t, out vec3 normal) {
  bool met = false;
  t = far;
  normal = vec3(0.0, 1.0, 0.0);
  if (d.y < 0.0) {
    float tf = (home.y - o.y) / d.y;
    if (tf >= 0.0 && tf <= far) { met = true; t = tf; }
  }
  ${solids ? `float ts; vec3 ns;
  if (gpLine(o, d, far, ts, ns) && (!met || ts < t)) { met = true; t = ts; normal = ns; }` : ''}
  return met;
}
void pushOut(inout vec3 p, vec3 was, float clear) {
  ${solids ? `for (int i = 0; i < gpCount; i++) {
    vec3 n; float depth;
    if (gpPushOf(gpThing(i), p, was, clear, n, depth)) p += n * depth;
  }` : ''}
  p.y = max(p.y, home.y + clear);
}
`

const OUT = /* glsl */ `
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
layout(location = 2) out vec4 oC;
layout(location = 3) out vec4 oD;
void write(Member m) { oA = vec4(m.p, m.state); oB = vec4(m.h, m.phase); oC = vec4(m.u, m.swarm); oD = vec4(m.v, m.spare); }
int me() { ivec2 c = ivec2(gl_FragCoord.xy); return c.y * WIDE + c.x; }
`

const STEP = (move: Move, solids: string) => /* glsl */ `${COMMON}${solids}${MEET(!!solids)}${OUT}
void moveStep(inout Member m, int n) {${move.mover.step(move.data)}
}
void main() {
  int i = me(), n = i - first;
  Member m = load(i);
  if (n < 0 || n >= count) { write(m); return; }
  if (hold >= 0) {
    int side = int(ceil(sqrt(float(count))));
    float gap = 2.0 * range / float(side);
    m.p = home + vec3((float(n % side) - float(side - 1) * 0.5) * gap, 0.0, (float(n / side) - float(side - 1) * 0.5) * gap);
    m.h = vec3(0.0, 0.0, -1.0);
    m.u = vec3(0.0, 1.0, 0.0);
    m.state = float(hold);
    write(m);
    return;
  }
  moveStep(m, n);
  write(m);
}`

const SPAWN = (move: Move) => /* glsl */ `${COMMON}${OUT}
void moveStart(inout Member m, int n) {${move.mover.start(move.data)}
}
void main() {
  int i = me(), n = i - first;
  Member m = Member(vec3(0.0), -1.0, vec3(0.0, 0.0, 1.0), 0.0, vec3(0.0, 1.0, 0.0), 0.0, vec3(0.0), 0.0);
  if (n >= 0 && n < count) {
    moveStart(m, n);
    m.phase = 6.28318530718 * roll(n, 7);
  }
  write(m);
}`

// Each member drawn as one point into the texel of its cell, its numbers summed there.
const SCATTER_VERTEX = (into: 'grid' | 'scent') => /* glsl */ `${COMMON}
void main() {
  Member m = load(first + gl_VertexID);
  ${into === 'grid'
    ? `ivec3 k = cellOf(m.p); ivec3 dims = gridDims;`
    : `ivec3 k = ivec3(floor((m.p - scentOrigin) / scentCell)); ivec3 dims = scentDims;`}
  bool inside = all(greaterThanEqual(k, ivec3(0))) && all(lessThan(k, dims))${into === 'scent' ? ' && m.state == WALK' : ''};
  vec2 size = vec2(dims.x * dims.y, dims.z);
  vec2 at = (vec2(k.x + k.y * dims.x, k.z) + 0.5) / size * 2.0 - 1.0;
  gl_Position = inside ? vec4(at, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  vP = vec4(m.p - gridOrigin, 1.0);
  vV = vec4(m.v, 0.0);
}`.replace(COMMON, `${COMMON}out vec4 vP; out vec4 vV;\n`)

const GRID_FRAGMENT = /* glsl */ `precision highp float;
in vec4 vP; in vec4 vV;
layout(location = 0) out vec4 oP;
layout(location = 1) out vec4 oV;
void main() { oP = vP; oV = vV; }`

const DROP_FRAGMENT = (drop: number) => /* glsl */ `precision highp float;
in vec4 vP; in vec4 vV;
layout(location = 0) out vec4 oS;
void main() { oS = vec4(${f(drop)}, 0.0, 0.0, 0.0); }`

// The scent fading, and spreading to the six cells round.
const SPREAD = (fade: number, spread: number) => /* glsl */ `precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D scentTex;
uniform ivec3 scentDims;
uniform float dt;
layout(location = 0) out vec4 oS;
float at(ivec3 k, float here) {
  if (any(lessThan(k, ivec3(0))) || any(greaterThanEqual(k, scentDims))) return here;
  return texelFetch(scentTex, ivec2(k.x + k.y * scentDims.x, k.z), 0).r;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  ivec3 k = ivec3(c.x % scentDims.x, c.x / scentDims.x, c.y);
  float here = texelFetch(scentTex, c, 0).r;
  float round6 = at(k + ivec3(1, 0, 0), here) + at(k - ivec3(1, 0, 0), here) + at(k + ivec3(0, 1, 0), here)
    + at(k - ivec3(0, 1, 0), here) + at(k + ivec3(0, 0, 1), here) + at(k - ivec3(0, 0, 1), here);
  float spread = min(${f(spread)} * dt, 1.0 / 6.0);
  oS = vec4((here + spread * (round6 - 6.0 * here)) * max(0.0, 1.0 - ${f(fade)} * dt), 0.0, 0.0, 0.0);
}`

type Run = {
  id: number; name: string; sp: Species; move: Move; items: Record<string, string>; made: Set<string>
  first: number; rows: number; count: number; seed: number
  spawned: boolean; landed: string
  grid?: { origin: number[]; cell: number; dims: number[]; target: any }
  scent?: { origin: number[]; cell: number; dims: number[]; targets: any[]; ping: number; drop: any; spread: any }
  step: any; spawn: any; scatter?: any
  meshes: any[]
}

export function swarming() {
  let gpu: {
    T: typeof THREE; renderer: any; H: number
    state: any[]; ping: number
    spots: { a: any; b: any }
    path: { tex: any; count: number; sent: string }
    quad: any; scene: any; camera: any; points: any; pointScene: any
    solids: { glsl: string; uniforms: Record<string, any> } | undefined
  } | undefined
  let runs = new Map<number, Run>()
  let layout = ''
  let last: number | undefined
  let world: Record<string, any> | undefined
  // each item's bones' matrices over its clips, made once
  const rigged = new Map<string, any>()

  const floatTarget = (T: any, w: number, h: number, count: number) =>
    new T.WebGLRenderTarget(w, h, { count, type: T.FloatType, format: T.RGBAFormat, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false })

  const setup = (plugins: Plugins) => {
    if (gpu) return gpu
    const { THREE: T, renderer } = plugins.render3d
    if (!renderer) return undefined
    if (!renderer.extensions.has('EXT_float_blend')) throw new Error('bugs3d sums its swarms into float targets, and this browser cannot blend them (EXT_float_blend)')
    const p = world!.bugs3d
    const H = Math.ceil(p.cap / WIDE)
    const solidsMod = p.blind ? undefined : mod<(plugins: Plugins) => { glsl: string; uniforms: Record<string, any> }>(world!, 'bugs3d', 'solids')
    if (solidsMod) ahead(plugins.wire.scene, 'bugs3d', 'solids')
    const spot = () => {
      const t = new T.DataTexture(new Float32Array(WIDE * H * 4), WIDE, H, T.RGBAFormat, T.FloatType)
      t.minFilter = t.magFilter = T.NearestFilter
      return t
    }
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2))
    quad.frustumCulled = false
    const scene = new T.Scene()
    scene.add(quad)
    const points = new T.Points(new T.BufferGeometry())
    points.frustumCulled = false
    const pointScene = new T.Scene()
    pointScene.add(points)
    const pathTex = new T.DataTexture(new Float32Array(4 * 2), 2, 1, T.RGBAFormat, T.FloatType)
    pathTex.minFilter = pathTex.magFilter = T.NearestFilter
    gpu = {
      T, renderer, H,
      state: [floatTarget(T, WIDE, H, 4), floatTarget(T, WIDE, H, 4)], ping: 0,
      spots: { a: spot(), b: spot() },
      path: { tex: pathTex, count: 0, sent: '' },
      quad, scene, camera: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), points, pointScene,
      solids: solidsMod?.(plugins),
    }
    return gpu
  }

  const raw = (fragmentShader: string, uniforms: Record<string, any>, vertexShader = QUAD, blend = false) => {
    const T = gpu!.T as any
    return new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false,
      ...(blend ? { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation } : { blending: T.NoBlending }),
    })
  }

  const swarmUniforms = () => {
    const T = gpu!.T as any
    return {
      ...gpu!.solids?.uniforms,
      sA: { value: null }, sB: { value: null }, sC: { value: null }, sD: { value: null },
      spotA: { value: gpu!.spots.a }, spotB: { value: gpu!.spots.b },
      aggP: { value: null }, aggV: { value: null }, scentTex: { value: null }, pathTex: { value: gpu!.path.tex },
      first: { value: 0 }, count: { value: 0 }, hold: { value: -1 }, rowState: { value: 0 }, pathCount: { value: 0 },
      seed: { value: 0 }, dt: { value: 0 }, stepN: { value: 0 }, range: { value: 0 }, gridCell: { value: 1 }, scentCell: { value: 1 },
      home: { value: new T.Vector3() }, aim: { value: new T.Vector3() }, gridOrigin: { value: new T.Vector3() }, scentOrigin: { value: new T.Vector3() },
      gridDims: { value: new T.Vector3(1, 1, 1) }, scentDims: { value: new T.Vector3(1, 1, 1) },
    }
  }

  // The rows a swarm's members take, and its passes and parts, made when the swarms change.
  const lay = (plugins: Plugins, rows: Row[], sheet: Sheet, sheetName: string) => {
    const g = gpu!, T = g.T as any
    const table = wordsOf(world!)
    for (const r of runs.values()) unmake(plugins, r)
    runs = new Map()
    let at = 0
    for (const row of [...rows].sort((a, b) => a.id - b.id)) {
      const d = row.data
      const sp = species(sheet, sheetName, d.swarm)
      const { move, items } = speciesWords(table, sp, `the sheet ${sheetName}'s swarm ${d.swarm}`)
      if (d.hold !== null && !move.mover.states.includes(d.hold)) throw new Error(`${row.kind} ${row.id} holds its members in ${d.hold}, and ${d.swarm} moves them in ${move.mover.states.join(', ')}`)
      if (move.mover.paths(move.data) && !modsOf(world!, 'bugs3d', 'paths').length) throw new Error(`the sheet ${sheetName}'s swarm ${d.swarm} follows paths, and the scene names no world.bugs3d.mods.paths`)
      const need = Math.ceil(d.count / WIDE)
      if (at + need > g.H) throw new Error(`world.bugs3d.cap is ${world!.bugs3d.cap}, and the swarms need ${(at + need) * WIDE} texels, whole rows of ${WIDE} a swarm`)
      const run: Run = {
        id: row.id, name: d.swarm, sp, move, items, made: new Set(), first: at * WIDE, rows: need, count: d.count, seed: d.seed >>> 0,
        spawned: false, landed: '', meshes: [],
        step: raw(STEP(move, g.solids?.glsl ?? ''), swarmUniforms()),
        spawn: raw(SPAWN(move), swarmUniforms()),
      }
      if (move.mover.grid) {
        const see = move.data.see, h = move.data.height
        const origin = [d.home[0] - d.range - 2 * see, d.home[1] - see, d.home[2] - d.range - 2 * see]
        const dims = [Math.ceil((2 * d.range + 4 * see) / see), Math.ceil((h[1] + 3 * see) / see), Math.ceil((2 * d.range + 4 * see) / see)]
        if (dims[0] * dims[1] > MOST || dims[2] > MOST) throw new Error(`${d.swarm}'s grid is ${dims.join(' × ')} cells of ${see} metres, wider than ${MOST} texels: raise its see or lower the swarm's range`)
        run.grid = { origin, cell: see, dims, target: floatTarget(T, dims[0] * dims[1], dims[2], 2) }
        run.scatter = raw(GRID_FRAGMENT, swarmUniforms(), SCATTER_VERTEX('grid'), true)
      }
      const scent = move.mover.scent(move.data)
      if (scent) {
        const reach = d.range + scent.smell * 2
        const origin = [d.home[0] - reach, d.home[1], d.home[2] - reach]
        const dims = [Math.ceil((2 * reach) / scent.cell), Math.ceil(scent.tall / scent.cell), Math.ceil((2 * reach) / scent.cell)]
        if (dims[0] * dims[1] > MOST || dims[2] > MOST) throw new Error(`${d.swarm}'s scent field is ${dims.join(' × ')} cells of ${scent.cell} metres, wider than ${MOST} texels: raise its cell or lower its tall or the swarm's range`)
        run.scent = {
          origin, cell: scent.cell, dims, targets: [floatTarget(T, dims[0] * dims[1], dims[2], 1), floatTarget(T, dims[0] * dims[1], dims[2], 1)], ping: 0,
          drop: raw(DROP_FRAGMENT(scent.drop), swarmUniforms(), SCATTER_VERTEX('scent'), true),
          spread: raw(SPREAD(scent.fade, scent.spread), { scentTex: { value: null }, scentDims: { value: new T.Vector3() }, dt: { value: 0 } }),
        }
        for (const t of run.scent.targets) clear(t)
      }
      runs.set(row.id, run)
      at += need
    }
  }

  const clear = (target: any) => {
    const r = gpu!.renderer
    const was = r.getRenderTarget(), colour = r.getClearColor(new (gpu!.T as any).Color()), alpha = r.getClearAlpha()
    r.setRenderTarget(target)
    r.setClearColor(0x000000, 0)
    r.clear(true, false, false)
    r.setClearColor(colour, alpha)
    r.setRenderTarget(was)
  }

  const unmake = (plugins: Plugins, r: Run) => {
    for (const m of r.meshes) { plugins.render3d.scene.remove(m); m.geometry.dispose(); m.material.dispose() }
    r.step.dispose(); r.spawn.dispose(); r.scatter?.dispose()
    r.grid?.target.dispose()
    if (r.scent) { for (const t of r.scent.targets) t.dispose(); r.scent.drop.dispose(); r.scent.spread.dispose() }
  }

  // An item's bones' matrices as a texture: a row a bone, `FRAMES` matrices along it, four texels each (its columns),
  // and after them one texel holding the seconds of the clip that moves it, 0 for a bone no clip moves.
  const rigTexture = (item: string, rig: Rig) => {
    let tex = rigged.get(item)
    if (tex) return tex
    const T = gpu!.T as any
    const bones = Math.max(1, rig.bones), wide = FRAMES * 4 + 1
    const data = new Float32Array(wide * bones * 4)
    const put = (b: number, f: number, m: ArrayLike<number>, from: number) => {
      for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) data[(b * wide + f * 4 + c) * 4 + i] = m[from + c * 4 + i]
    }
    const rest = rig.bones ? rig.pose([]) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    for (let b = 0; b < bones; b++) for (let f = 0; f < FRAMES; f++) put(b, f, rest, rig.bones ? b * 16 : 0)
    // each bone by the last clip that starts on and moves it
    const on = Object.entries(rig.clips).filter(([, c]) => c.start === 'on')
    const by = new Array<number>(bones).fill(-1)
    on.forEach(([, c], k) => { for (const b of c.bones) by[b] = k })
    on.forEach(([clip, c], k) => {
      const mine = by.flatMap((was, b) => (was === k ? [b] : []))
      if (!mine.length) return
      for (let f = 0; f < FRAMES; f++) {
        const m = rig.pose([{ clip, t: (f / FRAMES) * c.seconds }])
        for (const b of mine) put(b, f, m, b * 16)
      }
      for (const b of mine) data[(b * wide + FRAMES * 4) * 4] = c.seconds
    })
    tex = new T.DataTexture(data, wide, bones, T.RGBAFormat, T.FloatType)
    tex.minFilter = tex.magFilter = T.NearestFilter
    tex.needsUpdate = true
    rigged.set(item, tex)
    return tex
  }

  // The copies of one item, every member of the swarm one instance of each of its calls, placed from its texels and
  // posed by its bones in the vertex shader, drawn where the member is in `state` and to nothing where it is not.
  const itemMeshes = (plugins: Plugins, items: ReturnType<Items>, run: Run, state: string, item: string) => {
    const T = gpu!.T as any
    const rig = items.rig(item)
    const tex = rigTexture(item, rig)
    const boned = rig.bones > 0
    return rig.parts.map(({ call, geometry: base }) => {
      const geo = new T.InstancedBufferGeometry()
      // its own attributes over the item's arrays, so letting this one go leaves the item's
      for (const [name, a] of Object.entries(base.attributes) as [string, any][]) geo.setAttribute(name, new T.BufferAttribute(a.array, a.itemSize, a.normalized))
      geo.setIndex(new T.BufferAttribute(base.getIndex()!.array, 1))
      geo.setAttribute('member', new T.InstancedBufferAttribute(Float32Array.from({ length: run.count }, (_, i) => i), 1))
      geo.instanceCount = run.count
      const uniforms = { swA: { value: null }, swB: { value: null }, swC: { value: null }, swRig: { value: tex }, swFirst: { value: run.first }, swClock: { value: 0 }, swState: { value: STATES.indexOf(state) } }
      // the member's place and frame, and the item posed by its bones, laid in where three reads the vertex and its
      // normal; the item's own frame (y up, its head along -z, its left along -x) turned to bugs3d's
      const surface = {
        uniforms,
        vertex: {
          common: `uniform highp sampler2D swA, swB, swC, swRig;
uniform int swFirst;
uniform float swClock, swState;
attribute float member;
${boned ? 'attribute vec4 rigBones;\nattribute vec4 rigWeights;' : ''}
mat4 swBone(int b, float phase) {
  float seconds = texelFetch(swRig, ivec2(${FRAMES * 4}, b), 0).x;
  float u = seconds > 0.0 ? fract(swClock / seconds + phase / 6.28318530718) * ${FRAMES}.0 : 0.0;
  int f0 = int(floor(u)) % ${FRAMES}, f1 = (f0 + 1) % ${FRAMES};
  float k = fract(u);
  mat4 a = mat4(texelFetch(swRig, ivec2(f0 * 4, b), 0), texelFetch(swRig, ivec2(f0 * 4 + 1, b), 0), texelFetch(swRig, ivec2(f0 * 4 + 2, b), 0), texelFetch(swRig, ivec2(f0 * 4 + 3, b), 0));
  mat4 c = mat4(texelFetch(swRig, ivec2(f1 * 4, b), 0), texelFetch(swRig, ivec2(f1 * 4 + 1, b), 0), texelFetch(swRig, ivec2(f1 * 4 + 2, b), 0), texelFetch(swRig, ivec2(f1 * 4 + 3, b), 0));
  return a * (1.0 - k) + c * k;
}
mat4 swSkin(float phase) {
${boned ? `  mat4 m = mat4(0.0);
  for (int k = 0; k < 4; k++) if (rigWeights[k] > 0.0) m += rigWeights[k] * swBone(int(rigBones[k]), phase);
  return m;` : '  return mat4(1.0);'}
}
struct SwMember { vec3 at; float state; vec3 head; float phase; vec3 up; };
SwMember swMember() {
  int i = swFirst + int(member);
  ivec2 t = ivec2(i % ${WIDE}, i / ${WIDE});
  vec4 a = texelFetch(swA, t, 0), b = texelFetch(swB, t, 0), c = texelFetch(swC, t, 0);
  return SwMember(a.xyz, a.w, normalize(b.xyz), b.w, normalize(c.xyz));
}
vec3 swTurn(SwMember m, vec3 v) {
  vec3 l = normalize(cross(m.up, m.head));
  return l * -v.x + m.up * v.y + m.head * -v.z;
}`,
          '?beginnormal_vertex': `{
  SwMember swm = swMember();
  objectNormal = swTurn(swm, mat3(swSkin(swm.phase)) * objectNormal);
}`,
          begin_vertex: `{
  SwMember swm = swMember();
  vec3 swp = (swSkin(swm.phase) * vec4(transformed, 1.0)).xyz;
  transformed = abs(swm.state - swState) < 0.5 ? swm.at + swTurn(swm, swp) : swm.at;
}`,
        },
      }
      const material = items.material(call, surface)
      material.userData.swarm = uniforms
      const mesh = new T.Mesh(geo, material)
      mesh.frustumCulled = false
      mesh.name = `bugs3d swarm ${run.id} ${state} ${call}`
      plugins.render3d.scene.add(mesh)
      return mesh
    })
  }

  const bind = (u: Record<string, any>, run: Run, row: Row, dt: number, stepN: number) => {
    const g = gpu!, s = g.state[g.ping], d = row.data
    u.sA.value = s.textures[0]; u.sB.value = s.textures[1]; u.sC.value = s.textures[2]; u.sD.value = s.textures[3]
    u.first.value = run.first; u.count.value = run.count
    u.hold.value = d.hold === null ? -1 : STATES.indexOf(d.hold)
    u.rowState.value = d.state === 'fly' ? 0 : d.state === 'land' ? 1 : 2
    u.seed.value = run.seed; u.dt.value = dt; u.stepN.value = stepN; u.range.value = d.range
    u.home.value.set(d.home[0], d.home[1], d.home[2])
    u.aim.value.set(d.pos[0], d.pos[1], d.pos[2])
    if (run.grid) {
      u.aggP.value = run.grid.target.textures[0]; u.aggV.value = run.grid.target.textures[1]
      u.gridOrigin.value.set(...run.grid.origin); u.gridCell.value = run.grid.cell; u.gridDims.value.set(...run.grid.dims)
    }
    if (run.scent) {
      u.scentTex.value = run.scent.targets[run.scent.ping].texture
      u.scentOrigin.value.set(...run.scent.origin); u.scentCell.value = run.scent.cell; u.scentDims.value.set(...run.scent.dims)
    }
    u.pathCount.value = g.path.count
  }

  const draw = (material: any, target: any, rows?: [number, number]) => {
    const g = gpu!
    g.quad.material = material
    if (rows) { target.scissor.set(0, rows[0], WIDE, rows[1]); target.scissorTest = true }
    g.renderer.setRenderTarget(target)
    g.renderer.render(g.scene, g.camera)
    if (rows) target.scissorTest = false
  }

  const scatter = (material: any, target: any, count: number) => {
    const g = gpu!, T = g.T as any
    if ((g.points.geometry.getAttribute('position')?.count ?? 0) < count) {
      g.points.geometry.dispose()
      g.points.geometry = new T.BufferGeometry()
      g.points.geometry.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(count * 3), 3))
    }
    g.points.geometry.setDrawRange(0, count)
    g.points.material = material
    g.renderer.setRenderTarget(target)
    g.renderer.render(g.pointScene, g.camera)
  }

  // Each member's own spot of the thing its swarm's row lands on, rolled from the swarm's seed and its number.
  const land = (run: Run, row: Row) => {
    const key = JSON.stringify(row.data.on)
    if (key === run.landed) return
    run.landed = key
    if (row.data.on === null) return
    const [word] = Object.keys(row.data.on)
    const b = wordsOf(world!)[word]
    if (!b || typeof b.spot !== 'function') throw new Error(`bugs3d has no behavior for a perch of the word ${word}: no plugin world.bugs3d.mods.behaviors names delivers it`)
    const a = gpu!.spots.a.image.data as Float32Array, n = gpu!.spots.b.image.data as Float32Array
    for (let i = 0; i < run.count; i++) {
      const s = b.spot(row.data.on[word], roll(run.seed, i, 20), roll(run.seed, i, 21))
      a.set([...s.at, 1], (run.first + i) * 4)
      n.set([...s.normal, 0], (run.first + i) * 4)
    }
    gpu!.spots.a.needsUpdate = true
    gpu!.spots.b.needsUpdate = true
  }

  // The paths the `paths` mods hand, as segments, sent when they change.
  const paths = (plugins: Plugins) => {
    const g = gpu!, T = g.T as any, wire = plugins.wire
    // the mods read only the world and the rows of a kind, which the page holds as the truth does
    const reading = { world: world!, all: (k: string) => wire.rows.filter(r => r.kind === k) } as unknown as W
    const segs: number[] = []
    for (const make of modsOf<(w: W) => { points: number[][] }[]>(world!, 'bugs3d', 'paths'))
      for (const p of make(reading)) for (let i = 1; i < p.points.length; i++) segs.push(...p.points[i - 1], 0, ...p.points[i], 0)
    const key = segs.join(',')
    if (key === g.path.sent) return
    g.path.sent = key
    g.path.count = segs.length / 8
    g.path.tex.dispose()
    const texels = Math.max(2, segs.length / 4)
    g.path.tex = new T.DataTexture(new Float32Array(texels * 4).fill(0).map((_, i) => segs[i] ?? 0), texels, 1, T.RGBAFormat, T.FloatType)
    g.path.tex.minFilter = g.path.tex.magFilter = T.NearestFilter
    g.path.tex.needsUpdate = true
    for (const r of runs.values()) for (const m of [r.step, r.spawn]) m.uniforms.pathTex.value = g.path.tex
  }

  const stepAll = (rows: Map<number, Row>, dt: number, stepN: number) => {
    const g = gpu!
    for (const run of runs.values()) {
      const row = rows.get(run.id)!
      if (run.grid) {
        clear(run.grid.target)
        bind(run.scatter.uniforms, run, row, dt, stepN)
        scatter(run.scatter, run.grid.target, run.count)
      }
      bind(run.step.uniforms, run, row, dt, stepN)
      draw(run.step, g.state[1 - g.ping], [run.first / WIDE, run.rows])
    }
    g.ping = 1 - g.ping
    for (const run of runs.values()) {
      if (!run.scent) continue
      const row = rows.get(run.id)!, s = run.scent
      bind(s.drop.uniforms, run, row, dt, stepN)
      scatter(s.drop, s.targets[s.ping], run.count)
      s.spread.uniforms.scentTex.value = s.targets[s.ping].texture
      s.spread.uniforms.scentDims.value.set(...s.dims)
      s.spread.uniforms.dt.value = dt
      draw(s.spread, s.targets[1 - s.ping])
      s.ping = 1 - s.ping
    }
  }

  return {
    afterTick(plugins: Plugins) {
      const wire = plugins.wire
      world = wire.scene.world!
      const p = world.bugs3d
      const kinds: string[] = p.swarms
      if (!Array.isArray(kinds)) throw new Error('world.bugs3d.swarms is not a list of the kinds whose rows are swarms')
      if (!kinds.length) return
      const g = setup(plugins)
      if (!g) return
      const sheet = json(wire, p.sheet) as Sheet
      checkSwarms(world, sheet, p.sheet)
      const rows = wire.rows.filter(r => kinds.includes(r.kind))
      const shape = rows.map(r => `${r.id}:${r.data.swarm}:${r.data.count}:${r.data.seed}:${r.data.home}:${r.data.range}`).sort().join('|')
      const r = g.renderer
      const was = r.getRenderTarget(), autoClear = r.autoClear
      r.autoClear = false
      if (shape !== layout) { lay(plugins, rows, sheet, p.sheet); layout = shape }
      // the items each swarm is drawn as, made once each has landed
      if ([...runs.values()].some(r => Object.keys(r.items).length)) {
        const items = mod<Items>(world, 'bugs3d', 'items')
        if (!items) throw new Error('bugs3d draws every bug as an item, and the scene names no world.bugs3d.mods.items')
        ahead(wire.scene, 'bugs3d', 'items')
        const drawn = items(plugins)
        for (const run of runs.values()) for (const [state, item] of Object.entries(run.items)) {
          if (run.made.has(state) || !drawn.ready(item)) continue
          run.meshes.push(...itemMeshes(plugins, drawn, run, state, item))
          run.made.add(state)
        }
      }
      const byId = new Map(rows.map(row => [row.id, row]))
      const dt = wire.scene.prefabs.engine.dt
      for (const run of runs.values()) {
        const row = byId.get(run.id)!
        if (!run.spawned) {
          bind(run.spawn.uniforms, run, row, dt, wire.n)
          draw(run.spawn, g.state[g.ping], [run.first / WIDE, run.rows])
          run.spawned = true
        }
        land(run, row)
      }
      paths(plugins)
      if (last === undefined) last = wire.n
      const steps = Math.max(0, Math.min(wire.n - last, p.catch))
      for (let i = 0; i < steps; i++) stepAll(byId, dt, wire.n - steps + i + 1)
      last = wire.n
      r.setRenderTarget(was)
      r.autoClear = autoClear
      const clock = (wire.n + (wire.between ?? 0)) * dt
      const s = g.state[g.ping]
      for (const run of runs.values()) for (const m of run.meshes) {
        const u = m.material.userData.swarm
        u.swA.value = s.textures[0]; u.swB.value = s.textures[1]; u.swC.value = s.textures[2]; u.swClock.value = clock
      }
    },
    // Each swarm this page holds: its row's id, its species and how many members.
    swarms: () => [...runs.values()].map(r => ({ id: r.id, swarm: r.name, count: r.count })),
    // Every member of a swarm, read back from the GPU: its place, the way its head points, the way its back faces, its
    // state. The page's way to pick out one swarm bug, or all of them.
    members(id: number): { pos: number[]; head: number[]; up: number[]; state: string }[] {
      const run = runs.get(id)
      if (!run || !gpu) return []
      const s = gpu.state[gpu.ping], y = run.first / WIDE
      const read = (k: number) => {
        const buf = new Float32Array(WIDE * run.rows * 4)
        gpu!.renderer.readRenderTargetPixels(s, 0, y, WIDE, run.rows, buf, undefined, k)
        return buf
      }
      const [a, b, c] = [read(0), read(1), read(2)]
      return Array.from({ length: run.count }, (_, i) => ({
        pos: [a[i * 4], a[i * 4 + 1], a[i * 4 + 2]], head: [b[i * 4], b[i * 4 + 1], b[i * 4 + 2]], up: [c[i * 4], c[i * 4 + 1], c[i * 4 + 2]], state: STATES[a[i * 4 + 3]] ?? 'none',
      }))
    },
    // The scent field of a trail swarm, read back: its cells and their scent.
    scent(id: number): { dims: number[]; cell: number; origin: number[]; values: Float32Array } | undefined {
      const run = runs.get(id)
      if (!run?.scent || !gpu) return undefined
      const t = run.scent.targets[run.scent.ping], buf = new Float32Array(t.width * t.height * 4)
      gpu.renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, buf)
      const values = new Float32Array(t.width * t.height)
      for (let i = 0; i < values.length; i++) values[i] = buf[i * 4]
      return { dims: run.scent.dims, cell: run.scent.cell, origin: run.scent.origin, values }
    },
    close(plugins: Plugins) {
      for (const r of runs.values()) unmake(plugins, r)
      runs.clear()
      for (const t of rigged.values()) t.dispose()
      rigged.clear()
      if (gpu) {
        for (const t of gpu.state) t.dispose()
        gpu.spots.a.dispose(); gpu.spots.b.dispose(); gpu.path.tex.dispose()
        gpu.quad.geometry.dispose(); gpu.points.geometry.dispose()
      }
      gpu = undefined
      layout = ''
      last = undefined
    },
  }
}
