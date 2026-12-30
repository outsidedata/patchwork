// A drone put together from its parts, for realistic modeling (`drone3d.realistic.ts`).
//
// `world.drone3d.drones.<drone>.build` names its parts and carries the rest:
//   frame, motor, prop, battery, esc   each the name of a part: `drone3d.parts.json`'s, or the game's own,
//               `world.drone3d.parts.<frames|motors|props|batteries|escs|kinds>.<name>`, which stands in a ready one's place.
//   carries     kg of all else on it: its camera, video, receiver and wires.
//   watts       what those use.
//   throttle    { hover }: where on the stick's way, 0 its bottom and 1 its top, it holds its height on a full battery.
//   rates, tune the flight controller's (`drone3d.controller.ts`).
//
// A part's numbers, all in metres, kilograms, amps, volts and ohms but a propeller's inches:
//   frames      reach, its middle to a motor; size [across, tall, long]; prop and pack, how far over its middle the propellers
//               and the battery are; mass; drag, m² [from its side, its top, its front]; duct, 0 none to 1; tough, how
//               much harder than a plain frame's a hit on its propellers has to be.
//   motors      stator, its width and height in mm; kv; ohms; idle { amps, volts }, what it takes turning nothing; amps, its
//               most; magnets; mass.
//   props       diameter and pitch, inches; blades; width, m, the working width of a blade; stiff, 1 a plain one; mass.
//   batteries   kind, one of `kinds`; cells; capacity, Ah; ohms of a cell; mass.
//   escs        amps, its rating; ohms; brake; mass, all four together.
//   kinds       volts, a cell's at rest from empty to full in even steps; low, the volts it warns at.
//
// `built(world, drone)` is all of it added up.
import * as math from '#plugins/math/math.sim.ts'
import type { Build as Controlled } from './drone3d.controller.ts'
import { angles, drive, ohms, plug, pull, radius, still, type Battery, type Cell, type Esc, type Motor, type Prop } from './drone3d.power.ts'
import parts from './drone3d.parts.json' with { type: 'json' }

export type Frame = { reach: number; size: number[]; prop: number; pack: number; mass: number; drag: number[]; duct: number; tough: number }
export type Build = Controlled & { frame: string; motor: string; prop: string; battery: string; esc: string; carries: number; watts: number; throttle: { hover: number } }
export type Built = {
  build: Build; frame: Frame; motor: Motor; prop: Prop; battery: Battery; esc: Esc; cell: Cell
  mass: number
  /** kg m² about its right, its top and its tail. */
  turning: number[]
  /** Its motors from its middle, front right, front left, back left, back right, and the way each turns, 1 against the clock from above. */
  motors: { x: number; y: number; z: number; way: number }[]
  /** How far under its middle its feet are. */
  foot: number
  /** The angles of its propellers' rings. */
  set: number[]
  /** kg m² of a motor's bell and its propeller. */
  spin: number
  /** Holding still on a full battery: each motor's duty and speed (rad/s), and the air each propeller draws (m/s). */
  hover: { duty: number; speed: number; drawn: number; amps: number }
}

export const AIR = 1.225 // kg/m³
const WAYS = [1, -1, 1, -1]
const CORNERS = [[1, -1], [-1, -1], [-1, 1], [1, 1]]

/** The part of a kind and a name. */
export function part<T>(world: Record<string, any>, kind: keyof typeof parts, name: string): T {
  const found = world.drone3d.parts?.[kind]?.[name] ?? (parts[kind] as Record<string, unknown>)[name]
  if (!found) throw new Error(`drone3d has no part ${name} in ${kind}: it is in neither drone3d.parts.json nor world.drone3d.parts.${kind}`)
  return found as T
}

export function built(world: Record<string, any>, drone: string): Built {
  const build: Build = world.drone3d.drones[drone].build
  const frame = part<Frame>(world, 'frames', build.frame), motor = part<Motor>(world, 'motors', build.motor), prop = part<Prop>(world, 'props', build.prop)
  const battery = part<Battery>(world, 'batteries', build.battery), esc = part<Esc>(world, 'escs', build.esc), cell = part<Cell>(world, 'kinds', battery.kind)

  const ends = 4 * (motor.mass + prop.mass), mass = frame.mass + ends + battery.mass + esc.mass + build.carries
  // Its middle, over the frame's: the propellers and the battery sit higher or lower than the rest.
  const middle = (ends * frame.prop + battery.mass * frame.pack) / mass
  const out = frame.reach / Math.SQRT2, up = frame.prop - middle, rest = frame.mass + esc.mass + build.carries
  const [wide, tall, long] = frame.size
  // A battery's box, as heavy as they are: twice as long as it is wide.
  const side = math.pow(battery.mass / 2100 / 2.2, 1 / 3), high = frame.pack - middle
  const plate = (a: number, b: number, kg: number) => (kg * (a * a + b * b)) / 12
  const turning = [
    ends * (out * out + up * up) + plate(tall, long * 0.6, rest) + rest * middle * middle + plate(side, 2.2 * side, battery.mass) + battery.mass * high * high,
    ends * 2 * out * out + plate(wide * 0.6, long * 0.6, rest) + plate(side, 2.2 * side, battery.mass),
    ends * (out * out + up * up) + plate(tall, wide * 0.6, rest) + rest * middle * middle + plate(side, side, battery.mass) + battery.mass * high * high,
  ]
  // The bell's share: 0.38 of the motor's mass at 43 % of its outer width; a propeller's: 0.055 of its mass times its width squared.
  const bell = (Number(motor.stator.slice(0, 2)) * 1.135 + 2.4) * 0.43e-3
  const spin = 0.38 * motor.mass * bell * bell + 0.055 * prop.mass * 4 * radius(prop) * radius(prop)

  const set = angles(prop), each = (mass * 9.81) / 4
  const lift = each / lip(frame, 0), drawn = still(prop, AIR, lift)
  let low = 0, high2 = (motor.kv * cell.volts.at(-1)! * battery.cells * Math.PI) / 30
  for (let i = 0; i < 24; i++) {
    const w = (low + high2) / 2
    if (pull(prop, set, frame.duct, AIR, w, 0, 0, drawn).thrust < lift) low = w
    else high2 = w
  }
  const speed = (low + high2) / 2
  const { torque } = pull(prop, set, frame.duct, AIR, speed, 0, 0, drawn)
  const ohm = ohms(battery, 1, 25)
  let duty = 0, amps = 0
  // The volts it gets depend on the amps it takes, so each is worked out from the other until neither moves.
  for (let turn = 0; turn < 8; turn++) {
    const volts = plug(battery, cell, 1, 0, ohm, amps)
    let less = 0, more = 1
    for (let i = 0; i < 20; i++) {
      duty = (less + more) / 2
      if (drive(motor, esc, duty, volts, speed, 40).torque < torque) less = duty
      else more = duty
    }
    amps = 4 * drive(motor, esc, duty, volts, speed, 40).taken + build.watts / volts
  }
  return {
    build, frame, motor, prop, battery, esc, cell, mass, turning, set, spin,
    motors: CORNERS.map(([x, z], i) => ({ x: x * out, y: up, z: z * out, way: WAYS[i] })),
    foot: tall / 2 + middle,
    hover: { duty, speed, drawn, amps },
  }
}

/** A duct's lip adds to the thrust, less the faster air crosses it. `across` over the air drawn. */
export const lip = (f: Frame, across: number) => 1 + (0.12 * f.duct) / (1 + across * across)
