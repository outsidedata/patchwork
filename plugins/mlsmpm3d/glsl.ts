// mlsmpm3d's shaders. The material is particles, each a texel of eight float textures of one target,
// `mpPw` texels across, particle `i` at (i % mpPw, i / mpPw):
//
//   0 pos  xyz where it is, metres; w its material's row in the parameters texture, or −1 for none
//   1 vel  xyz metres a second; w `p`, what its word remembers
//   2–4    the columns of F, its deformation
//   5–7    the columns of its affine momentum A = m·C − (4·dt·V⁰/Δx²)·τ (Hu et al. 2018, eq. 29):
//                  what it scatters beside its momentum, so the grid never asks its word for its stress
//
// The grid is `cells` [x, y, z] nodes `dx` metres apart from `gridOrigin`, node (i, j, k) the texel
// (i + j·x, k): xyz momentum then velocity, w mass.
//
// A substep: CLEAR the grid; P2G draws each particle as 27 points, one on each node its quadratic weights
// reach, summed by blending; GRID turns momentum to velocity, adds gravity and meets the area's sides and
// what the `solids` mod hands; G2P reads the 27 nodes back and moves each particle, one draw into all eight
// textures. Each particle's F is decomposed once a substep (`mpSvd`), and its word works on the singular
// values.

export const QUAD = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const PRELUDE = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`

// The parameters texture, a row a material: its colour and its word's place, its density, then its word's
// numbers.
const PARAMS = /* glsl */ `
uniform sampler2D mpParams;
float mpParam(int m, int k) { vec4 t = texelFetch(mpParams, ivec2(2 + k / 4, m), 0); return t[k - 4 * (k / 4)]; }
int mpWordOf(int m) { return int(texelFetch(mpParams, ivec2(0, m), 0).w + 0.5); }
float mpDensity(int m) { return texelFetch(mpParams, ivec2(1, m), 0).x; }
`

// What the words may call: a 3×3 singular value decomposition, F = U·diag(S)·Vᵀ with U and V turns (the
// last singular value takes F's sign), by Jacobi sweeps over FᵀF; the Lamé numbers of a stiffness and a
// Poisson's ratio; and the Kirchhoff stress of a St. Venant–Kirchhoff material in Hencky strain, `eps` the
// log of the singular values.
export const MATHS = /* glsl */ `
void mpRotate(inout mat3 A, inout mat3 V, int p, int q) {
  float apq = A[q][p];
  if (abs(apq) < 1e-20) return;
  float theta = (A[q][q] - A[p][p]) / (2.0 * apq);
  float t = sign(theta) / (abs(theta) + sqrt(theta * theta + 1.0));
  if (theta == 0.0) t = 1.0;
  float c = inversesqrt(t * t + 1.0), s = t * c;
  mat3 J = mat3(1.0);
  J[p][p] = c; J[q][q] = c; J[q][p] = s; J[p][q] = -s;
  A = transpose(J) * A * J;
  V = V * J;
}
void mpSvd(mat3 F, out mat3 U, out vec3 S, out mat3 V) {
  mat3 A = transpose(F) * F;
  V = mat3(1.0);
  for (int sweep = 0; sweep < 5; sweep++) { mpRotate(A, V, 0, 1); mpRotate(A, V, 0, 2); mpRotate(A, V, 1, 2); }
  vec3 e = vec3(A[0][0], A[1][1], A[2][2]);
  // largest first
  if (e.x < e.y) { e.xy = e.yx; vec3 c = V[0]; V[0] = V[1]; V[1] = c; }
  if (e.x < e.z) { e.xz = e.zx; vec3 c = V[0]; V[0] = V[2]; V[2] = c; }
  if (e.y < e.z) { e.yz = e.zy; vec3 c = V[1]; V[1] = V[2]; V[2] = c; }
  if (determinant(V) < 0.0) V[2] = -V[2];
  vec3 u0 = F * V[0];
  float s0 = length(u0);
  u0 = s0 > 1e-8 ? u0 / s0 : vec3(1.0, 0.0, 0.0);
  vec3 u1 = F * V[1];
  u1 -= dot(u1, u0) * u0;
  float s1 = length(u1);
  if (s1 > 1e-8) u1 /= s1;
  else {
    u1 = abs(u0.x) < 0.9 ? cross(u0, vec3(1.0, 0.0, 0.0)) : cross(u0, vec3(0.0, 1.0, 0.0));
    u1 = normalize(u1);
  }
  vec3 u2 = cross(u0, u1);
  U = mat3(u0, u1, u2);
  S = vec3(s0, s1, dot(u2, F * V[2]));
}
void mpLame(float E, float nu, out float mu, out float la) {
  mu = E / (2.0 * (1.0 + nu));
  la = E * nu / ((1.0 + nu) * (1.0 - 2.0 * nu));
}
mat3 mpHencky(mat3 U, vec3 eps, float mu, float la) {
  vec3 t = 2.0 * mu * eps + la * (eps.x + eps.y + eps.z);
  return U * mat3(t.x, 0.0, 0.0, 0.0, t.y, 0.0, 0.0, 0.0, t.z) * transpose(U);
}
`

// What the grid and the particles share.
const SPACE = /* glsl */ `
uniform vec3 gridOrigin;
uniform float dx;
uniform ivec3 cells;
uniform int mpPw;
uniform float dt;
uniform float vol;
ivec2 nodeTexel(ivec3 c) { return ivec2(c.x + c.y * cells.x, c.z); }
float spline(float f, int o) {
  if (o == 0) return 0.5 * (1.5 - f) * (1.5 - f);
  if (o == 1) return 0.75 - (f - 1.0) * (f - 1.0);
  return 0.5 * (f - 0.5) * (f - 0.5);
}
`

const STATE = /* glsl */ `
uniform sampler2D sPos;
uniform sampler2D sVel;
uniform sampler2D sF0;
uniform sampler2D sF1;
uniform sampler2D sF2;
uniform sampler2D sA0;
uniform sampler2D sA1;
uniform sampler2D sA2;
`

// Every particle slot emptied: no material; or, as the grid's clear, every texel 0.
export const EMPTY = /* glsl */ `${PRELUDE}
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
layout(location = 3) out vec4 o3;
layout(location = 4) out vec4 o4;
layout(location = 5) out vec4 o5;
layout(location = 6) out vec4 o6;
layout(location = 7) out vec4 o7;
uniform int first;
void main() {
  o0 = first == 1 ? vec4(0.0, 0.0, 0.0, -1.0) : vec4(0.0);
  o1 = vec4(0.0); o2 = vec4(0.0); o3 = vec4(0.0); o4 = vec4(0.0); o5 = vec4(0.0); o6 = vec4(0.0); o7 = vec4(0.0);
}
`

// New particles: point `n` of `fillTex` (xyz where, w its material) put in the slot `start + n`, still
// and undeformed.
export const FILL = {
  vertex: /* glsl */ `${PRELUDE}
uniform sampler2D fillTex;
uniform int fillW;
uniform int start;
uniform int mpPw;
uniform vec2 targetSize;
out vec4 vP;
void main() {
  int n = gl_VertexID;
  vP = texelFetch(fillTex, ivec2(n % fillW, n / fillW), 0);
  int s = start + n;
  vec2 at = (vec2(float(s % mpPw), float(s / mpPw)) + 0.5) / targetSize * 2.0 - 1.0;
  gl_Position = vec4(at, 0.0, 1.0);
  gl_PointSize = 1.0;
}
`,
  fragment: /* glsl */ `${PRELUDE}
in vec4 vP;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
layout(location = 3) out vec4 o3;
layout(location = 4) out vec4 o4;
layout(location = 5) out vec4 o5;
layout(location = 6) out vec4 o6;
layout(location = 7) out vec4 o7;
void main() {
  o0 = vP; o1 = vec4(0.0);
  o2 = vec4(1.0, 0.0, 0.0, 0.0); o3 = vec4(0.0, 1.0, 0.0, 0.0); o4 = vec4(0.0, 0.0, 1.0, 0.0);
  o5 = vec4(0.0); o6 = vec4(0.0); o7 = vec4(0.0);
}
`,
}

// Particle to grid: point `gl_VertexID` is node `o` of particle `n`, put on that node's texel with the
// particle's momentum and mass there by its weight, which the blend sums.
export const P2G = {
  vertex: /* glsl */ `${PRELUDE}${PARAMS}${SPACE}${STATE}
uniform vec2 gridSize;
out vec4 vSum;
void main() {
  int n = gl_VertexID / 27, o = gl_VertexID - 27 * n;
  ivec2 t = ivec2(n % mpPw, n / mpPw);
  vec4 P = texelFetch(sPos, t, 0);
  gl_PointSize = 1.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vSum = vec4(0.0);
  if (P.w < 0.0) return;
  int m = int(P.w + 0.5);
  float mass = mpDensity(m) * vol;
  vec3 v = texelFetch(sVel, t, 0).xyz;
  mat3 A = mat3(texelFetch(sA0, t, 0).xyz, texelFetch(sA1, t, 0).xyz, texelFetch(sA2, t, 0).xyz);
  vec3 g = (P.xyz - gridOrigin) / dx;
  ivec3 base = ivec3(floor(g - 0.5));
  vec3 f = g - vec3(base);
  ivec3 off = ivec3(o - 3 * (o / 3), (o / 3) - 3 * (o / 9), o / 9);
  ivec3 c = base + off;
  if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, cells))) return;
  float w = spline(f.x, off.x) * spline(f.y, off.y) * spline(f.z, off.z);
  vec3 dpos = (vec3(off) - f) * dx;
  vSum = w * vec4(mass * v + A * dpos, mass);
  gl_Position = vec4((vec2(nodeTexel(c)) + 0.5) / gridSize * 2.0 - 1.0, 0.0, 1.0);
}
`,
  fragment: /* glsl */ `${PRELUDE}
in vec4 vSum;
out vec4 oSum;
void main() { oSum = vSum; }
`,
}

// The grid moved: each node's momentum made its velocity, gravity added, kept from leaving through the
// area's floor and sides, held back across them by `friction`, and where it is inside a thing, kept from moving into it and held back across its face by
// `friction`, all as the thing moves.
export const GRID = (meet: string) => /* glsl */ `${PRELUDE}${SPACE}
uniform sampler2D gridSum;
uniform vec3 gravity;
uniform float friction;
out vec4 oVel;
${meet}
// A node's velocity rel, as it moves against a face of normal normal that it is at: its move into the
// face taken away, and its slide across it held back by friction.
void meet(inout vec3 rel, vec3 normal) {
  float vn = dot(rel, normal);
  if (vn >= 0.0) return;
  rel -= vn * normal;
  float slide = length(rel);
  if (slide > 1e-9) rel *= max(0.0, 1.0 - friction * -vn / slide);
}
void wall(inout vec3 v, bool at, vec3 normal) { if (at) meet(v, normal); }
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(gridSum, t, 0);
  oVel = vec4(0.0);
  if (s.w <= 0.0) return;
  ivec3 c = ivec3(t.x - cells.x * (t.x / cells.x), t.x / cells.x, t.y);
  vec3 v = s.xyz / s.w + dt * gravity;
  // the area's floor and sides, two cells in from the grid's edge
  wall(v, c.x < 3, vec3(1.0, 0.0, 0.0)); wall(v, c.x > cells.x - 4, vec3(-1.0, 0.0, 0.0));
  wall(v, c.y < 3, vec3(0.0, 1.0, 0.0)); wall(v, c.y > cells.y - 4, vec3(0.0, -1.0, 0.0));
  wall(v, c.z < 3, vec3(0.0, 0.0, 1.0)); wall(v, c.z > cells.z - 4, vec3(0.0, 0.0, -1.0));
  vec3 x = gridOrigin + vec3(c) * dx;
  int n = meetCount();
  for (int i = 0; i < n; i++) {
    vec3 normal, vel;
    float depth;
    if (!meetOf(i, x, x, 0.0, normal, depth, vel)) continue;
    vec3 rel = v - vel;
    meet(rel, normal);
    v = rel + vel;
  }
  oVel = vec4(v, s.w);
}
`

// Grid to particle: each particle's velocity and its affine part read back from the 27 nodes round it, its
// move, put out of any thing it ended inside, its deformation carried on, decomposed, brought back inside
// what its material can bear by its word, and its stress folded into what it scatters next.
export const G2P = (meet: string, words: string) => /* glsl */ `${PRELUDE}${PARAMS}${SPACE}${STATE}${MATHS}
uniform sampler2D gridVel;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
layout(location = 3) out vec4 o3;
layout(location = 4) out vec4 o4;
layout(location = 5) out vec4 o5;
layout(location = 6) out vec4 o6;
layout(location = 7) out vec4 o7;
${meet}
${words}
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec4 P = texelFetch(sPos, t, 0);
  vec4 Vp = texelFetch(sVel, t, 0);
  mat3 F = mat3(texelFetch(sF0, t, 0).xyz, texelFetch(sF1, t, 0).xyz, texelFetch(sF2, t, 0).xyz);
  if (P.w < 0.0) {
    o0 = P; o1 = Vp; o2 = vec4(F[0], 0.0); o3 = vec4(F[1], 0.0); o4 = vec4(F[2], 0.0);
    o5 = vec4(0.0); o6 = vec4(0.0); o7 = vec4(0.0);
    return;
  }
  int m = int(P.w + 0.5);
  float mass = mpDensity(m) * vol;
  vec3 g = (P.xyz - gridOrigin) / dx;
  ivec3 base = ivec3(floor(g - 0.5));
  vec3 f = g - vec3(base);
  vec3 v = vec3(0.0);
  mat3 C = mat3(0.0);
  for (int k = 0; k < 3; k++) for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
    ivec3 off = ivec3(i, j, k);
    ivec3 c = clamp(base + off, ivec3(0), cells - 1);
    float w = spline(f.x, i) * spline(f.y, j) * spline(f.z, k);
    vec3 gv = texelFetch(gridVel, nodeTexel(c), 0).xyz;
    vec3 dpos = (vec3(off) - f) * dx;
    v += w * gv;
    C += 4.0 / (dx * dx) * w * outerProduct(gv, dpos);
  }
  vec3 was = P.xyz;
  vec3 x = was + dt * v;
  int n = meetCount();
  for (int i = 0; i < n; i++) {
    vec3 normal, vel;
    float depth;
    if (meetOf(i, x, was, 0.0, normal, depth, vel)) x += normal * depth;
  }
  vec3 lo = gridOrigin + 2.0 * dx, hi = gridOrigin + (vec3(cells) - 2.0) * dx;
  x = clamp(x, lo, hi);
  F = (mat3(1.0) + dt * C) * F;
  mat3 U, V; vec3 S;
  mpSvd(F, U, S, V);
  float p = Vp.w;
  int word = mpWordOf(m);
  mpPlastic(word, S, p, m);
  F = U * mat3(S.x, 0.0, 0.0, 0.0, S.y, 0.0, 0.0, 0.0, S.z) * transpose(V);
  mat3 tau = mpStress(word, U, S, V, p, m);
  mat3 A = -dt * vol * 4.0 / (dx * dx) * tau + mass * C;
  o0 = vec4(x, P.w); o1 = vec4(v, p); o2 = vec4(F[0], 0.0); o3 = vec4(F[1], 0.0); o4 = vec4(F[2], 0.0);
  o5 = vec4(A[0], 0.0); o6 = vec4(A[1], 0.0); o7 = vec4(A[2], 0.0);
}
`

// What meets nothing: a scene with no `solids` mod.
export const NOTHING = /* glsl */ `
int meetCount() { return 0; }
bool meetOf(int i, vec3 x, vec3 was, float clear, out vec3 normal, out float depth, out vec3 vel) { normal = vec3(0.0); depth = 0.0; vel = vec3(0.0); return false; }
`

// The splice each particle is drawn through: an instance of a small ball at its place, in its material's
// colour; an empty slot drawn nowhere.
export const DRAWN = {
  vertex: {
    common: /* glsl */ `
uniform highp sampler2D mpPosTex;
uniform highp sampler2D mpParams;
uniform int mpPw;
uniform float mpSize;
varying vec3 vMpColour;
`,
    begin_vertex: /* glsl */ `
vec4 mpP = texelFetch(mpPosTex, ivec2(gl_InstanceID % mpPw, gl_InstanceID / mpPw), 0);
vMpColour = mpP.w < 0.0 ? vec3(0.0) : texelFetch(mpParams, ivec2(0, int(mpP.w + 0.5)), 0).rgb;
transformed = mpP.w < 0.0 ? vec3(0.0, -1.0e6, 0.0) : position * mpSize + mpP.xyz;
`,
  },
  fragment: {
    common: /* glsl */ `
varying vec3 vMpColour;
`,
    color_fragment: /* glsl */ `
diffuseColor.rgb = vMpColour;
`,
  },
}
