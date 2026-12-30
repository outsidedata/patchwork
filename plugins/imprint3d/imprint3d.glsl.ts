// imprint3d's shaders (`imprint3d.plugin.ts`): the one that draws prints into a map, and the bend terrain3d draws its
// ground with (`terrain3d.plugin.ts`, Bends).
//
// A map's texel holds the ground at one point: r, the metres pressed out of it as of the map's last fill; g, how fast it
// fills in there, 1 / recover; b, what r lost to being kept in half precision, so a slow ground fills in at its own
// pace however often it is filled. A print is drawn in with the GPU's MAX blend, so the deeper of two shows. Only r is
// read by the bend, so a texel between four others is their plain blend.
import type { Map3 } from './imprint3d.sim.ts'

const n = (v: number) => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.0` }

// A print's rectangle, grown by its edge all round. pA: its corner on the ground x, z, metres along it from its start
// and across it from its middle; pB: its length, width, and the metres pressed at each end; pC: how far along its
// shape it starts and ends, the shape's own length (below 0 for one that rolls), and the shape's layer; pD: how much of
// it is left at the map's last fill, 1 / recover, and the metres its walls are spread over.
export const PRINT = {
  vertex: /* glsl */ `
precision highp float;
in vec4 pA, pB, pC, pD;
uniform vec4 mBase; // the metres x, z at the target's corner, and its metres across
out vec2 vAt;
flat out vec4 vB, vC, vD;
void main() {
  vAt = pA.zw; vB = pB; vC = pC; vD = pD;
  gl_Position = vec4( ( pA.xy - mBase.xy ) / mBase.z * 2.0 - 1.0, 0.0, 1.0 );
}`,
  fragment: /* glsl */ `
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray mShapes;
in vec2 vAt;
flat in vec4 vB, vC, vD;
out vec4 oOut;
float pressed( vec2 p ) {
  bool rolls = vC.z < 0.0;
  if ( abs( p.y ) > 0.5 * vB.y || ( !rolls && ( p.x < 0.0 || p.x > vB.x ) ) ) return 0.0;
  float t = p.x / vB.x, u = mix( vC.x, vC.y, t ) / abs( vC.z );
  float under = textureLod( mShapes, vec3( rolls ? fract( u ) : u, p.y / vB.y + 0.5, vC.w ), 0.0 ).r;
  return max( 0.0, mix( vB.z, vB.w, clamp( t, 0.0, 1.0 ) ) - under );
}
void main() {
  float sum = 0.0;
  for ( int j = -2; j <= 2; j++ ) for ( int i = -2; i <= 2; i++ ) sum += pressed( vAt + vec2( i, j ) * 0.25 * vD.z );
  sum /= 25.0;
  if ( sum <= 0.0 ) discard;
  float d = sum * vD.x, kept = unpackHalf2x16( packHalf2x16( vec2( d, 0.0 ) ) ).x;
  oOut = vec4( kept, vD.y, d - kept, 1.0 );
}`,
}

// A map filled in by `mFor` seconds, from its other texture.
export const FILL = {
  vertex: /* glsl */ `
precision highp float;
in vec3 position;
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`,
  fragment: /* glsl */ `
precision highp float;
uniform highp sampler2D mFrom;
uniform float mFor;
out vec4 oOut;
void main() {
  vec4 t = texelFetch( mFrom, ivec2( gl_FragCoord.xy ), 0 );
  float d = ( t.r + t.b ) * exp( -mFor * t.g ), kept = unpackHalf2x16( packHalf2x16( vec2( d, 0.0 ) ) ).x;
  oOut = d < 0.0005 ? vec4( 0.0 ) : vec4( kept, t.g, d - kept, 1.0 );
}`,
}

// The bend for these maps, `texels` each one's across, over a land whose drawn vertices stand `cell` metres apart out
// to `near` metres from the camera: a vertex is moved by what is pressed out round it, out to `near`, and every pixel's
// slope and shade are read as finely as the map holds them, each from the finest map there.
export function bendOf(maps: Map3[], texels: number[], cell: number, near: number) {
  const reads = maps.map((m, k) => /* glsl */ `
uniform highp sampler2D iMap${k};
float iPress${k}( vec2 xz ) { return textureLod( iMap${k}, xz / ${n(m.cell * texels[k])}, 0.0 ).r; }
float iRound${k}( vec2 xz ) { vec2 e = vec2( ${n(cell / 4)}, ${n(-cell / 4)} );
  return 0.25 * ( iPress${k}( xz + e.xx ) + iPress${k}( xz + e.xy ) + iPress${k}( xz + e.yx ) + iPress${k}( xz + e.yy ) ); }
float iIn${k}( float d ) { return 1.0 - smoothstep( ${n(m.reach - m.fade)}, ${n(m.reach)}, d ); }
vec2 iSlope${k}( vec2 xz ) { vec2 e = vec2( ${n(m.cell)}, 0.0 );
  return vec2( iPress${k}( xz - e.xy ) - iPress${k}( xz + e.xy ), iPress${k}( xz - e.yx ) - iPress${k}( xz + e.yx ) ) / ${n(2 * m.cell)}; }
// how much of the sky a point down in a print sees over its walls, looked for ${n(6 * m.cell)} and ${n(14 * m.cell)} m away
float iSky${k}( vec2 xz ) {
  float p = iPress${k}( xz ), hid = 0.0;
  if ( p < 0.002 ) return 1.0;
  for ( int i = 0; i < 6; i++ ) {
    float a = 1.0471976 * float( i );
    vec2 w = vec2( cos( a ), sin( a ) );
    float n = ( p - iPress${k}( xz + w * ${n(6 * m.cell)} ) ) / ${n(6 * m.cell)}, f = ( p - iPress${k}( xz + w * ${n(14 * m.cell)} ) ) / ${n(14 * m.cell)};
    float h = max( 0.0, max( n, f ) );
    hid += h / sqrt( 1.0 + h * h );
  }
  return 1.0 - hid / 6.0;
}`).join('\n')
  const over = (what: string, type: string, start: string) => `
${type} i${what}( vec2 xz ) {
  float d = distance( xz, iCam.xz ), rest = 1.0;
  ${type} sum = ${start};
${maps.map((_, k) => `  { float w = rest * iIn${k}( d ); if ( w > 0.0 ) { sum += w * i${what}${k}( xz ); rest -= w; } }`).join('\n')}
  return ${what === 'Sky' ? 'sum + rest' : 'sum'};
}`
  return {
    at: 'iBend', slope: 'iSlope', shade: 'iSky',
    glsl: /* glsl */ `
uniform vec3 iCam;
${reads}
${over('Round', 'float', '0.0')}
float iBend( vec2 xz ) {
  float w = 1.0 - smoothstep( ${n(near * 0.75)}, ${n(near)}, distance( xz, iCam.xz ) );
  return w > 0.0 ? -w * iRound( xz ) : 0.0;
}
${over('Slope', 'vec2', 'vec2( 0.0 )')}
${over('Sky', 'float', '0.0')}
`,
  }
}
