// box3dvehicle's mod for imprint3d (`addons/scenemanager`'s mods), the page's: the cars, as what presses the soft
// ground. A scene with `world.imprint3d.mods: { contacts: ['box3dvehicle'] }`, and box3dvehicle listed before imprint3d.
//
// `contacts(plugins)`: every car whose parts have come, wherever it is: each wheel, which rolls, its underside the point
// of its tread under its middle; and its body, the underside of its box, which prints only where the car lies in the
// ground on its belly, its side or its roof.
//
// A wheel's Shape is its tyre laid out flat, as `box3dvehicle.plugin.ts` draws it: a lug's length of it, `look.tread`'s
// chevrons down and the tyre between them `tread.depth` higher, its shoulders rounded off. A car with no tread leaves a
// smooth rut.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import type { Contact, Shape } from '#plugins/imprint3d/imprint3d.sim.ts'
import { box } from '#plugins/imprint3d/imprint3d.shapes.ts'
import { corners, design, turn } from './box3dvehicle.sim.ts'

type Tread = { blocks: number; depth: number; angle: number }

export function tyre(radius: number, width: number, tread?: Tread): Shape {
  const blocks = tread?.blocks ?? 1, deep = tread?.depth ?? 0, length = (2 * Math.PI * radius) / blocks
  const cos = Math.cos(tread?.angle ?? 0), sin = Math.sin(tread?.angle ?? 0), shoulder = width * 0.1
  return {
    length, width,
    under(u, v) {
      const over = Math.max(0, Math.abs(v) * width - (width / 2 - shoulder)), round = shoulder - Math.sqrt(Math.max(0, shoulder * shoulder - over * over))
      if (!tread) return round
      // a lug: 0.4 of the tyre across, its middle 0.225 out, leaning back by `angle`, over a little more than a quarter
      const z = Math.abs(v) * width - width * 0.225
      for (const k of [-1, 0, 1]) {
        const y = (u - 0.5 + k) * length
        if (Math.abs(y * cos + z * sin) <= length * 0.1375 && Math.abs(z * cos - y * sin) <= width * 0.2) return 0
      }
      return deep + round
    },
  }
}

const tyres = new Map<string, Shape>()

export function contacts(plugins: Plugins): Contact[] {
  const world = plugins.wire.scene.world!
  if (!world.box3dvehicle) throw new Error('world.imprint3d.mods.contacts names box3dvehicle, and the scene has no world.box3dvehicle')
  const cars = plugins.wire.rows.filter(r => r.kind === 'box3dvehicle' && r.data.chassis !== undefined)
  if (!cars.length) return []
  const rows = new Map<number, Row>(plugins.wire.rows.map(r => [r.id, r]))
  return cars.flatMap(car => {
    const chassis = rows.get(car.data.chassis), v = design(world, car), tread = v.look.tread as Tread | undefined
    const out: Contact[] = []
    corners(v).forEach((c, i) => {
      const w = rows.get((car.data.wheels as number[])[i])
      if (!w) return
      const { radius, width } = c.axle.wheel, name = `${radius} ${width} ${JSON.stringify(tread)}`
      let shape = tyres.get(name)
      if (!shape) tyres.set(name, (shape = tyre(radius, width, tread)))
      const [x, y, z] = w.data.pos, axle = turn(w.data.rot, [0, 0, 1]), flat = Math.hypot(axle[0], axle[2])
      if (flat < 0.3) return
      // the lowest point of a wheel leaning by its axle, and the way it faces: across its axle, over the ground
      const under = [x, y - radius * flat - (width / 2) * Math.abs(axle[1]), z]
      out.push({ key: `wheel ${w.id}`, shape, from: under, to: under, along: [axle[2] / flat, -axle[0] / flat], rolls: true })
    })
    if (chassis) out.push(box(`body ${chassis.id}`, chassis.data.pos, chassis.data.rot, [v.body.length / 2, v.body.height / 2, v.body.width / 2]))
    return out
  })
}
