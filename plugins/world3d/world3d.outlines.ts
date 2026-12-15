// world3d's outline of every shapes3d shape, for world3d's panel (`world3d.panel.ts`, its `shapes3d outlines`
// checkbox): the shapes the game's things walk on and walk round, which are drawn nowhere else. Taken from homerobot's
// outlines plugin.
//
// The shapes are shapes3d's `shapes` over the rows the page was sent, read as a rule reads a truth: the place's files
// of shapes (world3d's `shapes` mod) with ids counting down from -1, and every row of a shapes3d kind with its row's
// id. While `tick` is handed `shown` true each shape is a set of lines in render3d's scene, in three's own line
// material:
//   box        its twelve edges.
//   cylinder   its top and bottom rings, each of SIDES straight pieces, and SIDES uprights joining them.
//   plane      its four edges, risen by its `slope` along its length.
//   hyperplane its four edges, turned by its `rot`.
//   triangles  each triangle's three edges.
// A word none of these is throws, naming it. A shape has its lines made again on the frame its numbers change: a row's
// looked at every frame, a file's only when shapes3d hands a new one (a door or a boom a bone carries has moved). Handed `shown` false, the lines are taken off the scene.
// `close` lets every line go.
import { warn } from '#addons/warnings/warnings.addon.ts'
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row, W } from '#engine/engine.ts'
import { rotate, shapes, type Box, type Cylinder, type Hyperplane, type Placed, type Plane, type Triangles } from '#plugins/shapes3d/shapes3d.sim.ts'

// The straight pieces a cylinder's ring is drawn with.
const SIDES = 32

type V3 = number[]

// A footprint's corner on the ground, turned by `yaw` as shapes3d turns a box: its length along (sin yaw, cos yaw).
const turned = (pos: V3, yaw: number, lx: number, lz: number) => {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [pos[0] + lx * c + lz * s, pos[2] - lx * s + lz * c]
}

// A closed outline through `points`, as pairs of ends.
const loop = (points: V3[]): V3[] => points.flatMap((p, i) => [p, points[(i + 1) % points.length]])

// Each word's edges, as pairs of ends.
export const edges: Record<string, (shape: any) => V3[]> = {
  box(b: Box) {
    const hx = b.size[0] / 2, hz = b.size[2] / 2
    const ground = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([lx, lz]) => turned(b.pos, b.yaw, lx, lz))
    const low = ground.map(([x, z]) => [x, b.pos[1], z]), high = ground.map(([x, z]) => [x, b.pos[1] + b.size[1], z])
    return [...loop(low), ...loop(high), ...low.flatMap((p, i) => [p, high[i]])]
  },
  cylinder(c: Cylinder) {
    const ring = (y: number) => Array.from({ length: SIDES }, (_, i) => {
      const a = (i / SIDES) * Math.PI * 2
      return [c.pos[0] + Math.cos(a) * c.radius, y, c.pos[2] + Math.sin(a) * c.radius]
    })
    const low = ring(c.pos[1]), high = ring(c.pos[1] + c.height)
    return [...loop(low), ...loop(high), ...low.flatMap((p, i) => [p, high[i]])]
  },
  plane(p: Plane) {
    const hx = p.size[0] / 2, hz = p.size[1] / 2
    return loop([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([lx, lz]) => {
      const [x, z] = turned(p.pos, p.yaw, lx, lz)
      return [x, p.pos[1] + lz * p.slope, z]
    }))
  },
  hyperplane(h: Hyperplane) {
    const u = rotate(h.rot, [1, 0, 0]), v = rotate(h.rot, [0, 0, 1]), hx = h.size[0] / 2, hz = h.size[1] / 2
    return loop([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => [0, 1, 2].map(i => h.pos[i] + u[i] * a + v[i] * b)))
  },
  triangles: (t: Triangles) => t.triangles.flatMap(tri => loop(tri)),
}

// A placed shape's edges; a word with none is a warning (`addons/warnings`), and the shape is not outlined.
export const edgesOf = (p: Placed): V3[] => {
  const of = edges[p.word]
  if (of) return of(p.shape[p.word])
  warn({ from: 'world3d', what: `world3d's outlines have no outline for a shapes3d ${p.word} (${p.kind}), so it is not outlined`, fix: `outline one of ${Object.keys(edges).join(', ')}, or give the outlines a ${p.word}` })
  return []
}

// The rows this page draws as a rule reads them, never written: the `w` shapes3d's `shapes` is asked with.
const reading = (plugins: Plugins): W => {
  const wire = plugins.wire
  const refuse = (what: string) => () => { throw new Error(`world3d's outlines reading the rows do not ${what}`) }
  return {
    world: wire.scene.world ?? {},
    all: (kind: string) => wire.rows.filter((r: Row) => r.kind === kind),
    get: refuse('get a row'),
    find: refuse('find a row'),
    spawn: refuse('spawn'),
    end: refuse('end a row'),
    die: refuse('roll'),
    call: refuse('call an act'),
  } as unknown as W
}

export function outliner() {
  let group: THREE.Group | undefined
  // Each shape's lines by its id, and the numbers they were made from (a file's shape a bone carries moves too).
  const drawn = new Map<number, { shape: unknown; numbers: string; lines: THREE.LineSegments }>()

  const drop = (lines: THREE.LineSegments) => {
    group!.remove(lines)
    lines.geometry.dispose()
    ;(lines.material as THREE.Material).dispose()
  }

  return {
    tick(plugins: Plugins, shown: boolean) {
      if (!shown) {
        if (group) plugins.render3d.scene.remove(group)
        return
      }
      const T = plugins.render3d.THREE as typeof THREE
      if (!group) group = new T.Group()
      if (!group.parent) plugins.render3d.scene.add(group)
      const seen = new Set<number>()
      for (const p of shapes(reading(plugins))) {
        seen.add(p.id)
        const was = drawn.get(p.id)
        // a file's shape no bone carries is the same one shapes3d handed last frame, so only a row's shape or a carried
        // one (a few) has its numbers compared
        if (was && was.shape === p.shape) continue
        const numbers = JSON.stringify(p.shape)
        if (was && was.numbers === numbers) { was.shape = p.shape; continue }
        if (was) drop(was.lines)
        const geometry = new T.BufferGeometry()
        geometry.setAttribute('position', new T.Float32BufferAttribute(edgesOf(p).flat(), 3))
        const lines = new T.LineSegments(geometry, new T.LineBasicMaterial())
        group.add(lines)
        drawn.set(p.id, { shape: p.shape, numbers, lines })
      }
      for (const [id, d] of drawn) if (!seen.has(id)) { drop(d.lines); drawn.delete(id) }
    },
    close(plugins: Plugins) {
      if (!group) return
      for (const d of drawn.values()) drop(d.lines)
      drawn.clear()
      plugins.render3d.scene?.remove(group)
    },
  }
}
