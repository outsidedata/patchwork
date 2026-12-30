// The UI box3dvehicle draws itself, stated for the UI workshop, which shows it with no game running. The fields of an
// entry are in the header of `tools/workshop/ui.ts`.
import type { Row } from '#engine/engine.ts'
import { gauges } from './box3dvehicle.gauges.ts'
import type { Fleet } from './box3dvehicle.sim.ts'

// The seat holding the scene's first petrol car, or its first of any, in third at 72 km/h.
function rows(world: { box3dvehicle: Fleet }): Row[] {
  const cars = Object.entries(world.box3dvehicle.vehicles)
  const [vehicle] = cars.find(([, v]) => 'curve' in v.engine) ?? cars[0]
  return [
    { id: 1, kind: 'player', data: { mine: true, held: { kind: 'box3dvehicle', id: 2 } } },
    { id: 2, kind: 'box3dvehicle', data: { vehicle, chassis: 3, rpm: 3200, gear: 3 } },
    { id: 3, kind: 'chassis', data: { vel: [20, 0, 0] } },
  ]
}

export const components = [
  { name: 'Gauges', about: 'the tachometer, the speedometer and the gear between them', on: 'gauges', make: gauges, rows },
]
