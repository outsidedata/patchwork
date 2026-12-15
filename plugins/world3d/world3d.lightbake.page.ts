// world3d's light bake page (`world3d.lightbake.html`), opened by `bakeLight` (`world3d.lightbake.ts`) in a headless
// Chrome on the GPU, never by a game. It is handed the place's BVH, triangles and lamps, and each room's triangles in
// its picture's space with the range of its lamps, traces them in WebGL2 and posts back what it lit. Every ray is a
// walk of the BVH (`world3d.bvh.ts` says its rows).
//
// Room by room. A picture's texel is a sample where one of the room's triangles covers it: they are drawn in the
// picture's space into a position and a normal target, then eight times more shifted a texel each way where nothing
// was drawn yet, so a texel a triangle's edge only grazes is still lit. Then the passes, each drawn over the samples in
// tiles, round by round, each round a new random number a sample:
//   direct   each of the room's lamps whose reach meets the sample and which faces it, its light as three lights it (its
//            colour times N·L and three's getDistanceAttenuation of its distance and decay), if a ray from the sample
//            to a point of the ball of `lamp.radius` round it meets nothing before the lamp's `near`
//   ao       one ray a round about the normal, cosine weighted: a surface met nearer than `ao.reach` occludes
// Each sum is divided by its rounds and posted as RGBA floats: `room.<n>.cover`, `room.<n>.direct`, `room.<n>.ao`.
type Input = {
  settings: { bias: number; lamp: { radius: number; rays: number }; ao: { rays: number; reach: number } }
  rooms: { width: number; height: number; raster: number; lamps: [number, number] }[]
  parts: Record<string, [number, number]>
}

const post = (what: string, body: BodyInit) => fetch(`/__lightbake/${what}`, { method: 'POST', body })
const log = (t: string) => post('log', t)
addEventListener('error', e => post('error', String(e.error?.stack ?? e.message)))
addEventListener('unhandledrejection', e => post('error', String(e.reason?.stack ?? e.reason)))

const TILE = 512
const NW = 4096, TW = 3072

const COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uNodes, uTris, uLamps;
uniform int uLampFirst, uLampCount;
uniform uint uSeed;
uniform float uBias;
uint rng;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rand() { rng = pcg(rng); return float(rng) / 4294967296.0; }
void seed() { rng = pcg(uint(gl_FragCoord.x) + pcg(uint(gl_FragCoord.y) + pcg(uSeed))); }
vec4 at(sampler2D t, int i, int w) { return texelFetch(t, ivec2(i % w, i / w), 0); }
const float PI = 3.14159265;
vec3 sphere() { float z = rand() * 2.0 - 1.0, a = rand() * 2.0 * PI, r = sqrt(max(0.0, 1.0 - z * z)); return vec3(r * cos(a), r * sin(a), z); }
vec3 cosine(vec3 n) {
  float a = rand() * 2.0 * PI, r = sqrt(rand());
  vec3 t = normalize(abs(n.y) < 0.99 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0)));
  vec3 b = cross(n, t);
  return normalize(t * (r * cos(a)) + b * (r * sin(a)) + n * sqrt(max(0.0, 1.0 - r * r)));
}
// the nearest triangle the ray meets before far (any one, with any): its distance, its number in the BVH's order,
// its barycentric u, v, and whether it is met from behind
bool trace(vec3 o, vec3 d, float far, bool any, out float hitT, out int hitTri, out vec2 hitUv, out bool back) {
  vec3 inv = 1.0 / d;
  int stack[48];
  int sp = 0;
  stack[sp++] = 0;
  hitT = far; hitTri = -1; back = false; hitUv = vec2(0);
  while (sp > 0) {
    int i = stack[--sp];
    vec4 a = at(uNodes, i * 2, ${NW}), b = at(uNodes, i * 2 + 1, ${NW});
    vec3 t0 = (a.xyz - o) * inv, t1 = (b.xyz - o) * inv;
    vec3 mn = min(t0, t1), mx = max(t0, t1);
    float near = max(max(mn.x, mn.y), max(mn.z, 0.0)), farT = min(min(mx.x, mx.y), min(mx.z, hitT));
    if (near > farT + 1e-6 * (1.0 + farT)) continue;
    if (b.w == 0.0) {
      if (sp < 46) { stack[sp++] = int(a.w); stack[sp++] = i + 1; }
      continue;
    }
    int first = int(a.w), n = int(b.w);
    for (int k = first; k < first + n; k++) {
      vec3 p0 = at(uTris, k * 3, ${TW}).xyz, p1 = at(uTris, k * 3 + 1, ${TW}).xyz, p2 = at(uTris, k * 3 + 2, ${TW}).xyz;
      vec3 e1 = p1 - p0, e2 = p2 - p0, q = cross(d, e2);
      float det = dot(e1, q);
      if (abs(det) < 1e-10) continue;
      vec3 s = o - p0;
      float u = dot(s, q) / det;
      if (u < 0.0 || u > 1.0) continue;
      vec3 r = cross(s, e1);
      float v = dot(d, r) / det;
      if (v < 0.0 || u + v > 1.0) continue;
      float t = dot(e2, r) / det;
      if (t > 0.0 && t < hitT) {
        hitT = t; hitTri = k; hitUv = vec2(u, v); back = det < 0.0;
        if (any) return true;
      }
    }
  }
  return hitTri >= 0;
}
bool blocked(vec3 o, vec3 d, float far) { float t; int k; vec2 uv; bool b; return trace(o, d, far, true, t, k, uv, b); }
float falloff(float d, float cutoff, float decay) {
  float f = 1.0 / max(pow(d, decay), 0.01);
  if (cutoff > 0.0) { float x = clamp(1.0 - pow(d / cutoff, 4.0), 0.0, 1.0); f *= x * x; }
  return f;
}
`
const QUAD = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0, 1); }`

const RASTER_V = `#version 300 es
in vec2 uv; in vec3 pos; in vec3 nrm;
uniform vec2 uShift;
out vec3 vPos; out vec3 vNrm;
void main() { vPos = pos; vNrm = nrm; gl_Position = vec4(uv * 2.0 - 1.0 + uShift, 0, 1); }`
const RASTER_F = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNrm;
layout(location = 0) out vec4 oPos; layout(location = 1) out vec4 oNrm;
void main() { oPos = vec4(vPos, 1); oNrm = vec4(normalize(vNrm), 0); }`

const DIRECT = COMMON + `
uniform sampler2D uPos, uNrm;
uniform float uRadius;
out vec4 o;
void main() {
  seed();
  vec4 P = texelFetch(uPos, ivec2(gl_FragCoord.xy), 0);
  if (P.w == 0.0) discard;
  vec3 n = normalize(texelFetch(uNrm, ivec2(gl_FragCoord.xy), 0).xyz);
  vec3 from = P.xyz + n * uBias;
  vec3 sum = vec3(0);
  for (int i = uLampFirst; i < uLampFirst + uLampCount; i++) {
    vec4 a = texelFetch(uLamps, ivec2(i * 3, 0), 0), c = texelFetch(uLamps, ivec2(i * 3 + 1, 0), 0), e = texelFetch(uLamps, ivec2(i * 3 + 2, 0), 0);
    vec3 L = a.xyz - P.xyz;
    float d = length(L);
    if (a.w > 0.0 && d >= a.w) continue;
    float ndl = dot(n, L / d);
    if (ndl <= 0.0) continue;
    vec3 E = c.rgb * ndl * falloff(d, a.w, c.w);
    vec3 to = a.xyz + sphere() * uRadius * pow(rand(), 1.0 / 3.0) - from;
    float len = length(to);
    if (blocked(from, to / len, max(len - e.y, 0.0))) continue;
    sum += E;
  }
  o = vec4(sum, 0);
}`

const AO = COMMON + `
uniform sampler2D uPos, uNrm;
uniform float uAoReach;
out vec4 o;
void main() {
  seed();
  vec4 P = texelFetch(uPos, ivec2(gl_FragCoord.xy), 0);
  if (P.w == 0.0) discard;
  vec3 n = normalize(texelFetch(uNrm, ivec2(gl_FragCoord.xy), 0).xyz);
  float t; int k; vec2 uv; bool back;
  bool hit = trace(P.xyz + n * uBias, cosine(n), uAoReach, true, t, k, uv, back);
  o = vec4(0, 0, 0, hit ? 0.0 : 1.0);
}`

async function main() {
  const input: Input = await (await fetch('/__lightbake/in.json')).json()
  const all = new Float32Array(await (await fetch('/__lightbake/in.bin')).arrayBuffer())
  const s = input.settings
  const canvas = document.querySelector('canvas')!
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, preserveDrawingBuffer: false })!
  if (!gl) throw new Error('no WebGL2')
  for (const e of ['EXT_color_buffer_float', 'EXT_float_blend']) if (!gl.getExtension(e)) throw new Error(`no ${e}`)
  log(`GPU ${gl.getParameter(gl.RENDERER)}`)

  // the input's parts, in their order, each RGBA floats of its width and height
  let off = 0
  const part: Record<string, { tex: WebGLTexture; w: number; h: number }> = {}
  const texture = (w: number, h: number, data: Float32Array | null) => {
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    return t
  }
  for (const [name, [w, h]] of Object.entries(input.parts)) {
    part[name] = { tex: texture(w, h, all.subarray(off, off + w * h * 4)), w, h }
    off += w * h * 4
  }

  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(sh)}`)
      gl.attachShader(p, sh)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(p)}`)
    return p
  }
  // a target of `n` RGBA float textures, `w` by `h`
  const target = (w: number, h: number, n = 1, stencil = false) => {
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    const texs = Array.from({ length: n }, (_, i) => {
      const t = texture(w, h, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)
      return t
    })
    if (stencil) {
      const rb = gl.createRenderbuffer()!
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, rb)
    }
    gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('a target is incomplete')
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | (stencil ? gl.STENCIL_BUFFER_BIT : 0))
    return { fb, texs, w, h }
  }
  type Target = ReturnType<typeof target>
  const read = async (t: Target, i = 0, scale = 1) => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fb)
    gl.readBuffer(gl.COLOR_ATTACHMENT0 + i)
    const out = new Float32Array(t.w * t.h * 4)
    gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.FLOAT, out)
    if (scale !== 1) for (let k = 0; k < out.length; k++) out[k] *= scale
    return out
  }
  const send = async (name: string, data: Float32Array) => { await post(`out/${encodeURIComponent(name)}`, data as unknown as BodyInit); log(`posted ${name}`) }
  // the GPU's queue emptied, and a turn of the page's own, so no draw waits behind too many
  const settle = () => { gl.finish(); return new Promise(r => setTimeout(r, 0)) }

  const quad = gl.createVertexArray()!
  const uniforms = (p: WebGLProgram, u: Record<string, number | number[] | WebGLTexture>) => {
    let unit = 0
    for (const [k, v] of Object.entries(u)) {
      const loc = gl.getUniformLocation(p, k)
      if (loc === null) continue
      if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(loc, unit++) }
      else if (Array.isArray(v)) (v.length === 2 ? gl.uniform2fv : gl.uniform3fv).call(gl, loc, v)
      else if (k === 'uLampFirst' || k === 'uLampCount') gl.uniform1i(loc, v)
      else if (k === 'uSeed') gl.uniform1ui(loc, v)
      else gl.uniform1f(loc, v)
    }
  }
  const shared = { uNodes: part.nodes.tex, uTris: part.tris.tex, uLamps: part.lamps.tex, uBias: s.bias }
  // `rounds` rounds of `p` drawn over every tile of `t`, added up
  const passes = async (label: string, p: WebGLProgram, t: Target, rounds: number, u: (round: number) => Record<string, number | number[] | WebGLTexture>) => {
    gl.useProgram(p)
    gl.bindVertexArray(quad)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb)
    gl.viewport(0, 0, t.w, t.h)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.enable(gl.SCISSOR_TEST)
    const started = performance.now()
    for (let r = 0; r < rounds; r++) {
      uniforms(p, { ...shared, ...u(r), uSeed: r * 7919 + 17 })
      for (let y = 0; y < t.h; y += TILE) for (let x = 0; x < t.w; x += TILE) {
        gl.scissor(x, y, TILE, TILE)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        await settle()
      }
    }
    log(`${label}: ${rounds} rounds, ${((performance.now() - started) / 1000).toFixed(1)}s`)
    gl.disable(gl.SCISSOR_TEST)
    gl.disable(gl.BLEND)
  }
  const free = (t: Target) => { for (const x of t.texs) gl.deleteTexture(x); gl.deleteFramebuffer(t.fb) }

  const raster = program(RASTER_V, RASTER_F)
  const direct = program(QUAD, DIRECT)
  const ao = program(QUAD, AO)
  for (let n = 0; n < input.rooms.length; n++) {
    const room = input.rooms[n]
    const tris = all.subarray(off, off + room.raster * 8)
    off += room.raster * 8
    if (!room.width) continue
    const W = room.width, H = room.height
    // the room's samples: its triangles drawn in its picture's space, then shifted a texel where nothing is yet
    const cover = target(W, H, 2, true)
    {
      gl.useProgram(raster)
      const vb = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, vb)
      gl.bufferData(gl.ARRAY_BUFFER, tris, gl.STATIC_DRAW)
      const vao = gl.createVertexArray()!
      gl.bindVertexArray(vao)
      for (const [name, size, offset] of [['uv', 2, 0], ['pos', 3, 2], ['nrm', 3, 5]] as const) {
        const loc = gl.getAttribLocation(raster, name)
        gl.enableVertexAttribArray(loc)
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, offset * 4)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, cover.fb)
      gl.viewport(0, 0, W, H)
      gl.enable(gl.STENCIL_TEST)
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
      // each texel drawn once: where its stencil is not yet 1, which the draw makes it
      gl.stencilFunc(gl.NOTEQUAL, 1, 0xff)
      const shift = gl.getUniformLocation(raster, 'uShift')
      for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        gl.uniform2f(shift, x / W, y / H)
        gl.drawArrays(gl.TRIANGLES, 0, room.raster)
      }
      gl.disable(gl.STENCIL_TEST)
      gl.bindVertexArray(null)
      gl.deleteVertexArray(vao)
      gl.deleteBuffer(vb)
      await settle()
    }
    await send(`room.${n}.cover`, await read(cover, 0))
    const lit = target(W, H)
    await passes(`room ${n} direct, ${room.lamps[1]} lamps`, direct, lit, s.lamp.rays, () => ({ uPos: cover.texs[0], uNrm: cover.texs[1], uRadius: s.lamp.radius, uLampFirst: room.lamps[0], uLampCount: room.lamps[1] }))
    await send(`room.${n}.direct`, await read(lit, 0, 1 / s.lamp.rays))
    free(lit)
    const dark = target(W, H)
    await passes(`room ${n} ao`, ao, dark, s.ao.rays, () => ({ uPos: cover.texs[0], uNrm: cover.texs[1], uAoReach: s.ao.reach }))
    await send(`room.${n}.ao`, await read(dark, 0, 1 / s.ao.rays))
    free(dark)
    free(cover)
  }
  await post('done', '')
}

main()
