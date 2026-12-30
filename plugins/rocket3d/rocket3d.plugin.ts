// The browser half of rocket3d: every rocket of the scene, every row of a kind `world.rocket3d.kinds` lists, drawn from its
// list of parts: each part's item of item3d's (the item named as the part) where the list has it, all of it placed by the row.
// A rocket is drawn from the first frame every item in its list is made, and goes with its row. It draws through item3d and
// render3d, and is listed after the loader and before both, so a frame draws the rows it was handed.
//
// WHAT MOVES, by the row's `steer`, on the bones the items' kit gives (their sidecar's `joints`): an engine's `ring` and
// `nozzle` tilt it the way its exhaust pushes the tail round (`nozzleOf`); a fin's `flap` turns with the stick, only to look at. They are posed on a frame that took a step, so render3d draws them between the steps
// with the rocket.
//
// `world.rocket3d.navball: true` puts the nav ball on the screen (`rocket3d.navball.ts`), and `fuel: true` the fuel panel
// (`rocket3d.fuel.ts`).
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { fuelPanel } from './rocket3d.fuel.ts'
import { navball } from './rocket3d.navball.ts'
import { derivedOf, nozzleOf, partOf, type Derived, type Flying, type Placed, type Rockets, type Vec3 } from './rocket3d.sim.ts'

type Joint = { bone: string; joint: number; axis: number[] }
type Bone = { node: THREE.Object3D; rest: THREE.Quaternion; axis: THREE.Vector3; angle: (steer: Vec3) => number }
type Drawn = { type: string; root: THREE.Group; bones: Bone[]; last: number }

const RAD = Math.PI / 180

/** How far each of a part's joints is turned, radians about its own axis, by the rocket's `steer`. */
export function joints(d: Derived, p: Placed, index: number): Record<string, (steer: Vec3) => number> {
  const part = partOf(p.part), c = Math.cos((p.turn ?? 0) * RAD), s = Math.sin((p.turn ?? 0) * RAD)
  const e = d.engines.find(e => e.index === index)
  if (e) {
    return {
      ring: steer => { const n = nozzleOf(e, steer); return -(n.right * s + n.roof * c) * e.tilt * RAD },
      nozzle: steer => { const n = nozzleOf(e, steer); return -(n.right * c - n.roof * s) * e.tilt * RAD },
    }
  }
  if (part.flap === undefined) return {}
  return { flap: ([pitch, yaw, roll]) => Math.max(-1, Math.min(1, pitch * s - yaw * c - roll)) * part.flap! * RAD }
}

export function rocket3d() {
  const rockets = new Map<number, Drawn>(), ball = navball(), fuel = fuelPanel()

  function make(plugins: Plugins, R: Rockets, type: string): Drawn {
    const { render3d, item3d } = plugins, T = render3d.THREE as typeof THREE
    const d = derivedOf(R, type), root = new T.Group(), built = new T.Group(), bones: Bone[] = []
    // as built, +y the nose, laid along the body's −Z with the middle of weight at its zero
    built.quaternion.setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2)
    built.position.set(-d.middle[0], -d.middle[2], d.middle[1])
    root.add(built)
    R.rockets[type].parts.forEach((p, i) => {
      const o = item3d.mesh(p.part) as THREE.SkinnedMesh
      o.position.fromArray(p.at)
      o.rotation.y = (p.turn ?? 0) * RAD
      built.add(o)
      const turned = joints(d, p, i)
      for (const j of (item3d.sidecar(p.part).clips.joints ?? []) as Joint[]) {
        const node = o.skeleton.bones[j.joint]
        bones.push({ node, rest: node.quaternion.clone(), axis: new T.Vector3().fromArray(j.axis), angle: turned[j.bone] })
      }
    })
    render3d.scene.add(root)
    return { type, root, bones, last: -1 }
  }

  function drop(id: number) {
    rockets.get(id)?.root.removeFromParent()
    rockets.delete(id)
  }

  return {
    afterTick(plugins: Plugins) {
      const { render3d, item3d, wire } = plugins, T = render3d.THREE as typeof THREE
      const R = wire.scene.world!.rocket3d as Rockets
      ball.draw(plugins)
      fuel.draw(plugins)
      const seen = new Set<number>(), q = new T.Quaternion()
      for (const row of wire.rows as Row[]) {
        const p = row.data as Flying
        if (!R.kinds.includes(row.kind) || !R.rockets[p.type]?.parts.every(it => item3d.ready(it.part))) continue
        seen.add(row.id)
        if (rockets.get(row.id)?.type !== p.type) {
          drop(row.id)
          rockets.set(row.id, make(plugins, R, p.type))
        }
        const d = rockets.get(row.id)!
        if (d.last === wire.n) continue
        d.last = wire.n
        d.root.position.fromArray(p.pos)
        d.root.quaternion.fromArray(p.rot)
        for (const b of d.bones) b.node.quaternion.copy(b.rest).multiply(q.setFromAxisAngle(b.axis, b.angle(p.steer)))
      }
      for (const id of [...rockets.keys()]) if (!seen.has(id)) drop(id)
    },
    close() {
      ball.close()
      fuel.close()
      for (const id of [...rockets.keys()]) drop(id)
    },
  }
}
