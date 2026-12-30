// chasecamera3d: render3d's camera held on one row, a rigid orbit about it. It has no row, no prefab
// and no server half.
//
// The game names the row with `follow(id)`, from the setup of the seat's own actor, which the client
// runs before the ticks of the frame the row first arrives in. The row carries `pos`, `lift` and
// `look { yaw, pitch, dist, side? }`, and the camera is placed from them as this frame's rows
// hold them: the pivot is `pos` raised by `lift`, and moved `side` metres to the right of the way
// `yaw` looks, (−cos yaw, 0, sin yaw), when the row gives a `side`, so the body stands off the middle
// of the view and a reticle there looks past its shoulder; the eye is the pivot plus `dist` times
// (−sin yaw·cos pitch, sin pitch, −cos yaw·cos pitch); the camera's up is world up, set again every
// frame because something else may have turned it, and it looks at the pivot. The camera moves exactly
// as the row does: it adds no speed of the body's, no easing from where it was, no jump past a
// distance, no chance and no count of frames or steps. Whatever has to turn or rise gradually, a
// lock-on's yaw or a crouch's pivot, is a field of the row that its rule moves at a rate, and the camera
// sits on that field. A camera that shakes on a body that shakes is fixed in the body.
//
// What stands in its way is the scene's `reach` mods, `world.chasecamera3d.mods.reach: ['shapes3d',
// 'terrain3d']`, a list, and with none named nothing does: the camera goes through whatever is there.
// The eye is a ball of `world.chasecamera3d.radius` metres, and it travels two segments, each of which a
// `reach` mod may shorten:
//   the shoulder  from the body's own pivot (`pos` raised by `lift`) the `side` metres to the right,
//                 so a body against a wall does not put the shoulder's pivot in it;
//   the arm       from that pivot, shoulder or none, out along the eye's direction for `dist`.
// A mod is `reach(plugins, from, dir, far, k)`: how far along the unit `dir` from `from`, within `far`,
// a ball of `k.radius` metres goes before it touches what the mod knows of, `far` when nothing is in its
// way, 0 when it starts touching. `k` is `{ radius, step }`, the shoulder's with a micrometre more
// radius (`FLUSH`), so an arm may run along the wall that stopped it. The camera takes the least of every
// mod's answer, each mod asked within what the one before it left, so the pivot moved to the end of the
// shoulder is where the camera looks and where its arm starts, and the eye stands at the end of the arm.
// The camera's whole path is the row's fields and the world's, so every seat of one world and one place
// draws the same eye, and a body that stops moving leaves a camera that stops. It is not eased: where the
// row's eye would be inside a wall, the camera is at the wall that frame, and gone back to the row's eye
// the frame it is clear. Keep `radius` under the body's own, so the pivot is not in what the body stands
// against. With mods named, `radius` and `step` (the metres a line over the ground is walked at,
// for a mod that has no closed form for the ground) are above 0, or its tick throws naming the key.
//
// It places the camera in its `tick`. Every plugin's tick runs before any actor's tick and any
// `afterTick`, and render3d draws, and every plugin that builds round the camera reads it, in
// `afterTick`, so each of them sees this frame's camera, the first frame's too. It is listed after
// render3d, whose first tick makes the camera from its own prefab (`at`, `look`) and would put that
// over a camera placed before it. Listed otherwise, or in a scene with no render3d camera, its tick
// throws. A scene that names terrain3d lists it, since its mod reads the ground off `plugins.terrain3d`
// as it stands when asked, and nothing is in the way until its field has loaded; shapes3d has no browser
// half and is never listed.
//
// Where else it looks from is the scene's `eye` mod, `world.chasecamera3d.mods.eye: 'guns3d'`, one plugin, and with
// none named the camera is only ever the orbit. A mod is `eye(plugins, row)`, `{ pos, dir, fov, k }` or undefined:
// a place, a unit way, a field of view in degrees and how far, 0 to 1, the camera goes from the orbit to it (a gun's
// sights, `guns3d.chasecamera3d.ts`). The camera stands `k` of the way from the orbit's eye to `pos`, looks `k` of the
// way along the arc from the orbit's way to `dir`, and its field of view is `k` of the way from render3d's prefab's
// to `fov`; with `k` 0, or nothing handed, it is the orbit and the prefab's field of view. The mod's plugin is listed
// before this one, so what it hands is this frame's.
//
// The camera has one driver at a time: this places it only while `render3d.claimed()` is empty, and
// never claims it, so a cutscene keeps it while it holds it, and the frame it lets go it is back on
// the row. It places nothing before `follow`, or on a frame whose rows
// lack the followed row: the camera stays where it was.
//
// The row's `look` may also give `fov`, the field of view in degrees in place of render3d's prefab's, and `roll`,
// radians the camera turns about the way it looks.
//
// `eye()` is `{ pos, dir }`: where render3d's camera stands and the way it looks, its world −z,
// whoever placed it. It throws before the first tick.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { ahead, mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'

type V3 = [number, number, number]
// What the followed row carries that this reads.
export type Followed = { pos: V3; lift: number; look: { yaw: number; pitch: number; dist: number; side?: number; fov?: number; roll?: number } }
// The ball the eye is, and the metres a mod that walks a line over the ground takes at a time.
export type Ball = { radius: number; step: number }
// What a `reach` mod is: how far along the unit `dir` from `from`, within `far`, a ball goes before it touches what the mod knows of.
export type Reach = (plugins: Plugins, from: number[], dir: number[], far: number, k: Ball) => number
// What an `eye` mod is: where else the camera looks from for the followed row, and how far it goes there.
export type Eye = (plugins: Plugins, row: { id: number; kind: string; data: Record<string, any> }) => { pos: number[]; dir: number[]; fov: number; k: number } | undefined

// The shoulder stops this many metres farther from what stops it than the eye's `radius`, so the arm that starts
// there may run along that wall: a line that starts exactly on a grown shape's surface is inside it.
const FLUSH = 1e-6

export function chasecamera3d() {
  let id: number | undefined
  let render3d: Plugins['render3d'] | undefined
  let reaches: Reach[] | undefined
  let ball: Ball
  let shoulder: Ball
  let eyeOf: Eye | undefined
  // render3d's prefab's field of view, as its first tick made the camera
  let fov: number | undefined

  // Every `reach` mod, the least of their answers, each asked within what the last left.
  const slide = (plugins: Plugins, from: number[], dir: number[], far: number, k: Ball): number => {
    if (far <= 0) return far
    let best = far
    for (const reach of reaches!) best = Math.min(best, reach(plugins, from, dir, best, k))
    return best
  }

  return {
    follow(row: number) { id = row },
    tick(plugins: Plugins) {
      const order = plugins.wire.scene.plugins!
      const me = order.indexOf('chasecamera3d')
      if (!order.includes('render3d')) throw new Error('chasecamera3d places render3d\'s camera, and the scene does not list render3d')
      if (order.indexOf('render3d') > me) throw new Error('chasecamera3d is listed before render3d, whose first tick would put its prefab camera over the one placed')
      render3d = plugins.render3d
      const camera = render3d.camera as THREE.PerspectiveCamera | undefined
      if (!camera) throw new Error('chasecamera3d places render3d\'s camera, and the scene gives no render3d prefab to make one')
      if (!reaches) {
        const world = plugins.wire.scene.world ?? {}
        const found = modsOf<Reach>(world, 'chasecamera3d', 'reach')
        if (found.length) {
          const numbers = world.chasecamera3d as Ball
          for (const key of ['radius', 'step'] as const) {
            if (!(numbers[key] > 0)) throw new Error(`chasecamera3d has reach mods, and world.chasecamera3d.${key} is not above 0`)
          }
          ball = numbers
          shoulder = { ...numbers, radius: numbers.radius + FLUSH }
        }
        reaches = found
        ahead(plugins.wire.scene, 'chasecamera3d', 'eye')
        eyeOf = mod<Eye>(world, 'chasecamera3d', 'eye')
        fov = camera.fov
      }
      if (render3d.claimed() !== undefined) return
      const row = plugins.wire.rows.find(r => r.id === id)
      if (!row) return
      const { pos, lift, look: { yaw, pitch, dist, side = 0, fov: wide, roll = 0 } } = row.data as Followed
      const y0 = pos[1] + lift
      // The shoulder: the pivot moved `side` metres right, as far as nothing stops it.
      const reachSide = side ? slide(plugins, [pos[0], y0, pos[2]], [-Math.sign(side) * Math.cos(yaw), 0, Math.sign(side) * Math.sin(yaw)], Math.abs(side), shoulder) : 0
      const moved = Math.sign(side) * reachSide
      const x = pos[0] - moved * Math.cos(yaw), y = y0, z = pos[2] + moved * Math.sin(yaw)
      // The arm: out to the eye, as far as nothing stops it.
      const arm = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
      const out = slide(plugins, [x, y, z], arm, dist, ball)
      camera.position.set(x + out * arm[0], y + out * arm[1], z + out * arm[2])
      camera.up.set(0, 1, 0)
      camera.lookAt(x, y, z)
      if (roll) camera.rotateZ(roll)
      // the eye mod's place, way and field of view, `k` of the way from the orbit's
      const e = eyeOf?.(plugins, row)
      const k = e ? e.k : 0
      const base = wide ?? fov!
      const want = e ? base + (e.fov - base) * k : base
      if (k > 0) {
        const T = render3d.THREE as typeof THREE
        const from = camera.getWorldDirection(new T.Vector3())
        const to = new T.Vector3().fromArray(e!.dir).normalize()
        camera.position.lerp(new T.Vector3().fromArray(e!.pos), k)
        const turn = new T.Quaternion().setFromUnitVectors(from, to)
        const way = from.clone().applyQuaternion(new T.Quaternion().slerp(turn, k))
        camera.lookAt(camera.position.clone().add(way))
      }
      if (camera.fov !== want) {
        camera.fov = want
        camera.updateProjectionMatrix()
      }
    },
    eye(): { pos: number[]; dir: number[] } {
      const camera = render3d?.camera as THREE.PerspectiveCamera | undefined
      if (!camera) throw new Error('chasecamera3d has no camera to read: it has not ticked, or render3d made none')
      const { Vector3 } = render3d.THREE as typeof THREE
      return { pos: camera.getWorldPosition(new Vector3()).toArray(), dir: camera.getWorldDirection(new Vector3()).toArray() }
    },
  }
}
