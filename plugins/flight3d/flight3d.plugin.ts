// The browser half of flight3d: every plane of the scene, every row of a kind `world.flight3d.kinds`
// lists (`flight3d` when it lists none), drawn from the loader model its entry of
// `world.flight3d.planes` names (`look.model`), placed each frame by its row. It needs render3d and the
// loader, and is listed after the loader and before render3d, so a frame draws the rows it was handed.
// A plane is drawn from the first frame its model has landed; the model is asked for the first time a
// row of its plane is seen, and the loader writes a failure to the console once itself.
//
// A model is in flight3d's body frame (+X the right wing, +Y up, −Z the nose), as `games/flight/assets/
// planes.py` builds one: a node for each moving part, on its hinge, its local axes turned so the hinge
// is the axis it turns about. Each frame every part is turned from the pose the model gave it, by the
// angle on the row, so the drawing is what is being flown:
//   aileron_left…      about its local X by `aileron`, aileron_right… by −`aileron` (a name beginning
//                      with either, as the Camel's lower pair do): +aileron rolls right, the right
//                      one's back edge rising and the left's falling.
//   elevator           about X by −`elevator`: +elevator pitches the nose up, the back edge rising.
//   rudder             about Y by `rudder`: +rudder yaws the nose right, the back edge swinging right.
//   airbrake…          about X by −`airbrake` times `look.airbrake`, so the entry says which way and
//                      how far its brakes, or flaps, go.
//   gear_<n>           about X by `look.gear` times how far the gear is up (1 − `gear`): leg n folding
//                      away.
//   prop               about Z, turning `look.spin` rad/s at full throttle on the page's clock,
//                      positive clockwise seen from the cockpit.
// A helicopter's model (a row whose type is in `world.flight3d.helicopters`, its look's `model`) has its own nodes:
//   disc               the main rotor's head, tilted off the mast by the row's `flapFore` about X (aft up) and
//                      `flapSide` about Z (right down); it does not turn.
//   rotor              under `disc`, about Y at the row's `rotor` rad/s, counterclockwise seen from above.
//   tail_rotor         about X at the row's `rotor` times the tail rotor's `ratio`.
// The page's clock counts a frame as a tenth of a second at most. Every mesh casts and takes shadows,
// its material dressed by render3d. A plane goes with its row, and when `world.flight3d` changes, as a
// dev page's panel does in place while a value of it is dragged, every plane is made again: a copy of it is taken
// when it changes and walked against it each frame.
// `world.flight3d.navball: true` puts the nav ball on the screen (`flight3d.navball.ts`), and `damage: true` the damage panel
// (`flight3d.damage.ts`).
// A scene with `world.flight3d.weapons` has its bombs and rockets drawn, and their bursts played (`flight3d.weapon.page.ts`).
// One of these per client: the planes drawn are this scene's.
import type { Row } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import { modelOf, type Flight, type Look, type Plane } from './flight3d.sim.ts'
import { isHelicopter, type Heli } from './flight3d.heli.ts'
import { isRocket, rocketOf } from './flight3d.rocket.ts'
import { damagePanel } from './flight3d.damage.ts'
import { navball } from './flight3d.navball.ts'
import { weapons } from './flight3d.weapon.page.ts'

type Turned = { node: any; rest: any; axis: number[]; angle: (p: Plane, look: Look) => number }
type Spun = { node: any; rest: any; angle: number }
type Rotors = { disc?: { node: any; rest: any }; rotor?: Spun; tail?: Spun; ratio: number }
type Drawn = {
  root: any; type: string; turned: Turned[]; prop?: Spun
  rotors?: Rotors
}

// The surfaces, by the start of their nodes' names.
const SURFACES: { name: string; axis: number[]; angle: (p: Plane, look: Look) => number }[] = [
  { name: 'aileron_left', axis: [1, 0, 0], angle: p => p.aileron },
  { name: 'aileron_right', axis: [1, 0, 0], angle: p => -p.aileron },
  { name: 'elevator', axis: [1, 0, 0], angle: p => -p.elevator },
  { name: 'rudder', axis: [0, 1, 0], angle: p => p.rudder },
  { name: 'airbrake', axis: [1, 0, 0], angle: (p, look) => -p.airbrake * look.airbrake },
  { name: 'gear', axis: [1, 0, 0], angle: (p, look) => (1 - p.gear) * look.gear },
]
const named = (n: string, start: string) => n === start || n.startsWith(start + '_')

// Whether two values are the same: the same number (NaN the same as NaN), string, boolean or null, or
// arrays and plain objects of the same, item by item and field by field, a field holding undefined the
// same as one not there. Read every frame against the copy of world.flight3d, so it walks the two and
// makes nothing.
function same(a: unknown, b: unknown): boolean {
  if (a === b || (a !== a && b !== b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) {
    const c = b as unknown[]
    if (a.length !== c.length) return false
    for (let i = 0; i < a.length; i++) if (!same(a[i], c[i])) return false
    return true
  }
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  for (const k in x) if (!same(x[k], y[k])) return false
  for (const k in y) if (!(k in x) && y[k] !== undefined) return false
  return true
}

// Every mesh of a model casting and taking shadows, its materials dressed by render3d.
function dress(render3d: any, root: any) {
  root.traverse((o: any) => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = true
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) render3d.dress(m)
  })
}

export function flight3d() {
  const planes = new Map<number, Drawn>()
  const asked = new Set<string>()
  const ball = navball(), damage = damagePanel(), arms = weapons()
  // A copy of world.flight3d as the planes were made from it, taken when it changes.
  let design: Flight | undefined
  let last = 0 // the page's clock at the last frame, ms; 0 is none

  function make(plugins: Plugins, f: Flight, type: string): Drawn {
    const { render3d, loader } = plugins
    if (isHelicopter(f, type)) {
      const h = f.helicopters![type]
      const root = loader.model(h.look.model).scene
      dress(render3d, root)
      const rest = (o: any) => (o ? { node: o, rest: o.quaternion.clone() } : undefined)
      const spun = (o: any) => (o ? { node: o, rest: o.quaternion.clone(), angle: 0 } : undefined)
      const rotors: Rotors = { disc: rest(root.getObjectByName('disc')), rotor: spun(root.getObjectByName('rotor')), tail: spun(root.getObjectByName('tail_rotor')), ratio: h.tail.ratio }
      render3d.scene.add(root)
      return { root, type, turned: [], rotors }
    }
    if (isRocket(f, type)) {
      const root = loader.model(rocketOf(f, type).look.model).scene
      dress(render3d, root)
      render3d.scene.add(root)
      return { root, type, turned: [] }
    }
    const plane = modelOf(f, type)
    const root = loader.model(plane.look.model).scene
    dress(render3d, root)
    const turned: Turned[] = []
    let prop: Drawn['prop']
    root.traverse((o: any) => {
      const s = SURFACES.find(s => named(o.name, s.name))
      if (s) turned.push({ node: o, rest: o.quaternion.clone(), axis: s.axis, angle: s.angle })
      if (o.name === 'prop') prop = { node: o, rest: o.quaternion.clone(), angle: 0 }
    })
    render3d.scene.add(root)
    return { root, type, turned, prop }
  }

  function drop(scene: any, id: number) {
    scene.remove(planes.get(id)!.root)
    planes.delete(id)
  }

  return {
    afterTick(plugins: Plugins) {
      const { THREE, scene } = plugins.render3d
      const f: Flight | undefined = plugins.wire.scene.world?.flight3d
      if (!f) return
      ball.draw(plugins)
      damage.draw(plugins)
      arms.draw(plugins, f)
      if (!same(f, design)) { for (const id of [...planes.keys()]) drop(scene, id); design = structuredClone(f) }
      const clock = performance.now()
      const dt = last ? Math.min(0.1, (clock - last) / 1000) : 0
      last = clock
      const q = new THREE.Quaternion(), axis = new THREE.Vector3()
      const seen = new Set<number>()
      const kinds = f.kinds ?? ['flight3d']
      for (const row of plugins.wire.rows as Row[]) {
        if (!kinds.includes(row.kind) || !row.data.pos) continue
        const p = row.data as Plane
        const heli = isHelicopter(f, p.type)
        const model = heli ? f.helicopters![p.type].look.model : isRocket(f, p.type) ? rocketOf(f, p.type).look.model : modelOf(f, p.type).look.model
        if (!plugins.loader.ready(model)) {
          if (!asked.has(model)) { asked.add(model); plugins.loader.load(model).catch(() => {}) }
          continue
        }
        seen.add(row.id)
        if (planes.get(row.id)?.type !== p.type) {
          if (planes.has(row.id)) drop(scene, row.id)
          planes.set(row.id, make(plugins, f, p.type))
        }
        const d = planes.get(row.id)!
        d.root.position.fromArray(p.pos)
        d.root.quaternion.fromArray(p.rot)
        const turn = (node: any, rest: any, a: number[], angle: number) => node.quaternion.copy(rest).multiply(q.setFromAxisAngle(axis.fromArray(a), angle))
        if (d.rotors) {
          const r = d.rotors, h = p as unknown as Heli
          if (r.disc) {
            turn(r.disc.node, r.disc.rest, [1, 0, 0], h.flapFore)
            r.disc.node.quaternion.multiply(q.setFromAxisAngle(axis.set(0, 0, 1), -h.flapSide))
          }
          if (r.rotor) { r.rotor.angle += h.rotor * dt; turn(r.rotor.node, r.rotor.rest, [0, 1, 0], r.rotor.angle) }
          if (r.tail) { r.tail.angle += h.rotor * r.ratio * dt; turn(r.tail.node, r.tail.rest, [1, 0, 0], r.tail.angle) }
          continue
        }
        if (isRocket(f, p.type)) continue
        const look = modelOf(f, p.type).look
        for (const t of d.turned) turn(t.node, t.rest, t.axis, t.angle(p, look))
        if (d.prop) {
          d.prop.angle -= look.spin * p.throttle * dt
          turn(d.prop.node, d.prop.rest, [0, 0, 1], d.prop.angle)
        }
      }
      for (const id of [...planes.keys()]) if (!seen.has(id)) drop(scene, id)
    },
    close(plugins: Plugins) {
      ball.close()
      damage.close()
      arms.close()
      for (const id of [...planes.keys()]) drop(plugins.render3d.scene, id)
      design = undefined
      last = 0
    },
  }
}
