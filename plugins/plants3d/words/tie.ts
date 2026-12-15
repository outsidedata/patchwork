// tie, a job word (`plants3d.words.ts`): given at a stem piece, it ties it: the piece is drawn turned down not at all
// and clinging to any shape within `cling` metres (`plants3d.turtle.ts`), so a shoot hanging off a trellis, tied, lies
// on it. Its numbers:
//   cling   metres: how far from a shape a tied piece is held to it
import type { Job } from '../plants3d.words.ts'

export const tie: Job = {
  at: 'stem',
  on: (_str, at) => at,
  does: (str, _at, on) => [...str.slice(0, on), { ...str[on], p: { ...str[on].p, tied: 1 } }, ...str.slice(on + 1)],
  stem: (m, stem, n) => (m.p.tied === 1 ? { ...stem, down: 0, cling: () => n.cling } : stem),
}
