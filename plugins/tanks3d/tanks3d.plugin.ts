// The browser half of tanks3d: every row of `world.tanks3d.kinds` drawn as its vehicle's kit, piece by named piece.
// It has no row of its own. For a row it reads the vehicle's facts (`world.tanks3d.vehicles.<v>.facts`, the kit's
// `tracked` block) and the catalogue names of each piece kind's glb and looks (`world.tanks3d.vehicles.<v>.pieces`,
// `{ <kind>: { asset, looks } }`, which the game's bake writes), and builds each piece through the `models` mod
// (`world.tanks3d.mods.models`, supershader3d's, listed before this plugin), every piece placed where the facts say
// in the kit's frame:
//   the hull       the body, at the kit's zero
//   the turret     turned `turret` degrees (+ left) about the ring's upright line
//   the gun        on the turret, raised `gun` degrees (+ up) about its trunnion's line across
//   each wheel     at the end of its arm, the arm at the row's `arms[side][k]` degrees, spun by its track's
//                  `travel` over its radius; a left side's wheels turned half round to face out
//   sprocket, idler, each return roller  at their axles, spun by the track's travel
//   the shoes      one every `shoe.pitch` along the track's path as the arms stand (`tanks3d.track.ts`), run along it
//                  by the track's travel, each lying along the band with its pad out
// The kit's frame (x right, y forward, z up) is the glb's turned back (glTF's y up), then laid onto the row's own:
// hull x forward, y up, z right (`hullOf`), at the row's `pos`, turned by its `rot`.
//   the muzzle     for a vehicle with a `gun` (`world.tanks3d.vehicles.<v>.gun`), an empty named `muzzle` on the gun at
//                  its `muzzle`, its −z along the bore, which `muzzle(id)` hands out (the mount guns3d draws its look on,
//                  `tanks3d.guns3d.ts`)
// A piece kind a row's facts name that `pieces` does not give throws, naming the vehicle and the kind.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { ahead, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { centreAt, type Facts } from './tanks3d.facts.ts'
import { along, pathOf } from './tanks3d.track.ts'

type Models = { unpack(bytes: Uint8Array): Promise<any>; build(unpacked: any, own: any): any }
type Drawn = { root: any; turret?: any; gun?: any; muzzle?: any; wheels: any[][]; spots: { g: any; r: number; side: number }[]; shoes: any[]; f: Facts }

export function tanks3d() {
  const drawn = new Map<number, Drawn>()
  const unpacked = new Map<string, any>()
  let coming = 0 // the pieces on their way or being unpacked

  // the piece kind's object, built from its glb, or undefined until the glb has come
  function piece(plugins: Plugins, maker: Models, vehicle: string, kind: string): any {
    const pieces = plugins.wire.scene.world!.tanks3d.vehicles[vehicle].pieces ?? {}
    const p = pieces[kind]
    if (!p) throw new Error(`world.tanks3d.vehicles.${vehicle}.pieces gives no glb for the piece ${kind}`)
    if (!unpacked.has(p.asset)) {
      unpacked.set(p.asset, undefined)
      coming++
      plugins.loader.load(p.asset).then(async (glb: { bytes: Uint8Array }) => { unpacked.set(p.asset, await maker.unpack(glb.bytes)) }).catch(() => {}).finally(() => { coming-- })
    }
    const u = unpacked.get(p.asset)
    return u === undefined ? undefined : maker.build(u, json(plugins.wire, p.looks))
  }

  function make(plugins: Plugins, row: Row): Drawn | undefined {
    const THREE = plugins.render3d.THREE
    const world = plugins.wire.scene.world!
    const vehicle: string = row.data.vehicle
    const f = json(plugins.wire, world.tanks3d.vehicles[vehicle].facts) as Facts
    const makes = mod<(p: Plugins) => Models>(world, 'tanks3d', 'models')
    if (!makes) throw new Error('tanks3d draws its vehicles through world.tanks3d.mods.models, and the scene names none')
    ahead(plugins.wire.scene, 'tanks3d', 'models')
    const maker = makes(plugins)
    const kinds = [f.hull.kind, f.turret?.kind, f.gun?.kind, ...f.tracks.flatMap(t => [t.shoe.kind, t.sprocket.kind, t.idler.kind, ...t.wheels.map(w => w.kind), ...t.rollers.map(r => r.kind)])].filter(Boolean) as string[]
    const built = new Map<string, any>()
    for (const k of new Set(kinds)) {
      const o = piece(plugins, maker, vehicle, k)
      if (!o) return undefined
      built.set(k, o)
    }
    // each copy built of its glb anew, so a piece with bones keeps its own
    const fresh = (kind: string) => { const o = built.get(kind); built.delete(kind); return o ?? piece(plugins, maker, vehicle, kind) }
    // a copy of a piece, turned from the glb's frame into the kit's, at `at` (kit) less `zero`
    const copy = (kind: string, zero: number[] = [0, 0, 0]) => {
      const o = fresh(kind)
      const g = new THREE.Group()
      o.rotation.x = Math.PI / 2
      o.position.set(-zero[0], -zero[1], -zero[2])
      g.add(o)
      return g
    }
    const kit = new THREE.Group()
    kit.add(copy(f.hull.kind))
    let turret: any, gun: any, muzzle: any
    if (f.turret) {
      turret = new THREE.Group()
      turret.position.set(...f.turret.ring)
      turret.add(copy(f.turret.kind, f.turret.ring))
      kit.add(turret)
      if (f.gun) {
        gun = new THREE.Group()
        gun.position.set(f.gun.trunnion[0] - f.turret.ring[0], f.gun.trunnion[1] - f.turret.ring[1], f.gun.trunnion[2] - f.turret.ring[2])
        gun.add(copy(f.gun.kind, f.gun.trunnion))
        turret.add(gun)
        const m = world.tanks3d.vehicles[vehicle].gun?.muzzle as number[] | undefined
        if (m) {
          muzzle = new THREE.Group()
          muzzle.name = 'muzzle'
          muzzle.position.set(m[0] - f.gun.trunnion[0], m[1] - f.gun.trunnion[1], m[2] - f.gun.trunnion[2])
          muzzle.rotation.x = Math.PI / 2
          gun.add(muzzle)
        }
      }
    }
    // a wheel-like piece with its axle at its own (0, 0, r), its group at the axle, turned to face out on the left
    const rolling = (kind: string, r: number, left: boolean) => {
      const g = new THREE.Group(), spin = new THREE.Group()
      const p = copy(kind, [0, 0, r])
      if (left) p.rotation.z = Math.PI
      spin.add(p)
      g.add(spin)
      kit.add(g)
      return { g, spin }
    }
    const spots: Drawn['spots'] = []
    const shoes: any[] = []
    const wheels = f.tracks.map((tr, si) => {
      const left = tr.x < 0
      for (const s of [tr.sprocket, tr.idler, ...tr.rollers]) {
        const { g, spin } = rolling(s.kind, s.radius, left)
        g.position.set(tr.x, s.at[0], s.at[1])
        spots.push({ g: spin, r: s.radius, side: si })
      }
      const shoe = fresh(tr.shoe.kind)
      const mesh = shoe.isMesh ? shoe : shoe.getObjectByProperty('isMesh', true)
      const count = Math.floor(pathOf(tr, tr.wheels.map(w => w.arm.rest)).total / tr.shoe.pitch)
      // the glb's frame turned into the kit's once, in the shoe's own geometry
      const geometry = mesh.geometry.clone()
      geometry.rotateX(Math.PI / 2)
      const many = new THREE.InstancedMesh(geometry, mesh.material, count)
      many.frustumCulled = false
      kit.add(many)
      shoes.push(many)
      return tr.wheels.map(w => rolling(w.kind, w.radius, left))
    })
    // the kit's frame onto the hull's: x forward, y up, z right
    const hull = new THREE.Group()
    hull.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1))
    hull.add(kit)
    const root = new THREE.Group()
    root.add(hull)
    plugins.render3d.scene.add(root)
    return { root, turret, gun, muzzle, wheels, spots, shoes, f }
  }

  const m = { matrix: null as any, basis: null as any }
  function pose(THREE: any, d: Drawn, row: Row) {
    const r = row.data, f = d.f
    d.root.position.set(r.pos[0], r.pos[1], r.pos[2])
    d.root.quaternion.set(r.rot[0], r.rot[1], r.rot[2], r.rot[3])
    if (d.turret) d.turret.rotation.z = (r.turret * Math.PI) / 180
    if (d.gun) d.gun.rotation.x = (r.gun * Math.PI) / 180
    f.tracks.forEach((tr, si) => {
      const travel = r.travel?.[si] ?? 0
      tr.wheels.forEach((w, k) => {
        const [y, z] = centreAt(w.arm, r.arms?.[si]?.[k] ?? w.arm.rest)
        d.wheels[si][k].g.position.set(tr.x, y, z)
        d.wheels[si][k].spin.rotation.x = -travel / w.radius
      })
      // the shoes along the path as the arms stand, each at its pitch, run by the travel
      const path = pathOf(tr, tr.wheels.map((w, k) => r.arms?.[si]?.[k] ?? w.arm.rest))
      const many = d.shoes[si]
      m.matrix ??= new THREE.Matrix4()
      for (let i = 0; i < many.count; i++) {
        const { at, way } = along(path, i * tr.shoe.pitch + travel)
        // the shoe's band along −way, its pad out: x right, y −way, z = x × y
        m.matrix.set(1, 0, 0, tr.x, 0, -way[0], way[1], at[0], 0, -way[1], -way[0], at[1], 0, 0, 0, 1)
        many.setMatrixAt(i, m.matrix)
      }
      many.instanceMatrix.needsUpdate = true
    })
    for (const s of d.spots) s.g.rotation.x = -(r.travel?.[s.side] ?? 0) / s.r
  }

  return {
    // the drawn muzzle of the row `id`'s gun, or undefined while it is not drawn or has none
    muzzle: (id: number) => drawn.get(id)?.muzzle,
    loading: (): string | undefined => (coming ? `${coming} pieces` : undefined),
    tick(plugins: Plugins) {
      const kinds: string[] = plugins.wire.scene.world!.tanks3d.kinds
      const seen = new Set<number>()
      for (const row of plugins.wire.rows) {
        if (!kinds.includes(row.kind)) continue
        seen.add(row.id)
        let d = drawn.get(row.id)
        if (!d) { const made = make(plugins, row); if (!made) continue; drawn.set(row.id, (d = made)) }
        pose(plugins.render3d.THREE, d, row)
      }
      for (const [id, d] of drawn) if (!seen.has(id)) { plugins.render3d.scene.remove(d.root); drawn.delete(id) }
    },
    close(plugins: Plugins) {
      for (const d of drawn.values()) plugins.render3d.scene.remove(d.root)
      drawn.clear()
    },
  }
}
