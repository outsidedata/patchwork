// terrain3d's mod for decal3d (`addons/scenemanager`'s mods), the page's. Named in
// `world.decal3d.mods.behaviors`, `behaviors()` delivers decal3d `land`, the word each of terrain3d's
// rings carries (`userData.decal`): a mark on the ground cut out of the triangles of the ring the ray
// met, as they stand in the world, and hung from render3d's scene, not the ring, since a ring keeps its
// mesh and swaps its geometry as the camera moves. Each frame (`follow`) the mark looks at that ring's
// geometry, and when the ring has been built again, finer or coarser, it is cut again from the new
// triangles with the same box, so it lies on the ground as the ground is now drawn, its fade kept.
// A ring taken off the scene leaves the mark as it was last cut.
import type * as THREE from 'three'
import type { Behavior, Behaviors, Look } from '#plugins/decal3d/decal3d.plugin.ts'
import { cut, type Box, type Cut } from '#plugins/decal3d/decal3d.cut.ts'

// A ring's triangles cut, its corners in the world.
function cutRing(ring: THREE.Mesh, box: Box, look: Look): Cut {
  const g = ring.geometry
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  const nor = g.getAttribute('normal') as THREE.BufferAttribute
  const e = ring.matrixWorld.elements
  const at = new Float32Array(pos.count * 3)
  const normal = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    at[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]
    at[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
    at[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i)
    normal[i * 3] = e[0] * nx + e[4] * ny + e[8] * nz
    normal[i * 3 + 1] = e[1] * nx + e[5] * ny + e[9] * nz
    normal[i * 3 + 2] = e[2] * nx + e[6] * ny + e[10] * nz
  }
  return cut({ at, out: at, normal, index: g.index ? (g.index.array as ArrayLike<number>) : null }, box, Math.cos((look.angle * Math.PI) / 180), look.lift)
}

const land: Behavior = {
  cut(hit, box, look, plugins) {
    const ring = hit.object as THREE.Mesh
    const T = plugins.render3d.THREE as typeof THREE
    let from = ring.geometry
    return {
      cut: cutRing(ring, box, look),
      hang: plugins.render3d.scene,
      follow(m) {
        if (ring.geometry === from || !ring.parent) return true
        from = ring.geometry
        ring.updateMatrixWorld()
        const c = cutRing(ring, box, look)
        const mesh = m as THREE.Mesh
        const was = mesh.geometry
        const alpha = (was.getAttribute('color') as THREE.BufferAttribute | undefined)?.getW(0) ?? 1
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(c.position, 3))
        g.setAttribute('normal', new T.Float32BufferAttribute(c.normal, 3))
        g.setAttribute('uv', new T.Float32BufferAttribute(c.uv, 2))
        g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: c.count * 4 }, (_, i) => (i % 4 === 3 ? alpha : 1)), 4))
        mesh.geometry = g
        was.dispose()
        return true
      },
    }
  },
}

export const behaviors = (): Behaviors => ({ land })
