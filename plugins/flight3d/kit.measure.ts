// What flight3d needs of a kit plane, measured off its packed pro-ng glb (`plugins/supershader3d/supershader3d.glb.ts`,
// `unpack`), for a game's bake, which writes it into the game's scene and its plane definitions (KIT-PLANES.md). Each
// point is in the kit's frame (three's axes: +x the right wing, +y up, −z the nose, its zero on the ground) as the glb
// holds it at rest, then taken into flight3d's body frame by `toBody`.
//   attitude   radians the model sits nose up: the angle off level of its propeller's axis (the axis its
//              `spinner` bone turns about in the glb's animation of it), 0 for a plane whose spec names no spinner.
//   rotor      a helicopter's main rotor, its `rotor` bone (the disc's, which the tilt clips turn): its `hub` (the
//              bone's rest place) and `radius` (its vertices' furthest from the hub across the mast).
//   tail       a helicopter's tail rotor, its `tail` bone: the middle of its vertices, the tail rotor's hub.
// `toBody(p, cg, attitude)` is a kit point in flight3d's body frame: from `cg`, turned nose down by the attitude.
import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { unpack } from '#plugins/supershader3d/supershader3d.glb.ts'

export type Spec = { spinner?: string; rotor?: string; tail?: string }
export type Measured = {
  attitude: number
  rotor?: { hub: number[]; radius: number }; tail?: number[]
}


export async function measure(bytes: Uint8Array, spec: Spec): Promise<Measured> {
  const u = await unpack(bytes)
  if (!u.skin) throw new Error('kit.measure: the glb has no skin, so no bones to measure')
  const bones = u.skin.bones
  const world: THREE.Matrix4[] = []
  bones.forEach((b, k) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...b.translation), new THREE.Quaternion(...b.rotation), new THREE.Vector3(...b.scale))
    world[k] = b.parent < 0 ? m : world[b.parent].clone().multiply(m)
  })
  const named = (name: string) => {
    const k = bones.findIndex(b => b.name === name)
    if (k < 0) throw new Error(`kit.measure: the glb has no bone ${name}`)
    return k
  }
  const place = (k: number) => new THREE.Vector3().setFromMatrixPosition(world[k])
  // every vertex, and the bone it is weighted to most
  const points: { p: THREE.Vector3; bone: number }[] = []
  for (const m of u.meshes) {
    const pos = m.inputs.position
    for (let v = 0; v < m.count; v++) {
      let bone = 0
      if (m.joints) {
        let w = -1
        for (let j = 0; j < 4; j++) if (m.weights![v * 4 + j] > w) { w = m.weights![v * 4 + j]; bone = m.joints[v * 4 + j] }
      }
      points.push({ p: new THREE.Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]), bone })
    }
  }

  let attitude = 0
  if (spec.spinner) {
    const k = named(spec.spinner)
    const track = u.animations.flatMap(a => a.tracks).find(t => t.joint === k && t.path === 'rotation')
    if (!track) throw new Error(`kit.measure: no animation turns the bone ${spec.spinner}`)
    // the turn between its first two keys, in the glb's frame: the bone's own axis taken through its rest
    const q0 = new THREE.Quaternion().fromArray(track.values, 0), q1 = new THREE.Quaternion().fromArray(track.values, 4)
    const turn = q0.clone().invert().multiply(q1)
    const local = new THREE.Vector3(turn.x, turn.y, turn.z).normalize()
    const parent = bones[k].parent < 0 ? new THREE.Matrix4() : world[bones[k].parent]
    const axis = local.applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(parent.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(q0))))
    if (axis.z > 0) axis.negate()
    attitude = Math.atan2(axis.y, -axis.z)
  }

  let rotor: Measured['rotor']
  const disc = spec.rotor ? named(spec.rotor) : -1
  if (spec.rotor) {
    const hub = place(disc)
    let radius = 0
    for (const { p, bone } of points) if (bone === disc) radius = Math.max(radius, Math.hypot(p.x - hub.x, p.z - hub.z))
    rotor = { hub: hub.toArray(), radius }
  }
  let tail: Measured['tail']
  if (spec.tail) {
    const k = named(spec.tail), box = new THREE.Box3()
    for (const { p, bone } of points) if (bone === k) box.expandByPoint(p)
    tail = box.getCenter(new THREE.Vector3()).toArray()
  }

  return { attitude, rotor, tail }
}

export function toBody(p: number[], cg: number[], attitude: number): number[] {
  const v = new THREE.Vector3(p[0] - cg[0], p[1] - cg[1], p[2] - cg[2]).applyAxisAngle(new THREE.Vector3(1, 0, 0), -attitude)
  return v.toArray().map(x => +x.toFixed(3))
}

// The helicopters, each its rotor and tail.
export const HELICOPTERS: Record<string, Spec> = {
  huey: { rotor: 'huey/main rotor disc', tail: 'huey/tail rotor rotor' },
}

/** A plane's flight sheet, its cut's thing's `flight` (`<plane>.flight.json` in the game's items folder, the bake's items tool's): everything the game flies and
 *  draws it by. `measure`, its spinner, for `measure`; `airframe`,
 *  `gear` (`retract`), `look` (`spin`, `airbrake`, `gear`), the sky's;
 *  `draw` (`cg`, `controls`, the moving parts and trails), its definition in `flight.json`; `start`, its `speed` and
 *  `throttle` in the air on the dev page. */
export type FlightSheet = { measure: Spec; airframe: Record<string, number>; gear: any; look: Record<string, number>; draw: Record<string, unknown>; start: { speed: number; throttle: number } }

/** Every plane the game names, each a `<plane>.kit.json` in the game's `dir` (the kit's one thing, its kind the plane's
 *  `_flown` kit item), but the helicopters, with the flight sheet the bake's items tool wrote into `items` (`<plane>.flight.json`); a plane with none is refused, naming it. */
export function sheets(items: string, dir: string): Record<string, FlightSheet> {
  const out: Record<string, FlightSheet> = {}
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.kit.json')).sort()) {
    const plane = f.slice(0, -'.kit.json'.length)
    if (HELICOPTERS[plane]) continue
    const file = path.join(items, `${plane}.flight.json`)
    if (!fs.existsSync(file)) throw new Error(`kit.measure: ${plane} has no flight sheet from the bake: ${file}`)
    out[plane] = JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  return out
}

/** Each plane the game flies, its spec: the planes' from their flight sheets, then the helicopters it names. */
export const planes = (items: string, dir: string): Record<string, Spec> =>
  ({ ...Object.fromEntries(Object.entries(sheets(items, dir)).map(([p, s]) => [p, s.measure])),
     ...Object.fromEntries(Object.entries(HELICOPTERS).filter(([h]) => fs.existsSync(path.join(dir, `${h}.kit.json`)))) })

/** Every plane of `planes` measured off its item's glb in `items` (`<plane>.glb`): a helicopter's rotor's hub and tail
 *  rotor's written into the sky's `world.flight3d.helicopters.<plane>` `rotor.hub` and `tail.at` in the body frame, from the `cg` its definition gives (`looks(defs)`, the game's plane definitions), and its
 *  `attitude` into that definition. */
export async function stand(skyFile: string, defsFile: string, items: string, dir: string, looks: (defs: any) => Record<string, any>) {
  const sky = JSON.parse(fs.readFileSync(skyFile, 'utf8')), defs = JSON.parse(fs.readFileSync(defsFile, 'utf8'))
  for (const [plane, spec] of Object.entries(planes(items, dir))) {
    const m = await measure(new Uint8Array(fs.readFileSync(path.join(items, `${plane}.glb`))), spec)
    const look = looks(defs)[plane]
    look.attitude = +m.attitude.toFixed(4)
    const def = spec.rotor ? sky.world.flight3d.helicopters[plane] : sky.world.flight3d.planes[plane]
    if (m.rotor) def.rotor.hub = toBody(m.rotor.hub, look.cg, m.attitude)
    if (m.tail) def.tail.at = toBody(m.tail, look.cg, m.attitude)
    console.log(`measured ${plane}: attitude ${(m.attitude * 180 / Math.PI).toFixed(2)}°`)
  }
  fs.writeFileSync(skyFile, JSON.stringify(sky, null, 2) + '\n')
  fs.writeFileSync(defsFile, JSON.stringify(defs, null, 2) + '\n')
}
