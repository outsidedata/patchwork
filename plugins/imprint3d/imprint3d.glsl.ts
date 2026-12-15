// imprint3d's bend of terrain3d's ground (`imprint3d.plugin.ts`; terrain3d's Bends, `terrain3d.plugin.ts`): the
// GLSL that says how far terrain3d's drawn surface is moved at a ground point, so the soft ground is the land
// itself, drawn by terrain3d with its own look, and pressed down where something has pressed it. The land is
// never raised: unpressed, the surface is the land as terrain3d draws it everywhere, near or far, so nothing
// marks where imprint3d's window ends.
//
// The window's textures hold each lattice point of the land: `iField` its height (r), when it was last pressed
// (g, seconds of the page's clock) and how far it was pressed then (b, metres); `iKeeps<t>` the share of it each
// ground covers, four grounds a texture. Over a point the ground lies Σ share·depth thick; what is pressed out of
// it is the press as it was, filled back in as exp(−age/recover) by the shares' recover, spread over `soft`
// points round it, and never more than the ground is thick. The surface at a point is moved down by that,
// thinned to nothing over the last `fade` metres of the reach, so a print far off fades out. A point outside the
// window or with no land yet moves it nothing. `iBend(xz)` is that, blended between the four
// lattice points round xz, so a vertex of terrain3d's finest ring, which stands on a lattice point, is moved by
// that point's own.
import type { Ground } from './imprint3d.sim.ts'

// The bend's GLSL for the grounds of a grounds file, in order, and the name of its function.
export function bendOf(grounds: Ground[]) {
  const G = grounds.length, T = Math.ceil(G / 4)
  const SOFT = Math.max(...grounds.map(g => g.soft))
  const keeps = Array.from({ length: T }, (_, t) => `uniform highp sampler2D iKeeps${t};`).join('\n')
  const glsl = /* glsl */ `
#define I_G ${G}
#define I_SOFT ${SOFT}
uniform highp sampler2D iField;
${keeps}
uniform ivec2 iO;
uniform int iN;
uniform float iCell;
uniform float iTime;
uniform vec3 iCam;
uniform vec2 iReach;
uniform float iDepth[ I_G ];
uniform float iSoft[ I_G ];
uniform float iRecover[ I_G ];
// The window: whether lattice point p is in it, and the texel it is held in.
bool iIn( ivec2 p ) {
  ivec2 r = p - iO;
  return r.x >= 0 && r.y >= 0 && r.x < iN && r.y < iN;
}
ivec2 iSlot( ivec2 p ) { return p - iN * ivec2( floor( vec2( p ) / float( iN ) ) ); }
void iShares( ivec2 s, out float sh[ I_G ] ) {
${Array.from({ length: T }, (_, t) => `  vec4 k${t} = texelFetch( iKeeps${t}, s, 0 );`).join('\n')}
${grounds.map((_, k) => `  sh[ ${k} ] = k${k >> 2}.${'xyzw'[k & 3]};`).join('\n')}
}
// How much of the ground is left at point p over the last \`fade\` metres of its reach: 1 inside, 0 at the reach.
float iFadeAt( ivec2 p ) {
  return smoothstep( 0.0, 1.0, clamp( ( iReach.x - distance( vec2( p ) * iCell, iCam.xz ) ) / iReach.y, 0.0, 1.0 ) );
}
// What is pressed out of point p now, in metres.
float iDentAt( ivec2 p ) {
  if ( !iIn( p ) ) return 0.0;
  ivec2 s = iSlot( p );
  vec4 f = texelFetch( iField, s, 0 );
  if ( f.b <= 0.0 ) return 0.0;
  float sh[ I_G ];
  iShares( s, sh );
  float w = 0.0, r = 0.0;
  for ( int k = 0; k < I_G; k++ ) { w += sh[ k ]; r += sh[ k ] * iRecover[ k ]; }
  r = w > 1e-6 ? r / w : 1.0;
  return f.b * exp( -max( iTime - f.g, 0.0 ) / r );
}
// How far the surface is moved at lattice point p: down by what is pressed out of the ground there, never more
// than the ground is thick, thinned to nothing over the last \`fade\` metres of the reach. Unpressed, nothing.
float iLiftAt( ivec2 p ) {
  if ( !iIn( p ) ) return 0.0;
  ivec2 s = iSlot( p );
  if ( texelFetch( iField, s, 0 ).r <= -1e8 ) return 0.0;
  float sh[ I_G ];
  iShares( s, sh );
  float thick = 0.0, w = 0.0, soft = 0.0;
  for ( int k = 0; k < I_G; k++ ) { thick += sh[ k ] * iDepth[ k ]; w += sh[ k ]; soft += sh[ k ] * iSoft[ k ]; }
  if ( thick <= 0.0 ) return 0.0;
  soft = w > 1e-6 ? soft / w : 0.0;
  float sum = 0.0, weight = 0.0;
  for ( int dz = -I_SOFT; dz <= I_SOFT; dz++ ) {
    for ( int dx = -I_SOFT; dx <= I_SOFT; dx++ ) {
      float t = 1.0 - length( vec2( dx, dz ) ) / ( soft + 1.0 );
      if ( t <= 0.0 ) continue;
      sum += t * iDentAt( p + ivec2( dx, dz ) );
      weight += t;
    }
  }
  return -min( thick, sum / weight ) * iFadeAt( p );
}
`
  // The lift pass: every texel of the window, a lattice point, written with its lift once a frame.
  const bake = /* glsl */ `
${glsl}
out vec4 iOut;
void main() {
  ivec2 s = ivec2( gl_FragCoord.xy );
  ivec2 p = iO + ( ( s - iO ) % iN + iN ) % iN;
  iOut = vec4( iLiftAt( p ), 0.0, 0.0, 1.0 );
}
`
  // The bend: the lift kept by the lift pass, filtered between the four lattice points round xz by the GPU.
  const bend = /* glsl */ `
uniform highp sampler2D iLift;
uniform ivec2 iO;
uniform int iN;
uniform float iCell;
float iBend( vec2 xz ) {
  vec2 q = xz / iCell;
  ivec2 r = ivec2( floor( q ) ) - iO;
  if ( r.x < 0 || r.y < 0 || r.x >= iN - 1 || r.y >= iN - 1 ) return 0.0;
  return texture( iLift, ( q + 0.5 ) / float( iN ) ).r;
}
`
  return { glsl: bend, at: 'iBend', bake }
}
