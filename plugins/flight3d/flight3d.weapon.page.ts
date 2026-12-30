// flight3d's weapons on the page (`flight3d.weapon.ts`): every row of a kind `world.flight3d.weapons.kinds` lists, drawn
// while it flies as the item of item3d's its type names, one with no item not at all, and its burst, once, through particle3d: `flight3d/ground
// explosion` where it hit the ground, `flight3d/air burst` where its life ended in the air. A rocket's motor is
// `flight3d.particle3d.ts`'s. The scene lists item3d and particle3d. One of these per client, `flight3d.plugin.ts`'s.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import type { Flight } from './flight3d.sim.ts'
import { weaponOf, type Weapon } from './flight3d.weapon.ts'

export function weapons() {
  const drawn = new Map<number, THREE.Object3D>(), burst = new Set<number>()
  const drop = (id: number) => {
    drawn.get(id)?.removeFromParent()
    drawn.delete(id)
  }
  return {
    draw(plugins: Plugins, f: Flight) {
      if (!f.weapons) return
      const { render3d, item3d, particle3d, wire } = plugins, here = new Set<number>()
      for (const row of wire.rows as Row[]) {
        if (!f.weapons.kinds.includes(row.kind)) continue
        const p = row.data as Weapon, { item } = weaponOf(f, p.type)
        here.add(row.id)
        if (item === null) continue
        if (p.burst) {
          drop(row.id)
          if (burst.has(row.id)) continue
          burst.add(row.id)
          if (p.burst === 'ground') particle3d.emit('flight3d/ground explosion', p.pos, { floor: p.pos[1] })
          else particle3d.emit('flight3d/air burst', p.pos)
          continue
        }
        if (!drawn.has(row.id)) {
          if (!item3d.ready(item)) continue
          const o = item3d.mesh(item)
          render3d.scene.add(o)
          drawn.set(row.id, o)
        }
        const o = drawn.get(row.id)!
        o.position.fromArray(p.pos)
        o.quaternion.fromArray(p.rot)
      }
      for (const id of [...drawn.keys()]) if (!here.has(id)) drop(id)
      for (const id of [...burst]) if (!here.has(id)) burst.delete(id)
    },
    close() {
      for (const id of [...drawn.keys()]) drop(id)
      burst.clear()
    },
  }
}
