// pluck, a job word (`plants3d.words.ts`): given at a card, a leaf, flower or fruit, it takes that card away. It has no
// numbers.
import type { Job } from '../plants3d.words.ts'

export const pluck: Job = {
  at: 'card',
  on: (_str, at) => at,
  does: (str, _at, on) => [...str.slice(0, on), ...str.slice(on + 1)],
}
