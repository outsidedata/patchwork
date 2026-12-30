// The air a drone in realistic modeling flies through (`drone3d.realistic.ts`).
//
// The scene's `world.drone3d.air`, and still air at 20 °C, its propwash 1, with none:
//   temperature   °C, the air's and a fresh battery's.
//   wind          [x, z] m/s, ten metres up. Nearer the ground there is less of it.
//   gusts         m/s, how far it comes and goes over a second or two.
//   turbulence    m/s of small eddies, each propeller in its own.
//   propwash      how hard its own air shakes it, 1 as it was tuned and 0 not at all.
//
// Close to the ground a propeller gives more (`cushion`). Sinking into the air it has pushed down it gives less and shakes
// (`washing`): the vortex ring when it sinks straight down, and propwash whenever the drone falls or turns back into its own air.
import * as math from '#plugins/math/math.sim.ts'

export type Air = { temperature: number; wind: number[]; gusts: number; turbulence: number; propwash: number }
export const CALM: Air = { temperature: 20, wind: [0, 0], gusts: 0, turbulence: 0, propwash: 1 }

const GUST = 1.5 // s

/** More or less by chance, one on the whole. */
export const chance = (die: () => number) => 2 * (die() + die() + die() - 1.5)

/** How a gust goes on over `dt`. */
export const gusting = (gust: number[], strength: number, dt: number, die: () => number) => {
  const k = math.exp(-dt / GUST)
  return gust.map(g => g * k + strength * Math.sqrt(1 - k * k) * chance(die))
}

/** The wind (m/s, world) `high` metres over the ground. */
export function blowing(air: Air, gust: number[], high: number): number[] {
  const k = Math.min(1.3, math.log((high + 0.05) / 0.05) / math.log(10.05 / 0.05))
  return [(air.wind[0] + gust[0]) * k, 0, (air.wind[1] + gust[1]) * k]
}

/** The share more a propeller of radius `r` gives `high` metres over the ground, the air crossing it at `across` times what it
 *  draws. Cheeseman and Bennett's falling off with height, at the 17 % one radius up of Sanchez-Cuevas et al. 2017. */
export const cushion = (high: number, r: number, across: number) => (0.17 * math.pow(Math.max(0.5, high / r), -1.25)) / (1 + across * across)

/** A propeller with the air coming back up at `up` and crossing at `across`, each over the air it draws hanging still: the share
 *  of its thrust it loses, and how hard its own air shakes it. The loss is Veismann et al. 2021's 20 %, sinking 1.2 times as fast
 *  as the air it draws. */
export function washing(up: number, across: number): { lost: number; shake: number } {
  if (up <= 0) return { lost: 0, shake: 0 }
  const open = math.exp(-across * across), ring = Math.max(0, 1 - Math.abs(up - 1.2) / 0.9)
  return { lost: 0.2 * ring * open, shake: Math.min(1, up / 0.8) * (0.35 + 0.65 * open) }
}

/** An eddy at a propeller of radius `r` that draws `drawn` m/s, after `dt`: as slow as the propeller is large. */
export function eddying(eddy: number, r: number, drawn: number, dt: number, die: () => number): number {
  const k = Math.min(1, (dt * Math.max(2, drawn)) / r)
  return eddy * (1 - k) + Math.sqrt(k * (2 - k)) * chance(die)
}
