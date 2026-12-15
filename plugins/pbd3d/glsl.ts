// pbd3d's shaders. The grains are texels of one two-texture state target, `pdPw` texels across, grain `i` at
// (i % pdPw, i / pdPw):
//
//   0 pos  xyz where it is, metres; w its material's row in the parameters texture, or −1 for none
//   1 vel  xyz metres a second; w its radius, metres
//
// A substep: PREDICT each grain's place from its velocity and gravity; CLEAR the slots and BIN every grain
// into the cell it is in, one slot target a pass, each holding the smallest grain index above the one
// before it (a MIN blend); SOLVE, round after round, each grain pushed out of the grains in the 27 cells
// round it by its word, then out of the things it meets and the area's floor and sides, both with friction;
// FINISH, its velocity what it moved over the substep.
//
// The grid is `cells` [x, y, z] cells `cell` metres across from `gridOrigin`, cell (i, j, k) the texel
// (i + j·x, k) of each slot target.

export const QUAD = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const PRELUDE = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`

// A row a material: its colour and its word's place; density, vary, rough; then its word's numbers.
const PARAMS = /* glsl */ `
uniform sampler2D pdParams;
float pdParam(int m, int k) { vec4 t = texelFetch(pdParams, ivec2(2 + k / 4, m), 0); return t[k - 4 * (k / 4)]; }
int pdWordOf(int m) { return int(texelFetch(pdParams, ivec2(0, m), 0).w + 0.5); }
float pdDensity(int m) { return texelFetch(pdParams, ivec2(1, m), 0).x; }
`

const SPACE = /* glsl */ `
uniform vec3 gridOrigin;
uniform float cell;
uniform ivec3 cells;
uniform int pdPw;
uniform float dt;
ivec2 grainTexel(int i) { return ivec2(i % pdPw, i / pdPw); }
ivec3 cellOf(vec3 x) { return clamp(ivec3(floor((x - gridOrigin) / cell)), ivec3(0), cells - 1); }
ivec2 cellTexel(ivec3 c) { return ivec2(c.x + c.y * cells.x, c.z); }
`

const TWO = /* glsl */ `
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
`

// Every grain slot emptied.
export const EMPTY = /* glsl */ `${PRELUDE}${TWO}
void main() { o0 = vec4(0.0, 0.0, 0.0, -1.0); o1 = vec4(0.0); }
`

// Every slot of a cell no grain: an index above any there is.
export const CLEAR = /* glsl */ `${PRELUDE}
out vec4 o;
void main() { o = vec4(1e9); }
`

// New grains: point `n` of `fillPos` (xyz, material) and `fillSize` (x radius) put in slot `start + n`, still.
export const FILL = {
  vertex: /* glsl */ `${PRELUDE}
uniform sampler2D fillPos;
uniform sampler2D fillSize;
uniform int fillW;
uniform int start;
uniform int pdPw;
uniform vec2 targetSize;
out vec4 vP;
out float vR;
void main() {
  int n = gl_VertexID;
  ivec2 t = ivec2(n % fillW, n / fillW);
  vP = texelFetch(fillPos, t, 0);
  vR = texelFetch(fillSize, t, 0).x;
  int s = start + n;
  gl_Position = vec4((vec2(float(s % pdPw), float(s / pdPw)) + 0.5) / targetSize * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}
`,
  fragment: /* glsl */ `${PRELUDE}
in vec4 vP;
in float vR;
${TWO}
void main() { o0 = vP; o1 = vec4(0.0, 0.0, 0.0, vR); }
`,
}

// Where each grain would be with nothing in its way.
export const PREDICT = /* glsl */ `${PRELUDE}
uniform sampler2D sPos;
uniform sampler2D sVel;
uniform float dt;
uniform vec3 gravity;
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec4 P = texelFetch(sPos, t, 0);
  if (P.w < 0.0) { o = P; return; }
  vec3 v = texelFetch(sVel, t, 0).xyz + dt * gravity;
  o = vec4(P.xyz + dt * v, P.w);
}
`

// One slot: grain `gl_VertexID` put on its cell's texel when its index is above what the slot before holds
// there; the blend keeps the smallest.
export const BIN = {
  vertex: /* glsl */ `${PRELUDE}${SPACE}
uniform sampler2D pred;
uniform sampler2D before;
uniform int first;
uniform vec2 gridSize;
out float vI;
void main() {
  int i = gl_VertexID;
  vec4 P = texelFetch(pred, grainTexel(i), 0);
  gl_PointSize = 1.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vI = float(i);
  if (P.w < 0.0) return;
  ivec2 c = cellTexel(cellOf(P.xyz));
  if (first == 0 && vI <= texelFetch(before, c, 0).x) return;
  gl_Position = vec4((vec2(c) + 0.5) / gridSize * 2.0 - 1.0, 0.0, 1.0);
}
`,
  fragment: /* glsl */ `${PRELUDE}
in float vI;
out vec4 o;
void main() { o = vec4(vI); }
`,
}

// One round: each grain moved by every grain it touches, then out of what it meets and the area's sides.
export const SOLVE = (meet: string, words: string, slots: number) => /* glsl */ `${PRELUDE}${PARAMS}${SPACE}
uniform sampler2D sPos;
uniform sampler2D sVel;
uniform sampler2D pred;
${Array.from({ length: slots }, (_, k) => `uniform sampler2D slot${k};`).join('\n')}
uniform vec3 lo;
uniform vec3 hi;
uniform float friction;
out vec4 o;
${meet}
${words}
float slotAt(int k, ivec2 c) {
${Array.from({ length: slots }, (_, k) => `  ${k ? 'else ' : ''}if (k == ${k}) return texelFetch(slot${k}, c, 0).x;`).join('\n')}
  return 1e9;
}
// pushed out by \`depth\` along \`n\`, its slide along it held back by friction
vec3 against(vec3 n, float depth, vec3 slip) {
  vec3 t = slip - dot(slip, n) * n;
  float tl = length(t);
  return n * depth - (tl > 1e-9 ? t * min(friction * depth / tl, 1.0) : vec3(0.0));
}
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec4 P = texelFetch(pred, t, 0);
  if (P.w < 0.0) { o = P; return; }
  int me = t.x + t.y * pdPw;
  int m = int(P.w + 0.5);
  vec3 X = texelFetch(sPos, t, 0).xyz;
  float r = texelFetch(sVel, t, 0).w;
  float mass = pdDensity(m) * r * r * r;
  int word = pdWordOf(m);
  vec3 sum = vec3(0.0);
  float n = 0.0;
  ivec3 c0 = cellOf(P.xyz);
  for (int dz = -1; dz <= 1; dz++) for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    ivec3 c = c0 + ivec3(dx, dy, dz);
    if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, cells))) continue;
    ivec2 ct = cellTexel(c);
    for (int k = 0; k < ${slots}; k++) {
      float f = slotAt(k, ct);
      if (f > 1e8) break;
      int j = int(f + 0.5);
      if (j == me) continue;
      ivec2 tj = grainTexel(j);
      vec4 Pj = texelFetch(pred, tj, 0);
      float rj = texelFetch(sVel, tj, 0).w;
      vec3 d = P.xyz - Pj.xyz;
      float dist = length(d);
      if (dist < 1e-7) continue;
      int mj = int(Pj.w + 0.5);
      float massj = pdDensity(mj) * rj * rj * rj;
      vec3 slip = (P.xyz - X) - (Pj.xyz - texelFetch(sPos, tj, 0).xyz);
      vec3 move = pdContact(word, m, mj, d / dist, dist - r - rj, slip, massj / (mass + massj));
      if (dot(move, move) > 0.0) { sum += move; n += 1.0; }
    }
  }
  vec3 x = P.xyz + (n > 0.0 ? sum / n : vec3(0.0));
  int count = meetCount();
  for (int i = 0; i < count; i++) {
    vec3 normal, vel;
    float depth;
    if (meetOf(i, x, X, r, normal, depth, vel)) x += against(normal, depth, (x - X) - vel * dt);
  }
  vec3 a = lo + r, b = hi - r;
  if (x.y < a.y) x += against(vec3(0.0, 1.0, 0.0), a.y - x.y, x - X);
  if (x.x < a.x) x += against(vec3(1.0, 0.0, 0.0), a.x - x.x, x - X);
  if (x.x > b.x) x += against(vec3(-1.0, 0.0, 0.0), x.x - b.x, x - X);
  if (x.z < a.z) x += against(vec3(0.0, 0.0, 1.0), a.z - x.z, x - X);
  if (x.z > b.z) x += against(vec3(0.0, 0.0, -1.0), x.z - b.z, x - X);
  x = clamp(x, a, vec3(b.x, hi.y - r, b.z));
  o = vec4(x, P.w);
}
`

// What the substep moved each grain is its velocity, and where it got to is where it is.
export const FINISH = /* glsl */ `${PRELUDE}
uniform sampler2D sPos;
uniform sampler2D sVel;
uniform sampler2D pred;
uniform float dt;
${TWO}
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec4 P = texelFetch(sPos, t, 0);
  vec4 V = texelFetch(sVel, t, 0);
  if (P.w < 0.0) { o0 = P; o1 = V; return; }
  vec3 x = texelFetch(pred, t, 0).xyz;
  o0 = vec4(x, P.w);
  o1 = vec4((x - P.xyz) / dt, V.w);
}
`

// What meets nothing: a scene with no \`solids\` mod.
export const NOTHING = /* glsl */ `
int meetCount() { return 0; }
bool meetOf(int i, vec3 x, vec3 was, float clear, out vec3 normal, out float depth, out vec3 vel) { normal = vec3(0.0); depth = 0.0; vel = vec3(0.0); return false; }
`

// The splice each grain is drawn through: an instance of a ball its own size at its place, turned its own
// way, in its material's colour shaded by its own amount and with its material's finish; an empty slot
// drawn nowhere.
export const DRAWN = {
  vertex: {
    common: /* glsl */ `
uniform highp sampler2D pdPosTex;
uniform highp sampler2D pdVelTex;
uniform highp sampler2D pdParams;
uniform int pdPw;
varying vec3 vPdColour;
varying float vPdRough;
float pdHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
mat3 pdTurn(float n) {
  vec3 a = normalize(vec3(pdHash(n) - 0.5, pdHash(n + 1.0) - 0.5, pdHash(n + 2.0) - 0.5) + 1e-4);
  float g = pdHash(n + 3.0) * 6.2831853, c = cos(g), s = sin(g), k = 1.0 - c;
  return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s,
              a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s,
              a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k);
}
`,
    beginnormal_vertex: /* glsl */ `
mat3 pdR = pdTurn(float(gl_InstanceID));
objectNormal = pdR * objectNormal;
`,
    begin_vertex: /* glsl */ `
ivec2 pdT = ivec2(gl_InstanceID % pdPw, gl_InstanceID / pdPw);
vec4 pdP = texelFetch(pdPosTex, pdT, 0);
float pdR2 = texelFetch(pdVelTex, pdT, 0).w * 2.0;
int pdM = int(pdP.w + 0.5);
vec4 pdC = texelFetch(pdParams, ivec2(0, max(pdM, 0)), 0);
vec4 pdOwn = texelFetch(pdParams, ivec2(1, max(pdM, 0)), 0);
vPdColour = pdC.rgb * (1.0 + pdOwn.y * (pdHash(float(gl_InstanceID) + 7.0) * 2.0 - 1.0));
vPdRough = pdOwn.z;
transformed = pdP.w < 0.0 ? vec3(0.0, -1.0e6, 0.0) : pdR * position * pdR2 + pdP.xyz;
`,
  },
  fragment: {
    common: /* glsl */ `
varying vec3 vPdColour;
varying float vPdRough;
`,
    color_fragment: /* glsl */ `
diffuseColor.rgb = vPdColour;
`,
    roughnessmap_fragment: /* glsl */ `
roughnessFactor = vPdRough;
`,
  },
}
