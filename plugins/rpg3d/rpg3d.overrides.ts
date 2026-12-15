import type { File } from './rpg3d.sim.ts'

export function create_overrides(file: File): Record<string, string | boolean> {
  const overrides: Record<string, string | boolean> = {}
  for (const p of file.placements) {
    overrides[`${p.at}.class`] = p.kind
    if (p.record !== undefined) overrides[`${p.at}.record`] = p.record
  }
  overrides[`${file.start}.world3d_playerStart`] = true
  return overrides
}
