// guns3d's mod for chasecamera3d (`addons/scenemanager`'s mods), the page's. A scene with
// `world.chasecamera3d.mods: { eye: 'guns3d' }` looks down the sights of the gun the followed row holds, and through
// its scope while the scope is on.
//
// `eye(plugins, row)` is where the camera looks from: `{ pos, dir, fov, k }`.
//   down the sights  the holder's sight this frame (`guns3d.plugin.ts`'s `sight`), the way it aims, the sights word's
//                    field of view in degrees, and how far down the sights it is, the row's gun's `sighted`, 0 to 1.
//   the scope on     where the camera already stands and the way it looks (chasecamera3d's own place this frame, or
//                    the sight's as far as the holder is down the sights), the scope word's field of view, and how
//                    far the scope is on, the row's gun's `scoped`: the view narrows and nothing moves.
// It is undefined for a row that holds no gun guns3d draws, a gun with neither, and a holder that lies limp. guns3d
// is listed before chasecamera3d, so the sight is this frame's; chasecamera3d asks it once it has placed its camera.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'

export function eye(plugins: Plugins, row: Row): { pos: number[]; dir: number[]; fov: number; k: number } | undefined {
  const s = plugins.guns3d.sight(row.id, plugins) as { frame: THREE.Matrix4; sighted: number; fov: number } | undefined
  const scope = plugins.guns3d.scope(row.id, plugins) as { fov: number; k: number } | undefined
  const T = plugins.render3d.THREE as typeof THREE
  let down: { pos: number[]; dir: number[]; fov: number; k: number } | undefined
  if (s) {
    const pos = new T.Vector3(), q = new T.Quaternion()
    s.frame.decompose(pos, q, new T.Vector3())
    down = { pos: pos.toArray(), dir: new T.Vector3(0, 0, 1).applyQuaternion(q).toArray(), fov: s.fov, k: s.sighted }
  }
  if (!scope || !(scope.k > 0)) return down
  const camera = plugins.render3d.camera as THREE.PerspectiveCamera
  const at = camera.getWorldPosition(new T.Vector3())
  const way = camera.getWorldDirection(new T.Vector3())
  if (down && down.k > 0) {
    at.lerp(new T.Vector3().fromArray(down.pos), down.k)
    way.lerp(new T.Vector3().fromArray(down.dir), down.k).normalize()
  }
  return { pos: at.toArray(), dir: way.toArray(), fov: scope.fov, k: scope.k }
}
