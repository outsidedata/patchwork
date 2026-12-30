// The browser half of drone3d: every drone drawn, and render3d's camera flown on one of them.
//
// Every row that names a `drone` is drawn as the item of that name, at its `pos` by the item's `cg` and turned with
// it, by the plugin `world.drone3d.mods.items` names (`Items`; item3d's is `item3d.drone3d.ts`). A row whose name
// changes is drawn as the new one from that frame. With no such mod none is drawn. A plane, a row whose `drone` is a name of
// `world.drone3d.planes`, is never drawn: it is seen from its own camera, which it does not reach into.
//
// `follow(id, pilot)` puts the camera on the drone row of that id, whose pilot stands at `pilot`, [x, y, z], at its lens (`eye`) and turned with it in every axis, tilted
// up from its nose by `camera` degrees (`world.drone3d.drones.<drone>`, or `planes`). Its view's width is the scene's own, render3d's
// prefab's `camera.fov`. A drone with a `gimbal` has it at the gimbal's lens instead, looking the way of the row's `aim` with the
// horizon level, and its drawn gimbal turned that way too. The frame a crashed drone is put back, it and the camera are put there and not drawn on their way
// (render3d's `userData.teleport`). `followed()` is that row's id.
//
// `world.drone3d.osd: true` puts the OSD on the screen, for the drone the camera is on (`drone3d.osd.ts`).
//
// `world.drone3d.signal` makes its picture worse the farther it is from its pilot (`drone3d.signal.ts`).
//
// `sticks` is a gamepad's two sticks as an FPV radio's, read by how far each is pushed, for the seat's look
// to hand the player plugin: `plugins.player.bind({ stick: plugins.drone3d.sticks })`. The left sends the
// act `left` and the right `right` (`sticks` of `drone3d.sim.ts`). The scene gives `world.player.deadzone`
// and `world.player.resolution`.
//
// `cinema` is a gamepad's table for the mode `cinema`: `plugins.player.bind(plugins.drone3d.cinema)`. The left stick flies it
// forward, back, left and right (the act `right`), the right trigger climbs and the left descends (`lift`), and the shoulder
// buttons turn its body (`turn`). The right stick aims its gimbal (`look`).
//
// It is listed after render3d, whose first tick makes the camera, and after postprocess3d where the scene gives a `signal`. While something else has claimed the
// camera (render3d's `claim`) it leaves it alone.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Binds } from '#plugins/player/player.plugin.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { osd } from './drone3d.osd.ts'
import { send } from './drone3d.signal.ts'
import type { Plane } from './drone3d.plane.ts'
import { turned, type Drone } from './drone3d.sim.ts'

/** What draws the drones: whether the item of a name is made, and a new object of it at its own zero, nose −Z. */
export type Items = (plugins: Plugins) => { ready: (item: string) => boolean; mesh: (item: string) => THREE.Object3D
  /** The gimbal of `mesh`'s object turned to `way`, in the drone's own axes. */
  aim: (object: THREE.Object3D, item: string, way: THREE.Quaternion) => void }

const side = (pad: string, act: string): NonNullable<Binds['stick']>[number] => ({
  keys: [`${pad}Left`, `${pad}Right`, `${pad}Up`, `${pad}Down`],
  analog: true,
  send: (x, y) => [act, x, y],
})

const cinema: Binds = {
  stick: [side('PadStick', 'right'), side('PadRightStick', 'look')],
  axis: [
    { keys: ['Pad6', 'Pad7'], analog: true, send: v => ['lift', v] },
    { keys: ['Pad4', 'Pad5'], send: v => ['turn', v] },
  ],
}

export function drone3d() {
  let id: number | undefined
  let pilot: number[] = []
  const drawn = new Map<number, { drone: string; object: THREE.Object3D }>()
  const down = new Set<number>()
  const over = osd()
  return {
    follow(row: number, at: number[]) { id = row; pilot = at },
    followed: () => id,
    sticks: [side('PadStick', 'left'), side('PadRightStick', 'right')],
    cinema,
    tick(plugins: Plugins) {
      const { render3d, wire } = plugins
      const world = wire.scene.world!
      const { drones, planes = {} } = world.drone3d as { drones: Record<string, Drone>; planes?: Record<string, Plane> }
      const items = mod<Items>(world, 'drone3d', 'items')?.(plugins)
      const flown = new Set<number>()
      let ridden: Record<string, any> | undefined // the drone the camera is on
      for (const row of wire.rows) {
        const { drone, pos, rot, crashed, aim } = row.data
        if (!drone) continue
        const plane = planes[drone], craft: Pick<Drone, 'cg' | 'eye' | 'camera' | 'gimbal'> = plane ?? drones[drone]
        if (!plane) flown.add(row.id) // what is drawn of a row that is not flown is let go, below
        const back = down.has(row.id) && !crashed
        if (crashed) down.add(row.id)
        else down.delete(row.id)
        const at = (point: number[]) => turned(rot, point.map((v, i) => v - craft.cg[i])).map((v, i) => v + pos[i])
        let it = drawn.get(row.id)
        if (!plane && items?.ready(drone) && it?.drone !== drone) {
          it?.object.removeFromParent()
          it = { drone, object: items.mesh(drone) }
          render3d.scene.add(it.object)
          drawn.set(row.id, it)
        }
        if (it) {
          it.object.userData.teleport = back
          it.object.position.fromArray(at([0, 0, 0]))
          it.object.quaternion.fromArray(rot)
        }
        const { gimbal } = craft, T = render3d.THREE as typeof THREE, RAD = Math.PI / 180
        const looks = gimbal && aim && new T.Quaternion().setFromEuler(new T.Euler(aim[1] * RAD, aim[0] * RAD, 0, 'YXZ'))
        if (looks && it) items!.aim(it.object, drone, it.object.quaternion.clone().invert().multiply(looks))
        if (row.id !== id || render3d.claimed() !== undefined) continue
        ridden = row.data
        const camera = render3d.camera as THREE.PerspectiveCamera
        camera.userData.teleport = back
        if (looks) {
          camera.position.fromArray(at(gimbal!.at))
          camera.quaternion.copy(looks)
          camera.translateZ(-gimbal!.lens)
          continue
        }
        camera.position.fromArray(at(craft.eye))
        camera.quaternion.fromArray(rot)
        camera.rotateX((craft.camera * Math.PI) / 180)
      }
      for (const [row, it] of drawn) if (!flown.has(row)) { it.object.removeFromParent(); drawn.delete(row) }
      over.draw(plugins, ridden)
      send(plugins, pilot, ridden?.pos)
    },
    close() { over.close() },
  }
}
