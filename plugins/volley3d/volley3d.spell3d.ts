// volley3d's mod for spell3d (`addons/scenemanager`'s mods). A scene with `world.spell3d.mods: { behaviors: ['volley3d'], landed:
// 'volley3d' }` has spells delivered by the word `bolt`: a round of volley3d's ledger, flown, met and hurting as its rounds are.
//
// `bolt`, `{ flight, range, from }`: one round of the pattern `flight` of `world.volley3d.patterns`, let go from `from`, [right,
// up, ahead] metres of the way the caster faces, from its feet. Aimed at a point, it flies at it. Aimed along a line, it flies
// at the first thing the line meets within `range` metres of where it passes the bolt's start (volley3d's own `shoot` asked,
// hurting nothing), so nothing behind the caster is aimed at, else at the line's end there. Aimed at nothing, none is let go.
// The caster is passed through, and `[the caster's id, the count of its spells]` names the round.
//
// `landed(plugins)`, the page's, is every bolt in the ledger that has met something: `{ key, from, spell, at, way }`, its name, the row
// that cast it, the spell, where it met it and the unit way it flew.
import type { Plugins } from '#engine/browser.ts'
import type { W } from '#engine/engine.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import * as math from '#plugins/math/math.sim.ts'
import type { Delivery } from '#plugins/spell3d/spell3d.sim.ts'
import type { Landed } from '#plugins/spell3d/spell3d.plugin.ts'
import { fire, type Entry, type Shoot } from './volley3d.sim.ts'

// The point a line covers, as seen from `at`.
function covered(w: W, line: { from: number[]; dir: number[] }, at: number[], range: number, by: number): number[] {
  const { from, dir } = line
  const past = dir.reduce((sum, v, i) => sum + v * (at[i] - from[i]), 0)
  const start = from.map((v, i) => v + dir[i] * past)
  return mod<Shoot>(w.world, 'volley3d', 'shoot')?.(w, start, dir, range, { skip: [by] })?.point ?? start.map((v, i) => v + dir[i] * range)
}

const bolt: Delivery = (w, me, { flight, range, from }, { body, n, aim, struck }) => {
  const to = aim(range)
  if (!to) return
  const s = math.sin(body.yaw), c = math.cos(body.yaw), [right, up, ahead] = from
  const at = [body.pos[0] - c * right + s * ahead, body.pos[1] + up, body.pos[2] + s * right + c * ahead]
  const point = 'at' in to ? to.at : covered(w, to, at, range, me.id)
  fire(w, flight, at, point.map((v, i) => v - at[i]), { from: me.id, n, skip: [me.id], hurt: struck })
}

export const behaviors = (): Record<string, Delivery> => ({ bolt })

export const landed: Landed = (plugins: Plugins) => {
  const live: Entry[] = plugins.wire.rows.find(r => r.kind === 'volley3d')?.data.live ?? []
  return live.flatMap(e => {
    if (!e.hit || typeof e.hurt.spell !== 'string') return []
    const l = Math.hypot(...e.vel)
    return [{ key: `${e.from} ${e.n}`, from: e.from, spell: e.hurt.spell, at: e.hit.point, way: l > 0 ? e.vel.map(v => v / l) : e.dir }]
  })
}
