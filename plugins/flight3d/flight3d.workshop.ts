// The UI flight3d draws itself, stated for the UI workshop, which shows it with no game running. The fields of an entry
// are in the header of `tools/workshop/ui.ts`.
import type { Row } from '#engine/engine.ts'
import { damagePanel } from './flight3d.damage.ts'
import { navball } from './flight3d.navball.ts'
import { fromAttitude, rotate, spinBy, type Flight } from './flight3d.sim.ts'

// The seat's own aircraft, the scene's first plane, heading 030, 10 degrees up and banked 20 to the right, at 120 m/s.
function rows(world: { flight3d: Flight }): Row[] {
  const [type] = Object.keys(world.flight3d.planes)
  const rot = spinBy(fromAttitude(Math.PI / 6, Math.PI / 18), [0, 0, -Math.PI / 9], 1)
  return [{ id: 1, kind: 'player', data: { mine: true, type, pos: [0, 1450, 0], rot, vel: rotate(rot, [0, 0, -120]), crashed: false, broken: ['wingLeft', 'rudder'] } }]
}

export const components = [
  { name: 'Nav ball', about: 'the ball, its bank scale, the speed and the altitude, and the autopilot\'s buttons', on: 'navball', make: navball, rows },
  { name: 'Damage panel', about: 'the systems a plane can lose, the lost ones red', on: 'damage', make: damagePanel, rows },
]
