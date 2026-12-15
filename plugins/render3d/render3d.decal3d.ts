// render3d's mod for decal3d (`addons/scenemanager`'s mods), the page's. Named in
// `world.decal3d.mods.words`, `words(object)` names a thing three draws by three's own flags, the most
// particular first: `InstancedMesh`, `SkinnedMesh`, `Mesh`, and none for anything else (a line, points,
// a sprite). Named in
// `world.decal3d.mods.behaviors`, `behaviors()` delivers decal3d those words,
// each cutting a mark out of the thing's triangles as they stand this frame (`cut` of
// `plugins/decal3d/decal3d.cut.ts`):
//   Mesh           its triangles cut where they stand in the world, the mark's corners written in the
//                  mesh's own frame and the mark hung from the mesh, so it moves, turns and is drawn
//                  between the steps as the mesh is.
//   SkinnedMesh    its triangles cut where the skin puts them this frame, the mark's corners written in
//                  the bind pose with each corner's bones and weights, and the mark a SkinnedMesh hung
//                  from it, bound to its skeleton as it is: it bends as the body bends.
//   InstancedMesh  the one instance the ray met, its triangles cut where that instance stands, the
//                  mark's corners written in the instance's frame and hung from the mesh, set each frame
//                  where that instance is set (`follow`): it follows the instance by its number, and is
//                  taken away once the mesh draws fewer instances than that.
// A geometry with no normals has them worked out on a copy for the cut, the thing's own left as it is.
// `lift` is metres in the world, made the thing's own units by its frame's largest scale.
import type * as THREE from 'three'
import type { Behavior, Behaviors, Words } from '#plugins/decal3d/decal3d.plugin.ts'
import { cut, type Box } from '#plugins/decal3d/decal3d.cut.ts'

const facingOf = (angle: number) => Math.cos((angle * Math.PI) / 180)

// The geometry's corners and normals, normals worked out on a copy where it has none.
function arrays(g: THREE.BufferGeometry) {
  let normal = g.getAttribute('normal') as THREE.BufferAttribute | undefined
  if (!normal) {
    const copy = g.clone()
    copy.computeVertexNormals()
    normal = copy.getAttribute('normal') as THREE.BufferAttribute
  }
  const position = g.getAttribute('position') as THREE.BufferAttribute
  const out = new Float32Array(position.count * 3)
  const nor = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    out[i * 3] = position.getX(i); out[i * 3 + 1] = position.getY(i); out[i * 3 + 2] = position.getZ(i)
    nor[i * 3] = normal.getX(i); nor[i * 3 + 1] = normal.getY(i); nor[i * 3 + 2] = normal.getZ(i)
  }
  const index = g.index ? (g.index.array as ArrayLike<number>) : null
  return { out, normal: nor, index, count: position.count }
}

// Each corner put through `m`, as flat [x, y, z, …].
function through(out: Float32Array, m: THREE.Matrix4): Float32Array {
  const e = m.elements
  const at = new Float32Array(out.length)
  for (let i = 0; i < out.length; i += 3) {
    const x = out[i], y = out[i + 1], z = out[i + 2]
    at[i] = e[0] * x + e[4] * y + e[8] * z + e[12]
    at[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
    at[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
  }
  return at
}

const mesh: Behavior = {
  cut(hit, box: Box, look) {
    const o = hit.object as THREE.Mesh
    const a = arrays(o.geometry)
    const at = through(a.out, o.matrixWorld)
    const c = cut({ at, out: a.out, normal: a.normal, index: a.index }, box, facingOf(look.angle), look.lift / o.matrixWorld.getMaxScaleOnAxis())
    return { cut: c, hang: o }
  },
}

const skinned: Behavior = {
  cut(hit, box: Box, look) {
    const o = hit.object as THREE.SkinnedMesh
    o.skeleton.update()
    const a = arrays(o.geometry)
    // where the skin puts each corner this frame, in the mesh's frame, then in the world
    const posed = new Float32Array(a.out.length)
    const v = new (o.position.constructor as typeof THREE.Vector3)()
    for (let i = 0; i < a.count; i++) {
      o.getVertexPosition(i, v)
      posed[i * 3] = v.x; posed[i * 3 + 1] = v.y; posed[i * 3 + 2] = v.z
    }
    const at = through(posed, o.matrixWorld)
    const si = o.geometry.getAttribute('skinIndex') as THREE.BufferAttribute
    const sw = o.geometry.getAttribute('skinWeight') as THREE.BufferAttribute
    const c = cut({ at, out: a.out, normal: a.normal, index: a.index, skin: { index: si.array, weight: sw.array } }, box, facingOf(look.angle), look.lift / o.matrixWorld.getMaxScaleOnAxis())
    return {
      cut: c, hang: o, skin: { skeleton: o.skeleton, bindMatrix: o.bindMatrix },
      follow(m) {
        const s = m as THREE.SkinnedMesh
        s.bindMode = o.bindMode
        s.frustumCulled = false
        return true
      },
    }
  },
}

const instanced: Behavior = {
  cut(hit, box: Box, look) {
    const o = hit.object as THREE.InstancedMesh
    const id = hit.instance!
    const own = new (o.matrix.constructor as typeof THREE.Matrix4)()
    o.getMatrixAt(id, own)
    const world = own.clone().premultiply(o.matrixWorld)
    const a = arrays(o.geometry)
    const at = through(a.out, world)
    const c = cut({ at, out: a.out, normal: a.normal, index: a.index }, box, facingOf(look.angle), look.lift / world.getMaxScaleOnAxis())
    return {
      cut: c, hang: o,
      follow(m) {
        if (id >= o.count) return false
        m.matrixAutoUpdate = false
        o.getMatrixAt(id, m.matrix)
        m.matrixWorldNeedsUpdate = true
        return true
      },
    }
  },
}

export const behaviors = (): Behaviors => ({ Mesh: mesh, SkinnedMesh: skinned, InstancedMesh: instanced })

// The word of a thing three draws, by three's own flags, the most particular first: three gives an
// instanced mesh no `type` of its own, so its `type` reads `Mesh`.
export const words: Words = o => {
  const t = o as Partial<THREE.InstancedMesh & THREE.SkinnedMesh>
  if (t.isInstancedMesh) return 'InstancedMesh'
  if (t.isSkinnedMesh) return 'SkinnedMesh'
  if (t.isMesh) return 'Mesh'
  return undefined
}
