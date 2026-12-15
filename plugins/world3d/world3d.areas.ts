// world3d's areas: the second culling of a place, coarse where the rooms' (`world3d.rooms.ts`) is fine. Every area is
// a solver's branch of the place (a pro-ng `group`, as stronghold's compiler writes each one), or the place's top, area
// 0, and they are a tree, as the run's solvers were. pro-ng's cut writes them, `<place>.areas.json` (the catalogue entry
// `<place>.areas`):
//   { areas: [{ name, parent, children, last, min?, max? }] }
// numbered depth first, an area before what it holds, so an area and every area under it are the numbers
// [its own, `last`]; `min` and `max` its box in three's axes round everything in it and under it, none when it holds
// nothing. Every vertex of the place carries the number of the area its thing stands in (its `area`, pro-ng's `_AREA`).
//
// `areas(file)` is every area of the file. `reached(areas, p, reach)` searches the tree from area 0: an area whose box
// stands further than `reach` metres from p (0 inside it) is dropped, and every area under it with it, none of them
// looked at; an area in reach has each of its children looked at the same way. An area with no box holds nothing to
// draw, and is passed through to its children. It hands back each area kept, by its number, and each dropped, with
// how many were looked at.
import { warn } from '#addons/warnings/warnings.addon.ts'
export type Area = { name: string; parent: number; children: number[]; last: number; min?: number[]; max?: number[] }
export type Reached = { kept: Uint8Array; dropped: number[]; tested: number }

// An areas file whose tree does not hold together (a child that does not say it sits in its area, an area running
// past the file) is a warning (`addons/warnings`), and the place is drawn whole, with no areas.
export function areas(file: { areas: Area[] }): Area[] {
  const all = file.areas
  for (const [n, a] of all.entries()) {
    const wrong = a.children.find(c => !all[c] || all[c].parent !== n)
    const what = wrong !== undefined ? `the area ${a.name} of the areas file holds ${wrong}, which does not say it sits in it`
      : !(a.last >= n && a.last < all.length) ? `the area ${a.name} of the areas file runs to ${a.last}` : undefined
    if (what) {
      warn({ from: 'world3d', what: `${what}, so the place is drawn whole, with no areas`, fix: 'bake the place again' })
      return []
    }
  }
  return all
}

// how far p stands from the box, metres, 0 in it
export function away(a: Area, p: number[]): number {
  let d = 0
  for (let k = 0; k < 3; k++) {
    const out = Math.max(a.min![k] - p[k], 0, p[k] - a.max![k])
    d += out * out
  }
  return Math.sqrt(d)
}

export function reached(all: Area[], p: number[], reach: number): Reached {
  const kept = new Uint8Array(all.length)
  const dropped: number[] = []
  let tested = 0
  const look = (n: number) => {
    const a = all[n]
    if (a.min) {
      tested++
      if (away(a, p) > reach) { dropped.push(n); return }
    }
    kept[n] = 1
    for (const c of a.children) look(c)
  }
  if (all.length) look(0)
  return { kept, dropped, tested }
}
