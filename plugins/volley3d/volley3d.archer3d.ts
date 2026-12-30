// volley3d's mod for archer3d (`addons/scenemanager`'s mods). A scene with `world.archer3d.mods: { loose: 'volley3d',
// rounds: 'volley3d' }` has archer3d's arrows be rounds of volley3d's ledger, flown, met and hurting as its rounds are.
//
// `loose(w)`, the server's, is archer3d's `Loose`: `flights`, the patterns of `world.volley3d.patterns`, and `fire`, one
// round of the pattern named, from `at` toward what the line covers: the first thing it meets within `range` metres of
// where it passes `at` (volley3d's own `shoot` asked, hurting nothing), so nothing behind the archer is aimed at, else
// its end there. The archer is passed through, and `[from, n]` names the round.
// What `more` gives is carried on the round's hurt beside its damage (`volley3d.rpg3d.ts`).
//
// `rounds(plugins)`, the page's, is every one of volley3d's rounds this page draws, `{ from, n, pos, way, gone, hit }`: the
// row that let it go and its count, where it is, the unit way it goes there, the metres from where it was let go, and
// whether it has met something. One that has
// ended having met nothing, or was shot down, is not among them.
import type { Plugins } from '#engine/browser.ts'
import type { W } from '#engine/engine.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'
import type { Loose } from '#plugins/archer3d/archer3d.sim.ts'
import type { Rounds } from '#plugins/archer3d/archer3d.plugin.ts'
import { fire, patternOf, velocity, type Entry, type Patterns, type Shoot } from './volley3d.sim.ts'
import type { Volley } from './volley3d.plugin.ts'

export function loose(w: W, more: Record<string, unknown> = {}): Loose {
  const file: Patterns = json(w, w.world.volley3d.patterns)
  return {
    flights: Object.keys(file.patterns),
    fire({ flight, at, line, range, from, n, damage }) {
      const { dir } = line
      const past = dir.reduce((sum, v, i) => sum + v * (at[i] - line.from[i]), 0)
      const start = line.from.map((v, i) => v + dir[i] * past)
      const met = mod<Shoot>(w.world, 'volley3d', 'shoot')?.(w, start, dir, range, { skip: [from] })
      const to = met ? met.point : start.map((v, i) => v + dir[i] * range)
      const way = to.map((v, i) => v - at[i]), far = math.hypot(way[0], way[1], way[2])
      fire(w, flight, at, far > 0 ? way.map(v => v / far) : dir, { from, n, skip: [from], hurt: { ...more, damage, by: from } })
    },
  }
}

export const rounds: Rounds = (plugins: Plugins) => {
  const { wire } = plugins
  const file: Patterns = json(wire, wire.scene.world!.volley3d.patterns)
  const live: Entry[] = wire.rows.find(r => r.kind === 'volley3d')?.data.live ?? []
  return (plugins.volley3d.volleys() as Volley[]).flatMap(({ key: [from, n], pos, hit }) => {
    const e = live.find(e => e.from === from && e.n === n)
    if (!e || e.age < 0 || hit?.what === 'intercepted') return []
    const p = patternOf(file, e.pattern)
    if (!hit && e.age >= p.life - 1e-9) return []
    const v = velocity(p, e.dir, hit ? hit.age : e.age), l = Math.hypot(v[0], v[1], v[2])
    return [{ from, n, pos, way: v.map(c => c / l), gone: Math.hypot(...pos.map((c, i) => c - e.at[i])), hit: !!hit }]
  })
}
