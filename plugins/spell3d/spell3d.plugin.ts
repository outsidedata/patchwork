// spell3d, the page's half: every spell's beats played (`spell3d.sim.ts` says what a beat is). Each cue of a beat is a particle3d
// effect, thrown at its second for its seconds, and moved with its place every frame.
//
// A beat is played for whoever it is on, whatever they or the caster do, until its seconds are up. `gather` stops sooner when the
// cast is dropped, `travel` when it gets there, and `linger` as soon as the game says it is off them. Stopped, an effect throws no more
// and its particles live out their lives.
//
// Its mods, in `world.spell3d.mods`:
//   hand    `(plugins, row, bone)` → where a bone of a body is drawn, or undefined while the body is not (`motion3d.spell3d.ts`)
//   landed  `(plugins)` → `Landed`'s list, the bolts that have met something (`volley3d.spell3d.ts`)
//   ground  `(plugins)` → `{ height(x, z) }`, or undefined before there is any (`terrain3d.spell3d.ts`)
//   worn    `(plugins)` → `Worn`'s list, who has which spell on them now, the game's to say
//
// It is listed after what `hand` names and before particle3d, so a cue is drawn where its body is this frame.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import type { Effect } from '#plugins/particle3d/particle3d.plugin.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { spellOf, type Beat, type Cue, type Now } from './spell3d.sim.ts'

export type Landed = (plugins: Plugins) => { key: string; from: number; spell: string; at: number[]; way: number[] }[]
export type Hand = (plugins: Plugins, row: Row, bone: string) => number[] | undefined
export type Ground = (plugins: Plugins) => { height(x: number, z: number): number } | undefined
export type Worn = (plugins: Plugins) => { id: number; spell: string }[]

type Spot = { at: number[]; dir: number[]; floor: number }
// Who a beat is between: the rows of its caster and its target, how far along the path from one to the other it is, and the
// point a bolt met something.
type Cast = { caster?: number; target?: number; along?: number; point?: Spot }
// `held` is whether something holds it on, a cast, a flight or the game, or it plays its seconds out.
type Playing = { beat: Beat; cast: Cast; t: number; fx: (Effect | undefined)[]; held: boolean }

export function spell3d() {
  // Every beat being played, by a name of its own.
  const playing = new Map<string, Playing>()
  // How many each caster had sent off, and every reach and landing shown, as of the last frame.
  let gone = new Map<number, number>()
  let shown: Set<string> | undefined

  const asked = <F extends (...a: any[]) => any>(plugins: Plugins, name: string) => mod<F>(plugins.wire.scene.world!, 'spell3d', name)!

  function place(plugins: Plugins, id: number | undefined, name: string): Spot | undefined {
    const row = plugins.wire.rows.find(r => r.id === id)
    if (!row) return undefined
    const hand = (bone: string) => asked<Hand>(plugins, 'hand')(plugins, row, bone)
    const between = () => {
      const left = hand('LeftHand'), right = hand('RightHand')
      return left && right && left.map((v, i) => (v + right[i]) / 2)
    }
    const at = name === 'Feet' ? [...row.data.pos] : name === 'BetweenHands' ? between() : hand(name)
    return at && { at, dir: [Math.sin(row.data.yaw), 0, Math.cos(row.data.yaw)], floor: row.data.pos[1] }
  }
  // Where a cue is, by who its beat is on.
  const on: Record<Beat['on'], (plugins: Plugins, cast: Cast, cue: Cue) => Spot | undefined> = {
    caster: (plugins, { caster }, { at }) => place(plugins, caster, at),
    target: (plugins, { target }, { at }) => place(plugins, target, at),
    point: (_plugins, { point }) => point,
    path(plugins, { caster, target, along }, { from, to }) {
      const a = place(plugins, caster, from), b = place(plugins, target, to)
      if (!a || !b) return undefined
      const way = b.at.map((v, i) => v - a.at[i]), long = Math.hypot(...way)
      return { at: a.at.map((v, i) => v + way[i] * along!), dir: way.map(v => v / long), floor: b.floor }
    },
  }

  // A beat's cues thrown as their seconds come, and moved.
  function play(plugins: Plugins, { beat, cast, t, fx }: Playing) {
    beat.cues.forEach((cue, i) => {
      if (t < cue.start) return
      const spot = on[beat.on](plugins, cast, cue)
      if (!spot) return
      const life = beat.seconds === 'worn' ? Infinity : (cue.end ?? beat.seconds) - cue.start
      fx[i] ??= plugins.particle3d.emit(cue.effect, spot.at, { ...spot, life }) as Effect
      fx[i].at = spot.at
      fx[i].dir = spot.dir
    })
  }
  function stop(key: string) {
    for (const fx of playing.get(key)?.fx ?? []) if (fx) fx.life = Math.min(fx.life, fx.age)
    playing.delete(key)
  }

  return {
    afterTick(plugins: Plugins) {
      if (!plugins.particle3d.ready()) return
      const dt: number = plugins.wire.scene.prefabs.engine.dt
      const story = (spell: string) => spellOf(plugins.wire, spell).story
      const start = (key: string, beat: Beat | undefined, cast: Cast) => { if (beat) playing.set(key, { beat, cast, t: 0, fx: [], held: false }) }
      // The beats held on this frame. One held on before and not now is stopped.
      const held = new Set<string>()
      const hold = (key: string, beat: Beat | undefined, cast: Cast, t = playing.get(key)?.t ?? 0) => {
        if (!beat) return
        held.add(key)
        playing.set(key, { beat, cast, t, fx: playing.get(key)?.fx ?? [], held: true })
      }

      const now = new Set<string>(), counts = new Map<number, number>()
      const once = (key: string, begin: () => void) => {
        now.add(key)
        if (shown && !shown.has(key)) begin()
      }
      for (const { id, data } of plugins.wire.rows) {
        const s: Now | undefined = data.spell
        if (!s) continue
        counts.set(id, s.gone)
        if (s.name !== null) hold(`gather ${id} ${s.gone} ${s.name} ${s.clip}`, story(s.name).cast[s.clip!].gather, { caster: id }, s.t)
        if (s.gone > (gone.get(id) ?? s.gone)) start(`release ${id} ${s.gone}`, story(s.last!.name).cast[s.last!.clip].release, { caster: id })
        for (const { n, spell, to, left } of s.sent) {
          const travel = story(spell).travel!
          hold(`travel ${id} ${n}`, travel, { caster: id, target: to, along: 1 - left / (travel.seconds as number) })
        }
        for (const { n, spell, on } of s.reached) for (const target of on) once(`reached ${id} ${n} ${target}`, () => start(`arrive ${target} ${spell}`, story(spell).arrive, { caster: id, target }))
      }
      for (const { key, spell, at, way } of asked<Landed>(plugins, 'landed')(plugins))
        once(`landed ${key}`, () => start(`arrive ${key}`, story(spell).arrive, { point: { at, dir: way, floor: asked<Ground>(plugins, 'ground')(plugins)?.height(at[0], at[2]) ?? at[1] } }))
      gone = counts
      shown = now
      for (const { id, spell } of asked<Worn>(plugins, 'worn')(plugins))
        if (playing.has(`linger ${id} ${spell}`) || !playing.has(`arrive ${id} ${spell}`)) hold(`linger ${id} ${spell}`, story(spell).linger, { target: id })

      for (const [key, p] of playing) {
        if (p.held ? !held.has(key) : p.t >= (p.beat.seconds as number)) stop(key)
        else {
          play(plugins, p)
          p.t += dt
        }
      }
    },
    close() {
      for (const key of [...playing.keys()]) stop(key)
    },
  }
}
