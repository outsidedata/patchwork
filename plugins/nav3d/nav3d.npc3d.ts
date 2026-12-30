// nav3d's mod for npc3d (`addons/scenemanager`'s mods). A scene with `world.npc3d.mods: { route: 'nav3d' }` has its NPCs walk along nav3d's routes
// over a graph `world.nav3d.graphs` and its `graphs` mods name (`graphsOf`): the one the NPC's definition names in
// `graph`, so each kind walks its own; with no `graph` in it, the scene's one graph. A `graph` the scene has not, or
// no `graph` in a scene that names none or more than one, throws, naming the kind and the graphs.
//
// `route(w, from, to, who)` is nav3d's `route`, for the NPC `who`, over that graph from `from` [x, y, z] to the place `to`
// [x, y, z]: the place of each of its steps in turn, [x, y, z], each place's at its height in the graph,
// the last of them `to`; a step over a spline way its spline instead, its points run the way the route
// crosses it, ending at the step's place; or undefined when there is no way. A step the graph gives an
// up (a place's `normal`) carries it: `{ at, normal }`, or the spline with its `normal`, the up at its
// end, so a person walks onto the ground of each place. A step onto a place whose data names a door,
// `world3d_door` (the solver's, written where it cut the door and stood its door item in it), carries it as `door`:
// two steps in a row of the same door are the way through it (npc3d's `door` mod, Routes).
import type { Row, W } from '#engine/engine.ts'
import { def } from '#plugins/loader/loader.sim.ts'
import type { Leg } from '#plugins/npc3d/npc3d.sim.ts'
import { graph, graphsOf, route as way, type Graph, type Step } from '#plugins/nav3d/nav3d.sim.ts'

function graphOf(w: W, who: Row): string {
  const names = Object.keys(graphsOf(w.world))
  const named: string | undefined = def(w, who.kind).graph
  if (named !== undefined) {
    if (!names.includes(named)) throw new Error(`npc3d's ${who.kind} walks the graph ${named}, and world.nav3d.graphs and its graphs mods name ${names.join(', ') || 'none'}`)
    return named
  }
  if (names.length !== 1) throw new Error(`npc3d's ${who.kind} names no graph, and world.nav3d.graphs and its graphs mods name ${names.join(', ') || 'none'}: name one in its definition's graph`)
  return names[0]
}

function legOf(s: Step, places: Graph['places']): Leg {
  const door: string | undefined = s.place === null ? undefined : places[s.place].data?.world3d_door
  const named = door === undefined ? {} : { door }
  if (!s.course || !('spline' in s.course)) return s.normal ? { at: s.at, normal: s.normal, ...named } : door === undefined ? s.at : { at: s.at, ...named }
  const spline = { points: s.course.spline.points }
  return s.normal ? { spline, normal: s.normal, ...named } : { spline, ...named }
}

export function route(w: W, from: number[], to: number[], who: Row): Leg[] | undefined {
  const name = graphOf(w, who)
  const steps = way(w, name, from, to, who)
  if (!steps) return undefined
  const places = graph(w, name).places
  return steps.map(s => legOf(s, places))
}
