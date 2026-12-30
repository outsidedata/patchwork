// flight3d's mod for particle3d (`addons/scenemanager`'s mods), the page's: a plane's particle effects, placed and
// driven here for every plane, with nothing on its model and nothing set by the game. A scene with
// `world.particle3d.mods: { sources: ['flight3d'] }` throws effects from every plane's wing tips and engines as its
// `world.particle3d.attach` says (particle3d's header, Attachments): `{ "on": "tip", "effect": "flight3d/vapour" }`.
//
// `sources(plugins)` is asked once a frame. It reads every plane off the rows this page holds, those of the kinds
// `world.flight3d.sources` lists, and hands back, for each, its sources, each `of` the plane's `type`, thrown aft, or,
// from a VTOL plane's engine, the way the engine points (`flight3d.vtol.ts`):
//
//   tip      one at each of the plane's `tips` (`world.flight3d.planes.<plane>`)
//   engine   one at each point of each of its engines' `rear`, where that engine's exhaust leaves it, turned about the
//            engine's `hinge` to the plane's `angle` for one on a nacelle that tilts, throwing the
//            effect of its engine type with no attachment written
//
// The engine types are `flight3d.engines.json`'s: `planes` is each plane's, by the name of the kit item it is drawn
// from (its `look.model`), `types` each type's effect, and a plane not in `planes` has the type `default` names.
//
// Each source is where the plane is drawn this frame: between where the last two steps left the point, as far as
// `wire.between` says, as render3d draws the plane's model. A particle is drawn where it is put, so a flame put where
// the newest step has a plane at 250 m/s would stand up to 4 m ahead of its nozzle.
//
// and their drivers, each a number every frame:
//
//   load      its wing's lift over its weight, 1 in level flight (`aero`), 0 once the plane has crashed
//   speed     m/s, the row's `vel`
//   throttle  an engine's alone: the lever, 0 to 1; 0 for an engine the row's `broken` names, and once crashed
//   far       an engine's alone: metres from the page's camera, which the engines' effects are drawn bigger by (their
//             file's drivers `flare`, a flame's times its size, and `spread`, a trail's times its width, each 1 close up)
//
// A game whose planes come apart, or whose engines are more than running or lost, names a plugin of its own in
// `world.flight3d.mods: { carried: '<a>' }`, whose `<a>.flight3d.ts` exports `carried(plugins, row, spot)` (`Carried`).
// It is asked for every engine's and tip's point, and hands back where the point is, on whatever carries it now, and
// drivers of its own laid over these, each a driver of the scene's effects file; or undefined for a point that is
// gone, which throws nothing. With none named every point is on the plane as its `pos` and `rot` have it.
//
// A rocket (`flight3d.rocket.ts`) hands its engines alone, its `load` 0 and its `throttle` 0 until it is launched, and
// their exhaust spreads along the ground the mod `land` hands, in place of going through it.
// A weapon with a motor (`flight3d.weapon.ts`) hands one source, `motor`, at its `tail` and thrown aft, its effect
// `flight3d/motor`, its `throttle` 1 while the motor burns and 0 once it is out. A weapon whose type `burns` an effect hands one
// more, `burns`, where it is, that effect with its `throttle` at 1, for as long as it flies.
// A helicopter hands none. The effects are `flight3d.effects.json`'s, which the scene's effects file lists under
// `files` as `/plugins/flight3d/flight3d.effects.json`: `flight3d/vapour`, the ribbon a wing tip streams in a hard
// pull, none under 40 m/s or a load of 1.2 and thickest at 4; and the engines', each nothing at throttle 0:
//
//   flight3d/prop         exhaust smoke, thicker as the lever opens, and flame at the exhausts past 0.6
//   flight3d/turbofan     a glow in the engine and a wide white trail, both stronger as the lever opens
//   flight3d/afterburner  a glow in the nozzle and white smoke; past 0.6 the burner is lit, a flame that lengthens to
//                         full throttle
//   flight3d/rocket       a long flame from the bell, and smoke that billows off the ground and trails behind
//   flight3d/shock diamonds  the SR-71's: past 0.6 a long flame and a row of diamonds standing in it, each a layer that
//                         follows the nozzle, goes its distance down the flame in its first step (`speed`, that distance
//                         over a step) and stays there (`pace` 0 from the next); a green flash as the burner lights
//   flight3d/square       the YF-23's: violet and cyan squares standing down the plume as the diamonds do, squares
//                         running through them, and a violet trail with squares hanging in it
//   flight3d/smoky turbofan, flight3d/smoky afterburner, flight3d/smoky prop
//                         the same engines' glow or flame, with thick black smoke in place of their own
//   flight3d/torch        the F-111F's: past 0.6 a billowing flame longer than the plane
//   flight3d/violet       the Sukhois' and the J-10's: past 0.6 a flame from orange to violet
//   flight3d/rocket plane  the X-15's: a long white flame with diamonds standing in it, and a thick white trail
import type { Plugins, Wire } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { mod, provided } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Source } from '#plugins/particle3d/particle3d.plugin.ts'
import { aero, airframeOf, modelOf, rotate, shaped, type Flight, type Model, type Plane, type Vec3 } from './flight3d.sim.ts'
import { pushWay } from './flight3d.vtol.ts'
import { isHelicopter } from './flight3d.heli.ts'
import { burning, isRocket, rocketOf } from './flight3d.rocket.ts'
import { motoring, weaponOf, type Weapon } from './flight3d.weapon.ts'
import engines from './flight3d.engines.json' with { type: 'json' }

const TYPES: Record<string, string> = engines.types, PLANES: Record<string, string> = engines.planes
/** The effect a plane drawn from the kit item `item` throws from its engines. */
export const exhaustOf = (item: string): string => TYPES[PLANES[item] ?? engines.default]

/** A point flight3d places effects at, as its mod `carried` is handed it: `name`, an engine's; `point`, in the body
 *  frame; `at` and `dir`, where the newest step has it on a whole plane and the way it throws, in the world. */
export type Spot = { on: 'engine' | 'tip'; name?: string; point: Vec3; at: Vec3; dir: Vec3 }
/** What the mod hands back: where the newest step has the point, the way it throws, and drivers laid over flight3d's;
 *  undefined for a point that is gone. */
export type Carried = (plugins: Plugins, row: Row, spot: Spot) => { at: Vec3; dir: Vec3; drivers?: Record<string, number> } | undefined

/** An engine's point `q`, given with its nacelle straight up, where it is with the engine at `angle`: turned about `hinge`. */
function tilted(q: Vec3, hinge: Vec3, angle: number): Vec3 {
  const a = ((angle - 90) * Math.PI) / 180, y = q[1] - hinge[1], z = q[2] - hinge[2]
  return [q[0], hinge[1] + y * Math.cos(a) - z * Math.sin(a), hinge[2] + y * Math.sin(a) + z * Math.cos(a)]
}

type Place = { at: number[]; dir: number[] }
// Each page's sources as its last two steps had them, by key, and those steps' numbers, -1 for none.
const stood = new WeakMap<Wire, { n: number; was: number; before: Map<string, Place>; now: Map<string, Place> }>()

// Each source moved to where it is drawn this frame.
function drawn(wire: Wire, list: Source[]): Source[] {
  let k = stood.get(wire)
  if (!k) stood.set(wire, (k = { n: -1, was: -1, before: new Map(), now: new Map() }))
  if (wire.n !== k.n) {
    const back = wire.n < k.n
    k.before = back ? new Map() : k.now
    k.was = back ? -1 : k.n
    k.n = wire.n
    k.now = new Map(list.map(s => [s.key, { at: s.at, dir: s.dir! }]))
  }
  const { n, was, before } = k
  const f = wire.between === undefined || was < 0 ? 1 : Math.min(1, Math.max(0, (n - 1 + wire.between - was) / (n - was)))
  if (f === 1) return list
  return list.map(s => {
    const a = before.get(s.key)
    if (!a) return s
    const dir = a.dir.map((v, i) => v + (s.dir![i] - v) * f), l = Math.hypot(...dir) || 1
    return { ...s, at: a.at.map((v, i) => v + (s.at[i] - v) * f), dir: dir.map(v => v / l) }
  })
}

export function sources(plugins: Plugins): Source[] {
  const f: Flight | undefined = plugins.wire.scene.world?.flight3d
  if (!f) return []
  if (!f.sources) throw new Error('world.particle3d.mods.sources names flight3d, and world.flight3d.sources does not list the kinds whose rows are planes')
  provided(plugins.wire.scene, 'flight3d', 'carried')
  const carried = mod<Carried>(plugins.wire.scene.world!, 'flight3d', 'carried')
  const out: Source[] = []
  const land = mod<(plugins: Plugins) => { height(x: number, z: number): number } | undefined>(plugins.wire.scene.world!, 'flight3d', 'land')?.(plugins)
  const eye: number[] = plugins.render3d.camera.position.toArray()
  const planes = plugins.wire.rows
    .filter(row => f.sources!.includes(row.kind) && row.data.pos && !isHelicopter(f, row.data.type))
  for (const row of planes) {
    const id = row.id, p = row.data as Plane
    const rocket = isRocket(f, p.type) ? rocketOf(f, p.type) : undefined
    const m = rocket ? { ...rocket, tips: [] } : modelOf(f, p.type)
    if (!m.tips) throw new Error(`world.flight3d.planes.${p.type} has no tips: the points its wing tips are at, or [] for none`)
    const air = p.crashed || rocket ? undefined : aero(p, p, f, shaped(airframeOf(f, p.type), m as Model, p.throttle), 0)
    const load = air ? Math.abs(air.lift) / air.weight : 0, speed = Math.hypot(...p.vel)
    const aft = rotate(p.rot, [0, 0, 1]), exhaust = rotate(p.rot, pushWay(p).map(v => -v))
    const put = (key: string, on: Spot['on'], point: Vec3, drivers: Record<string, number>, name?: string, effect?: string) => {
      const dir = on === 'engine' ? exhaust : aft, at = rotate(p.rot, point).map((v, i) => v + p.pos[i])
      const held = carried ? carried(plugins, row, { on, name, point, at, dir }) : { at, dir }
      if (!held) return
      const far = on === 'engine' && { far: Math.hypot(...held.at.map((v, i) => v - eye[i])) }
      out.push({ key, on, of: p.type, at: held.at, dir: held.dir, drivers: { ...drivers, ...far, ...held.drivers }, ...(effect && { effect }), ...(rocket && land && { floor: land.height(held.at[0], held.at[2]) }) })
    }
    const effect = exhaustOf(m.look.model)
    m.tips.forEach((q, i) => put(`${id}:tip:${i}`, 'tip', q, { load, speed }))
    // the effect is in the key, since particle3d keeps one running for as long as its key is there: a row that becomes
    // another plane throws that plane's
    for (const e of m.engines) {
      const throttle = p.crashed || p.broken.includes(e.name) ? 0 : rocket ? burning(p) : p.throttle
      e.rear.forEach((q, i) => put(`${id}:${e.name}:${i}:${effect}`, 'engine', e.hinge ? tilted(q, e.hinge, p.angle ?? 0) : q, { load, speed, throttle }, e.name, effect))
    }
  }
  for (const row of plugins.wire.rows) {
    if (!f.weapons?.kinds.includes(row.kind)) continue
    const p = row.data as Weapon, { tail, flight, burns } = weaponOf(f, p.type)
    if (burns && !p.burst) out.push({ key: `${row.id}:burns`, on: 'burns', of: p.type, at: [...p.pos], dir: rotate(p.rot, [0, 0, 1]), drivers: { throttle: 1 }, effect: burns })
    if (p.burst || !flight.boost) continue
    const at = rotate(p.rot, tail).map((v, i) => v + p.pos[i])
    out.push({ key: `${row.id}:motor`, on: 'motor', of: p.type, at, dir: rotate(p.rot, [0, 0, 1]), drivers: { throttle: motoring(p, f) ? 1 : 0 }, effect: 'flight3d/motor' })
  }
  return drawn(plugins.wire, out)
}
