// terrain3d's mod for particle3d (`addons/scenemanager`'s mods), the page's. A scene with `world.particle3d.mods: {
// solids: ['terrain3d'] }` has every particle that bounces (a layer's `bounce`) bounce off the land: a spent case
// thrown from a gun skips across the ground where it lands, wherever the ground is, not on one flat floor.
//
// `solids(plugins)` hands particle3d, once a frame, where a line from a point along a unit way first reaches the
// land within so many metres, `{ t, normal }`, `t` metres along the way and the land's normal there over ± its
// analysis's `slopeStep` (the land as `terrain3d.hitscan3d.ts` meets a shot), or undefined where it stays over the
// land; a line starting under the land meets it at once. Before the field has loaded it meets nothing.
import type { Plugins } from '#engine/browser.ts'
import type { Meet } from '#plugins/particle3d/particle3d.plugin.ts'
import { json, pixels } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'
import { heightsOf, landOf, type Field } from './terrain3d.sim.ts'

const NONE: Meet = () => undefined

export function solids(plugins: Plugins): Meet {
  const name = plugins.wire.scene.world!.terrain3d.field
  if (!plugins.loader.ready(name)) return NONE
  const field = json(plugins.wire, name) as Field
  const maps = (field.heightmaps ?? []).map(h => h.map)
  if (!maps.every(m => plugins.loader.ready(m))) return NONE
  const land = landOf(field, heightsOf(field, m => pixels(plugins.wire, m)))
  const step = (field as { analysis: { slopeStep: number } }).analysis.slopeStep
  return (from, dir, far) => {
    const p = land.ray(from, dir, far)
    if (!p) return undefined
    return { t: math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]), normal: land.normal(p[0], p[2], step) }
  }
}
