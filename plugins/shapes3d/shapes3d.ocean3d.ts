// shapes3d's mod for ocean3d (`addons/scenemanager`'s mods), the page's: its shapes as things standing in the
// sea. A scene with `world.ocean3d.mods: { things: ['shapes3d'], behaviors: ['shapes3d'] }` has the sea draw
// its foam round every box, cylinder, plane and hyperplane of shapes3d's that stands at its surface
// (`plugins/ocean3d/ocean3d.plugin.ts`, Things in the water).
//
// `things(plugins)` hands back each box, plane, hyperplane and cylinder as the data it is, `{ <word>: shape }`,
// off the rows this page holds and the files `world.shapes3d.shapes` names, standing where its row has it.
// The sea asks once, so a shape a rule moves afterwards is not followed. `triangles` are handed to nothing,
// as in shapes3d's gpgpu3d mod.
//
// `behaviors()` delivers those four words. Each packs its shape's numbers as they stand; its `span` is the
// circle on the ground round its middle that holds all of it, and its lowest and highest y; and its `Gap` is
// the metres from a point to its surface:
//   box         the box, its foot's middle at `pos`, turned by `yaw`; below 0 inside it.
//   cylinder    upright, its foot's middle at `pos`, its side, its top and its foot; below 0 inside it.
//   plane       the rectangle of its surface, its middle at `pos`, risen along its length by its slope.
//   hyperplane  the rectangle of its face, its middle at `pos`, turned by `rot`.
import type { Row, W } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import type { Behavior, Thing } from '#plugins/ocean3d/ocean3d.plugin.ts'
import { rotate, shapes, type Box, type Cylinder, type Hyperplane, type Plane } from './shapes3d.sim.ts'

// A point in a shape's own frame, turned back by its yaw: across it in x, along its length in z.
const local = (yaw: string, r: string) => `vec3( ${r}.x * cos( ${yaw} ) - ${r}.z * sin( ${yaw} ), ${r}.y, ${r}.x * sin( ${yaw} ) + ${r}.z * cos( ${yaw} ) )`

const BOX = /* glsl */ `
float boxGap( int s, vec3 p ) {
  vec3 pos = vec3( oceanThing( s, 0 ), oceanThing( s, 1 ), oceanThing( s, 2 ) );
  vec3 size = vec3( oceanThing( s, 3 ), oceanThing( s, 4 ), oceanThing( s, 5 ) );
  float yaw = oceanThing( s, 6 );
  vec3 r = p - pos;
  vec3 lo = ${local('yaw', 'r')};
  vec3 q = abs( lo - vec3( 0.0, size.y / 2.0, 0.0 ) ) - size / 2.0;
  return length( max( q, 0.0 ) ) + min( max( q.x, max( q.y, q.z ) ), 0.0 );
}
`
const CYLINDER = /* glsl */ `
float cylinderGap( int s, vec3 p ) {
  vec3 pos = vec3( oceanThing( s, 0 ), oceanThing( s, 1 ), oceanThing( s, 2 ) );
  float radius = oceanThing( s, 3 ), height = oceanThing( s, 4 );
  vec2 q = vec2( length( p.xz - pos.xz ) - radius, abs( p.y - pos.y - height / 2.0 ) - height / 2.0 );
  return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 );
}
`
// The surface runs from the plane's middle along (0, slope, 1) / l, l = √(1 + slope²): a point is `along` it,
// `off` it, and `lo.x` across it; the surface is `size.y · l` long, its `size.y` being its length on the ground.
const PLANE = /* glsl */ `
float planeGap( int s, vec3 p ) {
  vec3 pos = vec3( oceanThing( s, 0 ), oceanThing( s, 1 ), oceanThing( s, 2 ) );
  vec2 size = vec2( oceanThing( s, 3 ), oceanThing( s, 4 ) );
  float yaw = oceanThing( s, 5 ), slope = oceanThing( s, 6 );
  vec3 r = p - pos;
  vec3 lo = ${local('yaw', 'r')};
  float l = sqrt( 1.0 + slope * slope );
  float along = ( lo.z + lo.y * slope ) / l, off = ( lo.y - lo.z * slope ) / l;
  return length( vec3( max( abs( lo.x ) - size.x / 2.0, 0.0 ), max( abs( along ) - size.y * l / 2.0, 0.0 ), off ) );
}
`
const HYPERPLANE = /* glsl */ `
vec3 hyperplaneTurn( vec4 r, vec3 v ) { vec3 t = 2.0 * cross( r.xyz, v ); return v + r.w * t + cross( r.xyz, t ); }
float hyperplaneGap( int s, vec3 p ) {
  vec3 pos = vec3( oceanThing( s, 0 ), oceanThing( s, 1 ), oceanThing( s, 2 ) );
  vec2 size = vec2( oceanThing( s, 3 ), oceanThing( s, 4 ) );
  vec4 back = vec4( -oceanThing( s, 5 ), -oceanThing( s, 6 ), -oceanThing( s, 7 ), oceanThing( s, 8 ) );
  vec3 lo = hyperplaneTurn( back, p - pos );
  return length( vec3( max( abs( lo.x ) - size.x / 2.0, 0.0 ), lo.y, max( abs( lo.z ) - size.y / 2.0, 0.0 ) ) );
}
`

const delivered: Record<string, Behavior> = {
  box: {
    size: 7,
    pack: (b: Box) => [...b.pos, ...b.size, b.yaw],
    span: (b: Box) => ({ at: [b.pos[0], b.pos[2]], radius: Math.hypot(b.size[0], b.size[2]) / 2, low: b.pos[1], high: b.pos[1] + b.size[1] }),
    glsl: BOX,
  },
  cylinder: {
    size: 5,
    pack: (c: Cylinder) => [...c.pos, c.radius, c.height],
    span: (c: Cylinder) => ({ at: [c.pos[0], c.pos[2]], radius: c.radius, low: c.pos[1], high: c.pos[1] + c.height }),
    glsl: CYLINDER,
  },
  plane: {
    size: 7,
    pack: (p: Plane) => [...p.pos, ...p.size, p.yaw, p.slope],
    span(p: Plane) {
      const rise = (Math.abs(p.slope) * p.size[1]) / 2
      return { at: [p.pos[0], p.pos[2]], radius: Math.hypot(p.size[0], p.size[1]) / 2, low: p.pos[1] - rise, high: p.pos[1] + rise }
    },
    glsl: PLANE,
  },
  hyperplane: {
    size: 9,
    pack: (h: Hyperplane) => [...h.pos, ...h.size, ...h.rot],
    // Its corners are ±size.x/2 along its turned x and ±size.y/2 along its turned z from its middle.
    span(h: Hyperplane) {
      const rise = (Math.abs(rotate(h.rot, [1, 0, 0])[1]) * h.size[0] + Math.abs(rotate(h.rot, [0, 0, 1])[1]) * h.size[1]) / 2
      return { at: [h.pos[0], h.pos[2]], radius: Math.hypot(h.size[0], h.size[1]) / 2, low: h.pos[1] - rise, high: h.pos[1] + rise }
    },
    glsl: HYPERPLANE,
  },
}

export const behaviors = () => delivered

export function things(plugins: Plugins): Thing[] {
  const wire = plugins.wire
  return shapes({
    world: wire.scene.world ?? {},
    all: (kind: string) => wire.rows.filter(r => r.kind === kind),
    get: (id: number) => wire.rows.find(r => r.id === id),
    find: (kind: string, pred: (r: Row) => boolean = () => true) => wire.rows.find(r => r.kind === kind && pred(r)),
  } as unknown as W)
    .filter(p => p.word in delivered)
    .map(p => p.shape)
}
