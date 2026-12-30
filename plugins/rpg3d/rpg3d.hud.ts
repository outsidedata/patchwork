// hud: a part of rpg3d (`rpg3d.sim.ts`), everything the gym draw over the game for the seat to read or press (core issue
// #67). It has no server half and no row: it draws the seat's own `player` row (`possessed`) and the rows round it, on
// core's ui plugin (`plugins.ui`), every frame it wants a thing shown. It has no numbers of its own: every place, size,
// colour and word is the `player` definition's `hud` entry, and the panels, keys and text styles (in the game's fonts,
// the catalogue's `Hills` and `Hills Bold`) are `world.ui`'s.
//   Its look is a clean, flat one: a panel is a dark fill with a 1px black edge and a faint line inside it (`box`); a
// window is a panel with a black title bar; every item, ability and effect is a square icon (`slot`), its picture the
// catalogue's ui texture `hud.icon.name` names (the game's icons, `assets/icons/`), drawn as soon as it has landed, and
// a line of its quality's colour inside its edge; text carries a black outline. Its pieces, each on the panel of its
// name:
//   classes    a screen while its row has no `class`: a card for each class of the classes file (`rpg3d.classes.ts`),
//              its name in its class colour, what it does, its stats and its abilities' icons, pressed to play as it
//              (the hero's `pickClass`); nothing else is drawn till then
//   you        its class's name, the seat's health and mana as bars with their numbers on them, and the icon of each
//              effect on it with a tag, with the seconds it has left
//   target     the row the seat targets: its name, its health as a bar, and the icon of each effect on it with a tag,
//              with the seconds it has left
//   gold       the gold it carries, beside a coin
//   tracker    each quest it has taken, with each objective's count, and "done" once it may be handed in
//   loot       what it has just been given (gold, items), for `loot.life` seconds after it was given
//   bars       its abilities' icons, each with its key, its cost, a sweep and the seconds over it while it cools, and a
//              blue wash while the seat lacks the mana for it; then its quick bar, each slot the icon of what is in
//              it, pressed to hold it, the one in its hands ringed in `lit`
//   world      over each talker and each living mob: its name (a mob's in `hostile`), a talker's title, a mob's health
//              bar once it is hurt or targeted, a "!" over one that has a quest for the seat and a "?" over one it
//              may hand one in to; the target's ring is hero's. A kind's entry of `hud.plates` is its name wherever the
//              hud says it, and its `over` lists the records of that kind (a row's `record`) all this is put over, `[]`
//              no one; an entry without `over` is put over the whole kind. And each fall of a row's health, and each
//              rise of the seat's own, as a number rising from it for `float.life` seconds.
//   boss       the name and health of a boss (a definition saying `boss`) while its fight is on (smartai's
//              `script.fighting`); and over any scripted row's head, on `world`, what it says (smartai's `said`)
//   talk       a window: who it talks to, what it is told and the choices, each pressed to choose it (talk's
//              `talking`)
//   bag        a menu the seat opens: every instance it carries as an icon grid, marked on the bar, worn or
//              enchanted, its gold; the one selected's card, with what it does and what may be done with it
//   character  a menu: what it has equipped, and each attribute's base, what its gear adds and the total
//   quests     a menu: each quest it has taken, and the selected one's text, objectives and reward
//   forge      a menu: every recipe it knows, its reagents against what it carries, and whether it is at the
//              recipe's focus; pressed to forge
//   shop, trainer, enchanter   screens the game puts up while its row's `serving` says so: a vendor's stock, the
//              bag's items to sell and the buyback; a trainer's recipes; an enchanter's enchants and the weapons
//              each may go on. `back` leaves them, the hero's `leave`
//   death      a screen while it is dead, its button the hero's `release`
// Whatever it does, it does through the hero's acts (`rpg3d.hero.ts`), sent with the player plugin.
// It shows things in its `tick`, so `shipped` is listed after `ui`.
import type * as PIXI from 'pixi.js'
import type { Row } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import { possessed } from '#addons/player/player.addon.ts'
import { def, json } from '#plugins/loader/loader.sim.ts'
import { fileOf as gasFile, granted, value } from './rpg3d.gas3d.ts'
import { definitionOf, fragment, type Entry } from './rpg3d.inventory.ts'
import { COMPLETE, INCOMPLETE, NONE, REWARDED, among, progress, questsOf, status } from './rpg3d.quests.ts'
import { listOf, stockOf, type Back } from './rpg3d.vendor.ts'
import { recipesOf, trainerOf } from './rpg3d.crafting.ts'
import { enchanterOf, enchantsOf } from './rpg3d.enchanting.ts'
import { where } from './rpg3d.sim.ts'
import { fact } from './rpg3d.facts.ts'
import { classOf, classesOf } from './rpg3d.classes.ts'

type At = [number, number]
type Floater = { id: number; at: number[]; text: string; style: string; born: number }
// A box's look: its fill, a 1px `edge` round it and a 1px `inner` line inside that, each left out when not given.
type Look = { fill: string; alpha?: number; edge?: string; inner?: string; innerAlpha?: number }
type Active = { effect: string; left: number | null }

// A line with each `{name}` filled in from `by`.
const fill = (line: string, by: Record<string, string | number>) => line.replace(/\{(\w+)\}/g, (_, k) => String(by[k]))
const num = (n: number) => String(Math.round(n * 10) / 10)

// The part of a `w` by `h` box from the angle `from` (degrees, 0 to the right, clockwise) round to a whole turn, the
// last `k` of the turn, as the points of a polygon from its middle out to its edge: a cooldown's sweep.
const sweep = (w: number, h: number, k: number, from: number, steps: number) => {
  const cx = w / 2, cy = h / 2, pts = [cx, cy]
  const a0 = (from * Math.PI) / 180 + 2 * Math.PI * (1 - k), a1 = (from * Math.PI) / 180 + 2 * Math.PI
  for (let i = 0; i <= steps; i++) {
    const t = a0 + ((a1 - a0) * i) / steps
    const dx = Math.cos(t), dy = Math.sin(t)
    const s = Math.min(dx ? cx / Math.abs(dx) : Infinity, dy ? cy / Math.abs(dy) : Infinity)
    pts.push(cx + dx * s, cy + dy * s)
  }
  return pts
}

export function hud() {
  const taps = new Map<string, () => void>()
  const healthOf = new Map<number, number>()
  let floaters: Floater[] = []
  let made = 0
  let seen: { gold: number; ids: Set<number> } | undefined
  let loot: { text: string; born: number } | undefined
  let picked: number | null = null
  let quest: string | null = null
  let weapon: number | null = null
  let enchanting: string | null = null

  return {
    tick(plugins: Plugins) {
      const { ui, wire } = plugins
      const me = possessed(wire.rows)
      if (!me || !me.data.inventory) return
      const P = ui.PIXI as typeof PIXI
      const h = def(wire, me.kind).hud
      const now = performance.now() / 1000
      const send = plugins.player as Record<string, (...a: any[]) => void>

      const place = <T extends PIXI.Container>(c: T, p: At): T => { c.position.set(p[0], p[1]); return c }
      const text = (panel: string, key: string, style: string, p: At, words: string, colour?: string) => {
        const t = place(ui.show(panel, key, () => new P.Text({ text: '', style: ui.style(style) })), p)
        t.text = words
        if (colour) t.style.fill = colour
        return t
      }
      // a box drawn in its look, each line on whole pixels
      const paint = (g: PIXI.Graphics, size: At, look: Look) => {
        const [w, hh] = size
        g.clear().rect(0, 0, w, hh).fill({ color: look.fill, alpha: look.alpha ?? 1 })
        if (look.edge) g.rect(0.5, 0.5, w - 1, hh - 1).stroke({ color: look.edge, width: 1 })
        if (look.inner) g.rect(1.5, 1.5, w - 3, hh - 3).stroke({ color: look.inner, alpha: look.innerAlpha ?? 1, width: 1 })
        return g
      }
      const box = (panel: string, key: string, p: At, size: At, look: Look) =>
        paint(place(ui.show(panel, key, () => new P.Graphics()), p), size, look)
      // a line `width` pixels thick just inside a box's edge
      const ring = (panel: string, key: string, p: At, size: At, colour: string, width: number) => {
        const g = place(ui.show(panel, key, () => new P.Graphics()), p)
        g.clear().rect(1 + width / 2, 1 + width / 2, size[0] - 2 - width, size[1] - 2 - width).stroke({ color: colour, width })
        return g
      }
      const bar = (panel: string, key: string, style: string, p: At, k: number, colour: string) => {
        place(ui.show(panel, key, () => ui.bar(ui.style(style))), p).set(Math.max(0, Math.min(1, k)), { color: colour })
      }
      // a button with a 1px black edge round it
      const button = (panel: string, key: string, style: string, label: string, p: At, tap: () => void) => {
        const id = `${panel}/${key}`
        taps.set(id, tap)
        const s = ui.style(style)
        box(panel, `${key}.edge`, [p[0] - 1, p[1] - 1], [s.size[0] + 2, s.size[1] + 2], { fill: h.colours.edge })
        return place(ui.show(panel, key, () => ui.button({ ...s, label }).on('pointertap', () => taps.get(id)?.())), p)
      }
      // a box the pointer hits, drawn each frame
      const hit = (panel: string, key: string, p: At, size: At, look: Look, tap: () => void) => {
        const id = `${panel}/${key}`
        taps.set(id, tap)
        const g = place(ui.show(panel, key, () => {
          const n = new P.Graphics()
          n.eventMode = 'static'
          n.cursor = 'pointer'
          n.on('pointertap', () => taps.get(id)?.())
          return n
        }), p)
        return paint(g, size, look)
      }
      // an icon: the slot, the picture of `name` once it has landed, and a line of `colour` inside its edge; pressed
      // when given a `tap`
      const slot = (panel: string, key: string, p: At, size: At, name: string | null, colour: string, tap?: () => void) => {
        if (tap) hit(panel, key, p, size, h.slot, tap)
        else box(panel, key, p, size, h.slot)
        const texture = name === null ? undefined : plugins.loader.get(fill(h.icon.name, { name }))
        if (texture) {
          const s = place(ui.show(panel, `${key}.icon`, () => { const n = new P.Sprite(texture); n.eventMode = 'none'; return n }), [p[0] + h.icon.inset, p[1] + h.icon.inset])
          s.texture = texture
          s.setSize(size[0] - 2 * h.icon.inset, size[1] - 2 * h.icon.inset)
        }
        ring(panel, `${key}.ring`, p, size, colour, h.icon.ring)
      }
      // a coin, its middle at `p`
      const coin = (panel: string, key: string, p: At) => {
        const g = place(ui.show(panel, key, () => new P.Graphics()), p)
        const c = h.coin
        g.clear().circle(0, 0, c.r).fill({ color: c.fill }).stroke({ color: c.edge, width: 1 })
        g.circle(-c.r / 3, -c.r / 3, c.r / 3).fill({ color: c.shine })
      }
      // a sum of gold whose right end, its coin, is at `p`
      const gold = (panel: string, key: string, p: At, n: number, colour?: string) => {
        coin(panel, `${key}.coin`, [p[0] - h.coin.r, p[1] + h.coin.y])
        text(panel, key, 'gold', [p[0] - 2 * h.coin.r - h.coin.gap, p[1]], String(n), colour).anchor.set(1, 0)
      }

      // No class yet: the screen to pick one, and nothing else.
      if (me.data.class === null) {
        const c = h.classPick
        text('classes', 'title', 'banner', c.title, h.words.pickClass).anchor.set(0.5, 0)
        Object.entries(classesOf(wire)).forEach(([id, k], i) => {
          const x = c.first[0] + i * c.step, y = c.first[1]
          box('classes', `${id}.back`, [x, y], c.size, h.window)
          text('classes', `${id}.name`, 'banner', [x + c.pad, y + c.pad], k.name, h.classColours[id])
          const about = text('classes', `${id}.about`, 'line', [x + c.pad, y + c.about], k.about)
          about.style.wordWrap = true
          about.style.wordWrapWidth = c.size[0] - 2 * c.pad
          text('classes', `${id}.stats`, 'small', [x + c.pad, y + c.stats], Object.entries(k.attributes).filter(([a]) => c.shown.includes(a)).map(([a, n]) => `${h.attributes[a]} ${n}`).join(h.words.join))
          k.abilities.forEach((a: string, j: number) => slot('classes', `${id}.${a}`, [x + c.pad + j * c.abilityStep, y + c.abilities], c.ability, a, h.slot.inner))
          button('classes', `${id}.pick`, 'wide', fill(h.words.playAs, { name: k.name }), [x + c.pad, y + c.button], () => send.pickClass(id))
        })
        return
      }
      if (!me.data.gas) return
      const gas = gasFile(wire)
      const items = (id: string) => definitionOf(wire, id)
      const quality = (id: string) => h.quality[fragment(wire, id, 'quality')?.grade ?? 'common']
      const entries = me.data.inventory.entries as Entry[]
      const equipped = me.data.equipment as { definition: string; instance: number }[]
      const bar1 = me.data.quickbar as { slots: (number | null)[]; active: number }
      const goldOf = entries.filter(e => e.instance.definition === 'gold').reduce((n, e) => n + e.count, 0)
      const carried = entries.filter(e => e.instance.definition !== 'gold')
      const isWorn = (id: number) => equipped.some(e => e.instance === id) && !bar1.slots.includes(id)
      const said = (m: { attribute: string; add?: number; multiply?: number }) =>
        fill(m.add !== undefined ? h.words.add : h.words.multiply, { sign: (m.add ?? 0) < 0 ? '' : '+', n: num(m.add ?? m.multiply ?? 0), attribute: h.attributes[m.attribute] ?? m.attribute })
      const equipFile = json(wire, wire.scene.world!.rpg3d.equipment).equipment as Record<string, { abilitySets: string[] }>
      const setSays = (set: string) => (gas.abilitySets[set].effects ?? []).flatMap(e => (gas.effects[e].modifiers ?? []).map(said))
      const wornSays = (id: string) => {
        const e = fragment(wire, id, 'equippable')
        return e ? equipFile[e.equipment].abilitySets.flatMap(setSays) : []
      }
      // the health bar's colour: `healthLow` once it is at or under `low` of the most
      const healthColour = (k: number) => (k <= h.colours.low ? h.colours.healthLow : h.colours.health)
      // each effect on a row with a tag, as an icon of its first tag and the seconds it has left, in a row from `p`
      const auras = (panel: string, row: Row, p: At) => {
        const a = h.auras
        const on = (row.data.gas.active as Active[]).filter(e => !e.effect.startsWith('#') && gas.effects[e.effect].tags?.length)
        on.forEach((e, i) => {
          const tag = gas.effects[e.effect].tags![0]
          const at: At = [p[0] + i * a.step, p[1]]
          slot(panel, `aura.${i}`, at, a.size, tag, h.slot.inner)
          if (e.left !== null) text(panel, `aura.${i}.left`, 'tag', [at[0] + a.left[0], at[1] + a.left[1]], num(e.left)).anchor.set(0.5, 1)
        })
      }

      // you
      const hp = value(wire, me, 'health'), hpMax = value(wire, me, 'maxHealth')
      const mp = value(wire, me, 'mana'), mpMax = value(wire, me, 'maxMana')
      const u = h.unit
      box('you', 'back', [0, 0], u.size, h.panel)
      text('you', 'name', 'name', u.name, classOf(wire, me.data.class).name, h.classColours[me.data.class])
      bar('you', 'health', 'health', u.health, hp / hpMax, healthColour(hp / hpMax))
      text('you', 'healthN', 'barnumber', u.healthN, fill(h.words.of, { n: num(hp), most: num(hpMax) })).anchor.set(0.5)
      bar('you', 'mana', 'mana', u.mana, mp / mpMax, h.colours.mana)
      text('you', 'manaN', 'barsmall', u.manaN, fill(h.words.of, { n: num(mp), most: num(mpMax) })).anchor.set(0.5)
      auras('you', me, u.auras)

      // the target
      const target = me.data.target === null ? undefined : wire.rows.find(r => r.id === me.data.target)
      if (target?.data.gas) {
        const th = value(wire, target, 'health'), tm = value(wire, target, 'maxHealth')
        box('target', 'back', [0, 0], u.size, h.panel)
        text('target', 'name', 'name', u.name, h.plates[target.kind]?.name ?? target.kind, h.colours.hostile)
        text('target', 'pct', 'small', u.pct, fill(h.words.percent, { n: Math.round((100 * th) / tm) })).anchor.set(1, 0)
        bar('target', 'bar', 'health', u.health, th / tm, healthColour(th / tm))
        text('target', 'health', 'barnumber', u.healthN, fill(h.words.of, { n: num(th), most: num(tm) })).anchor.set(0.5)
        auras('target', target, u.targetAuras)
      }

      // gold
      gold('gold', 'n', h.gold.n, goldOf)

      // the quest tracker
      const taken = Object.entries(questsOf(wire)).filter(([id]) => [INCOMPLETE, COMPLETE].includes(status(me, id)))
      taken.forEach(([id, q], i) => {
        const y = i * h.tracker.step
        text('tracker', `${id}.title`, 'trackTitle', [h.tracker.x, y], q.title).anchor.set(1, 0)
        const done = status(me, id) === COMPLETE
        const line = done ? h.words.handIn : progress(wire, me, id).map(p => fill(h.words.objective, { what: h.plates[p.what]?.name ?? items(p.what).name, has: p.has, count: p.count })).join(h.words.join)
        text('tracker', `${id}.line`, 'trackLine', [h.tracker.x, y + h.tracker.line], fill(h.words.trackLine, { line }), done ? h.colours.enough : undefined).anchor.set(1, 0)
      })

      // what was just given
      const ids = new Set(carried.map(e => e.instance.id))
      if (seen) {
        const got = carried.filter(e => !seen!.ids.has(e.instance.id)).map(e => fill(h.words.lootItem, { name: items(e.instance.definition).name, count: e.count }))
        const coins = goldOf - seen.gold
        if (coins > 0) got.unshift(fill(h.words.lootGold, { n: coins }))
        if (got.length) loot = { text: got.join(h.words.join), born: now }
      }
      seen = { gold: goldOf, ids }
      if (loot && now - loot.born < h.loot.life) text('loot', 'line', 'loot', h.loot.at, loot.text).anchor.set(0.5, 0)

      // abilities and the quick bar
      const b = h.bars
      const abilities = [...classOf(wire, me.data.class).abilities, ...granted(me)]
      const quickX = b.pad[0] + abilities.length * b.step + b.gap
      box('bars', 'back', [0, 0], [quickX + bar1.slots.length * b.step - b.step + b.size[0] + b.pad[0], b.size[1] + 2 * b.pad[1]], h.panel)
      const keyOf = (press: string) => (def(wire, me.kind).keys.motions[press] ?? []).find((k: string) => !k.startsWith('Pad') && !k.startsWith('Mouse'))?.toUpperCase() ?? ''
      abilities.forEach((name, i) => {
        const a = gas.abilities[name]
        const at: At = [b.pad[0] + i * b.step, b.pad[1]]
        slot('bars', name, at, b.size, name, h.slot.inner)
        const cost = Object.entries(a.cost ?? {})[0] as [string, number] | undefined
        if (cost && value(wire, me, cost[0]) < cost[1]) box('bars', `${name}.short`, [at[0] + 1, at[1] + 1], [b.size[0] - 2, b.size[1] - 2], h.short)
        const cd = (me.data.gas.active as Active[]).find(e => e.effect === `#cooldown.${name}`)
        if (cd?.left && a.cooldown) {
          const g = place(ui.show('bars', `${name}.cd`, () => new P.Graphics()), [at[0] + 1, at[1] + 1])
          g.clear().poly(sweep(b.size[0] - 2, b.size[1] - 2, Math.min(1, cd.left / a.cooldown), h.cooldown.from, h.cooldown.steps)).fill({ color: h.cooldown.fill, alpha: h.cooldown.alpha })
          text('bars', `${name}.cdN`, 'cooldown', [at[0] + b.size[0] / 2, at[1] + b.size[1] / 2], num(cd.left)).anchor.set(0.5)
        }
        text('bars', `${name}.key`, 'key', [at[0] + b.key[0], at[1] + b.key[1]], a.press ? keyOf(a.press) : '').anchor.set(1, 0)
        if (cost) text('bars', `${name}.cost`, 'cost', [at[0] + b.cost[0], at[1] + b.cost[1]], String(cost[1])).anchor.set(0, 1)
      })
      bar1.slots.forEach((id, i) => {
        const at: At = [quickX + i * b.step, b.pad[1]]
        const e = id === null ? undefined : entries.find(n => n.instance.id === id)
        const held = i === bar1.active
        slot('bars', `quick.${i}`, at, b.size, e ? e.instance.definition : null, e ? quality(e.instance.definition) : h.slot.inner, () => send.hold(held ? -1 : i))
        if (held) ring('bars', `quick.${i}.held`, at, b.size, h.colours.lit, b.held)
        text('bars', `quick.${i}.n`, 'key', [at[0] + b.key[0], at[1] + b.key[1]], String(i + 1), e ? undefined : h.colours.dim).anchor.set(1, 0)
      })

      // over the world
      const kinds = Object.keys(h.plates)
      for (const r of wire.rows) {
        if (!kinds.includes(r.kind) || r.data.dead) continue
        const p = h.plates[r.kind]
        if (p.over && !p.over.includes(r.data.record)) continue
        const at = [r.data.pos[0], r.data.pos[1] + p.up, r.data.pos[2]]
        const hostile = !!r.data.gas
        const name = ui.show('world', `${r.id}.name`, () => new P.Text({ text: '', style: ui.style('plate') }))
        name.text = p.name
        name.style.fill = hostile ? h.colours.hostile : h.colours.friendly
        name.anchor.set(0.5, 1)
        ui.pin(name, at)
        if (p.title) {
          const t = ui.show('world', `${r.id}.title`, () => new P.Text({ text: '', style: ui.style('plateTitle') }))
          t.text = p.title
          t.anchor.set(0.5, 0)
          ui.pin(t, at)
        }
        if (hostile) {
          const k = value(wire, r, 'health') / value(wire, r, 'maxHealth')
          if (k < 1 || r.id === me.data.target) {
            const bb = ui.show('world', `${r.id}.bar`, () => ui.bar(ui.style('plateHealth')))
            bb.set(k, { color: healthColour(k) })
            bb.pivot.set(h.plateBar[0], h.plateBar[1])
            ui.pin(bb, at)
          }
        } else {
          const mark = markOf(r)
          if (mark) {
            const m = ui.show('world', `${r.id}.mark`, () => new P.Text({ text: '', style: ui.style('mark') }))
            m.text = mark
            m.anchor.set(0.5, 1)
            m.pivot.set(0, h.markUp)
            ui.pin(m, at)
          }
        }
      }
      function markOf(r: Row): string | undefined {
        for (const [id, q] of Object.entries(questsOf(wire))) {
          if (among(q.enders, r) && status(me!, id) === COMPLETE) return h.words.handInMark
          if (among(q.starters, r) && status(me!, id) === NONE && (q.prev === null || status(me!, q.prev) === REWARDED)) return h.words.questMark
        }
        return undefined
      }

      // what a scripted row says, over its head (smartai's `said`), and the bar of a boss in its fight
      for (const r of wire.rows) {
        if (!r.data.script) continue
        if (r.data.said) {
          const s = ui.show('world', `${r.id}.said`, () => new P.Text({ text: '', style: ui.style('say') }))
          s.text = r.data.said.line
          s.anchor.set(0.5, 1)
          s.pivot.set(0, h.sayUp)
          ui.pin(s, [r.data.pos[0], r.data.pos[1] + (h.plates[r.kind]?.up ?? 0), r.data.pos[2]])
        }
        if (def(wire, r.kind).boss && r.data.script.fighting && !r.data.dead) {
          const o = h.boss
          const k = value(wire, r, 'health') / value(wire, r, 'maxHealth')
          box('boss', 'back', [0, 0], o.size, h.panel)
          text('boss', 'name', 'name', o.name, h.plates[r.kind]?.name ?? r.kind, h.colours.hostile).anchor.set(0.5, 0)
          bar('boss', 'bar', 'bossHealth', o.bar, k, healthColour(k))
          text('boss', 'pct', 'barnumber', o.pct, fill(h.words.percent, { n: Math.round(100 * k) })).anchor.set(0.5)
        }
      }

      // health falling and rising, as numbers
      for (const r of wire.rows) {
        if (!r.data.gas) continue
        const now1 = value(wire, r, 'health')
        const was = healthOf.get(r.id)
        healthOf.set(r.id, now1)
        if (was === undefined || was === now1) continue
        const at = [r.data.pos[0], r.data.pos[1] + h.float.up, r.data.pos[2]]
        if (now1 < was) floaters.push({ id: made++, at, text: r.id === me.id ? fill(h.words.hurt, { n: num(was - now1) }) : num(was - now1), style: r.id === me.id ? 'hurtSelf' : 'hurt', born: now })
        else if (r.id === me.id) floaters.push({ id: made++, at, text: fill(h.words.heal, { n: num(now1 - was) }), style: 'heal', born: now })
      }
      floaters = floaters.filter(f => now - f.born < h.float.life)
      for (const f of floaters) {
        const t = ui.show('world', `float.${f.id}`, () => new P.Text({ text: '', style: ui.style(f.style) }))
        t.text = f.text
        t.anchor.set(0.5, 1)
        t.pivot.set(0, (now - f.born) * h.float.rise)
        ui.pin(t, f.at)
      }

      // a window's frame: the panel, its title bar, its title and what is written at the bar's right
      const frame = (panel: string, size: At, title: string, hint: string, colour?: string) => {
        box(panel, 'back', [0, 0], size, h.window)
        box(panel, 'bar', [1, 1], [size[0] - 2, h.frame.bar], h.titleBar)
        text(panel, 'title', 'title', h.frame.title, title, colour)
        if (hint) text(panel, 'hint', 'small', [size[0] - h.frame.hint[0], h.frame.hint[1]], hint).anchor.set(1, 0)
      }
      // a row of a list: a faint band, or the picked one's, with its mark down its left
      const band = (panel: string, key: string, p: At, size: At, on: boolean, tap?: () => void) => {
        const look = on ? h.picked : h.row
        if (tap) hit(panel, key, p, size, look, tap)
        else box(panel, key, p, size, look)
        if (on) box(panel, `${key}.mark`, p, [h.picked.mark, size[1]], { fill: h.colours.lit })
      }

      // the talk box
      const talking = me.data.talking as { with: number; line: string; choices: { say: string }[] } | null
      if (talking) {
        const tk = h.talk
        const speaker = wire.rows.find(r => r.id === talking.with)
        frame('talk', tk.size, speaker ? h.plates[speaker.kind]?.name ?? speaker.kind : '', h.words.talkLeave, h.colours.friendly)
        const line = text('talk', 'line', 'line', tk.line, talking.line)
        line.style.wordWrap = true
        line.style.wordWrapWidth = tk.wrap
        talking.choices.forEach((c, i) => {
          const at: At = [tk.choices[0], tk.choices[1] + i * tk.choiceStep]
          band('talk', `choice.${i}`, at, tk.choiceSize, false, () => send.choose(i))
          text('talk', `choice.${i}.n`, 'key', [at[0] + tk.choiceN[0], at[1] + tk.choiceN[1]], String(i + 1), h.colours.lit)
          text('talk', `choice.${i}.say`, 'body', [at[0] + tk.choiceSay[0], at[1] + tk.choiceSay[1]], c.say)
        })
      }

      // the service open, drawn by its word's entry of the services table: talk's `vendor`, `trainer` and `enchanter`
      // actions each open one; a service no entry draws throws, naming it
      const services: Record<string, { sells: boolean; draw: (who: string, server: Row, purse: (panel: string, size: At) => void) => void }> = {
        vendor: { sells: true, draw: (who, server, purse) => vendor(who, server, purse) },
        trainer: { sells: false, draw: (who, server, purse) => trainer(who, server, purse) },
        enchanter: { sells: false, draw: (who, server, purse) => enchanter(who, server, purse) },
      }
      function serviceOf(what: string) {
        const got = services[what]
        if (!got) throw new Error(`rpg3d's hud has no service ${what}: talk opens vendor, trainer or enchanter`)
        return got
      }
      // whether the service open buys what is carried: its entry of the services table
      const sells = !!me.data.serving && serviceOf(me.data.serving.what).sells

      // the bag
      if (ui.opened('bag')) {
        const g = h.bag
        frame('bag', g.size, h.words.bag, h.words.bagKey)
        for (let i = 0; i < g.columns * g.rows; i++) {
          const p: At = [g.grid[0] + (i % g.columns) * g.step, g.grid[1] + Math.floor(i / g.columns) * g.step]
          const e = carried[i]
          if (!e) { box('bag', `empty.${i}`, p, g.cell, h.empty); continue }
          const id = e.instance.id
          const d = e.instance.definition
          slot('bag', `${id}.slot`, p, g.cell, d, quality(d), () => { picked = id })
          if (id === picked) ring('bag', `${id}.picked`, p, g.cell, h.colours.picked, g.picked)
          if (e.count > 1) text('bag', `${id}.count`, 'count', [p[0] + g.countAt[0], p[1] + g.countAt[1]], String(e.count)).anchor.set(1, 1)
          const onBar = bar1.slots.indexOf(id)
          if (onBar >= 0) text('bag', `${id}.bar`, 'key', [p[0] + g.markAt[0], p[1] + g.markAt[1]], String(onBar + 1), h.colours.lit)
          else if (isWorn(id)) text('bag', `${id}.worn`, 'key', [p[0] + g.markAt[0], p[1] + g.markAt[1]], h.words.wornMark, h.colours.worn)
          if (e.instance.enchant) text('bag', `${id}.enchant`, 'key', [p[0] + g.enchantAt[0], p[1] + g.enchantAt[1]], h.words.enchantMark, h.colours.enchant).anchor.set(1, 0)
        }
        text('bag', 'goldH', 'heading', g.goldH, h.words.goldHeading)
        gold('bag', 'gold', g.gold, goldOf)
        const e = carried.find(n => n.instance.id === picked)
        if (e) {
          const c = g.card
          const d = e.instance.definition
          const id = e.instance.id
          box('bag', 'card', c.at, c.size, h.panel)
          slot('bag', 'card.icon', [c.at[0] + c.icon[0], c.at[1] + c.icon[1]], c.iconSize, d, quality(d))
          text('bag', 'card.name', 'name', [c.at[0] + c.name[0], c.at[1] + c.name[1]], items(d).name, quality(d))
          const grade = fragment(wire, d, 'quality')?.grade
          const cls = fragment(wire, d, 'equippable')?.class
          text('bag', 'card.kind', 'small', [c.at[0] + c.kind[0], c.at[1] + c.kind[1]], [grade && h.grades[grade], cls && h.classes[cls]].filter(Boolean).join(h.words.dot))
          const lines = [...wornSays(d).map(s => fill(h.words.equipped, { what: s })), ...(e.instance.enchant ? setSays(e.instance.enchant.abilitySet).map(s => fill(h.words.enchanted, { name: enchantsOf(wire)[e.instance.enchant!.name].name, what: s })) : [])]
          lines.forEach((l, i) => text('bag', `card.line.${i}`, 'body', [c.at[0] + c.pad, c.at[1] + c.lines + i * c.lineStep], l, e.instance.enchant && i >= wornSays(d).length ? h.colours.enchant : h.colours.worn))
          const price = fragment(wire, d, 'price')
          if (price) {
            text('bag', 'card.priceH', 'small', [c.at[0] + c.pad, c.at[1] + c.price], h.words.sellsFor)
            gold('bag', 'card.price', [c.at[0] + c.size[0] - c.pad, c.at[1] + c.price], price.sell * e.count)
          }
          const acts: [string, () => void][] = []
          const onBar = bar1.slots.indexOf(id)
          if (fragment(wire, d, 'equippable')) {
            if (onBar >= 0) acts.push([h.words.offBar, () => send.unslot(onBar)])
            else if (!equipped.some(q => q.instance === id) && bar1.slots.includes(null)) acts.push([h.words.onBar, () => send.slot(bar1.slots.indexOf(null), id)])
            if (isWorn(id)) acts.push([h.words.takeOff, () => send.takeOff(id)])
            else if (onBar < 0) acts.push([h.words.wear, () => send.wear(id)])
          }
          if (sells && price && onBar < 0 && !equipped.some(q => q.instance === id)) acts.push([h.words.sell, () => { send.sell(id); picked = null }])
          acts.push([h.words.drop, () => { send.drop(id); picked = null }])
          acts.forEach(([label, tap], i) => button('bag', `card.act.${label}`, 'button', label, [c.at[0] + c.pad + (i % 2) * c.actStep[0], c.at[1] + c.acts + Math.floor(i / 2) * c.actStep[1]], tap))
        }
      }

      // the character sheet
      if (ui.opened('character')) {
        const c = h.character
        frame('character', c.size, h.words.character, h.words.characterKey, h.classColours[me.data.class])
        text('character', 'equippedH', 'heading', c.equipped, h.words.equippedHeading)
        equipped.forEach((q, i) => {
          const e = entries.find(n => n.instance.id === q.instance)
          if (!e) return
          const y = c.equipped[1] + c.firstRow + i * c.rowStep
          const d = e.instance.definition
          band('character', `${q.instance}.back`, [c.equipped[0], y], c.rowSize, false)
          slot('character', `${q.instance}.icon`, [c.equipped[0] + c.icon[0], y + c.icon[1]], c.iconSize, d, quality(d))
          text('character', `${q.instance}.name`, 'body', [c.equipped[0] + c.name[0], y + c.name[1]], items(d).name, quality(d))
          const onBar = bar1.slots.indexOf(q.instance)
          text('character', `${q.instance}.where`, 'small', [c.equipped[0] + c.name[0], y + c.whereY], onBar >= 0 ? fill(h.words.inHands, { slot: onBar + 1 }) : fill(h.words.wornIn, { class: h.classes[fragment(wire, d, 'equippable').class] }))
          if (onBar < 0) button('character', `${q.instance}.off`, 'button', h.words.takeOff, [c.equipped[0] + c.offX, y + c.offY], () => send.takeOff(q.instance))
        })
        text('character', 'attrH', 'heading', c.attributes, h.words.attributesHeading)
        h.columns.forEach((col: string, i: number) => text('character', `col.${i}`, 'heading', [c.attributes[0] + c.cols[i], c.attributes[1] + c.firstRow], col, h.colours.dim).anchor.set(i === 0 ? 0 : 1, 0))
        Object.keys(h.attributes).forEach((a, i) => {
          const y = c.attributes[1] + c.firstRow + (i + 1) * c.attrStep
          const base = me.data.gas.base[a] ?? 0
          const total = value(wire, me, a)
          band('character', `${a}.back`, [c.attributes[0] - c.bandPad, y - c.bandUp], [c.attrWidth, c.attrStep - 2], false)
          text('character', `${a}.name`, 'body', [c.attributes[0] + c.cols[0], y], h.attributes[a])
          text('character', `${a}.base`, 'body', [c.attributes[0] + c.cols[1], y], num(base)).anchor.set(1, 0)
          text('character', `${a}.gear`, 'body', [c.attributes[0] + c.cols[2], y], total === base ? '' : fill(h.words.gear, { n: num(total - base) }), h.colours.worn).anchor.set(1, 0)
          text('character', `${a}.total`, 'body', [c.attributes[0] + c.cols[3], y], num(total)).anchor.set(1, 0)
        })
      }

      // the quest log
      if (ui.opened('quests')) {
        const q = h.quests
        frame('quests', q.size, h.words.quests, h.words.questsKey)
        if (quest === null || !taken.some(([id]) => id === quest)) quest = taken[0]?.[0] ?? null
        taken.forEach(([id, t], i) => {
          const at: At = [q.list[0], q.list[1] + i * q.listStep]
          band('quests', `${id}.pick`, at, q.listSize, id === quest, () => { quest = id })
          text('quests', `${id}.name`, 'body', [at[0] + q.pad[0], at[1] + q.pad[1]], t.title, id === quest ? h.colours.lit : undefined)
        })
        if (!taken.length) text('quests', 'none', 'small', q.list, h.words.noQuests)
        const t = quest === null ? undefined : questsOf(wire)[quest]
        if (t && quest !== null) {
          text('quests', 'q.title', 'title', q.title, t.title)
          const d = text('quests', 'q.details', 'line', q.details, t.details)
          d.style.wordWrap = true
          d.style.wordWrapWidth = q.wrap
          text('quests', 'q.todoH', 'heading', q.todo, h.words.todoHeading)
          const o = text('quests', 'q.objectives', 'body', [q.todo[0], q.todo[1] + q.lineStep], t.objectives)
          o.style.wordWrap = true
          o.style.wordWrapWidth = q.wrap
          progress(wire, me, quest).forEach((p, i) => {
            const y = q.todo[1] + q.progressY + i * q.lineStep
            bar('quests', `p.${i}`, 'progress', [q.todo[0], y], p.has / p.count, p.has >= p.count ? h.colours.enough : h.colours.lit)
            text('quests', `p.${i}.n`, 'small', [q.todo[0] + q.countX, y - q.countUp], fill(h.words.objective, { what: h.plates[p.what]?.name ?? items(p.what).name, has: p.has, count: p.count }))
          })
          text('quests', 'q.rewardH', 'heading', q.reward, h.words.rewardHeading)
          t.rewards.forEach((r, i) => {
            const at: At = [q.reward[0] + i * q.rewardStep, q.reward[1] + q.rewardY]
            slot('quests', `q.reward.${i}`, at, q.rewardSize, r.item, quality(r.item))
            if (r.count > 1) text('quests', `q.reward.${i}.n`, 'count', [at[0] + q.rewardSize[0] - 2, at[1] + q.rewardSize[1] - 1], String(r.count)).anchor.set(1, 1)
          })
          if (t.gold) gold('quests', 'q.gold', [q.reward[0] + t.rewards.length * q.rewardStep + q.goldX, q.reward[1] + q.rewardY + q.goldY], t.gold)
          if (status(me, quest) === COMPLETE) text('quests', 'q.handIn', 'small', [q.reward[0], q.reward[1] + q.handInY], fill(h.words.handInTo, { who: t.enders.map(e => h.plates[e.class]?.name ?? e.class).join(h.words.join) }), h.colours.enough)
        }
      }

      // the forge
      if (ui.opened('forge')) {
        const f = h.forge
        frame('forge', f.size, h.words.forge, h.words.forgeKey)
        const known = Object.entries(recipesOf(wire)).filter(([id]) => fact(me, `recipe.${id}`))
        if (!known.length) text('forge', 'none', 'small', f.first, h.words.noRecipes)
        known.forEach(([id, r], i) => {
          const y = f.first[1] + i * f.step
          band('forge', `${id}.back`, [f.first[0], y], f.rowSize, false)
          slot('forge', `${id}.icon`, [f.first[0] + f.icon[0], y + f.icon[1]], f.iconSize, r.creates.item, quality(r.creates.item))
          text('forge', `${id}.name`, 'body', [f.first[0] + f.name[0], y + f.name[1]], r.name, quality(r.creates.item))
          r.reagents.forEach((g, j) => {
            const has = entries.filter(e => e.instance.definition === g.item).reduce((n, e) => n + e.count, 0)
            text('forge', `${id}.${g.item}`, 'small', [f.first[0] + f.name[0], y + f.reagents + j * f.reagentStep], fill(h.words.reagent, { name: items(g.item).name, has, count: g.count }), has >= g.count ? h.colours.enough : h.colours.short)
          })
          const at = r.focus ? where(wire, r.focus.at).at : undefined
          const near = !at || Math.hypot(me.data.pos[0] - at[0], me.data.pos[2] - at[2]) <= r.focus!.reach
          text('forge', `${id}.focus`, 'small', [f.first[0] + f.name[0], y + f.focusY], near ? h.words.atFocus : h.words.notAtFocus, near ? h.colours.enough : h.colours.short)
          button('forge', `${id}.make`, 'button', h.words.forgeIt, [f.first[0] + f.makeX, y + f.makeY], () => send.craft(id))
        })
      }

      const serving = me.data.serving as { what: string; with: number } | null
      const server = serving ? wire.rows.find(r => r.id === serving.with) : undefined
      if (serving && server) {
        const who = h.plates[server.kind]?.name ?? server.kind
        // the gold the seat carries, at the right of a window's title bar
        const purse = (panel: string, size: At) => gold(panel, 'purse', [size[0] - h.frame.hint[0], h.frame.hint[1]], goldOf)
        serviceOf(serving.what).draw(who, server, purse)
      }
      function vendor(who: string, server: Row, purse: (panel: string, size: At) => void) {
          const s = h.shop
          frame('shop', s.size, who, '', h.colours.friendly)
          purse('shop', s.size)
          text('shop', 'saleH', 'heading', s.sale, h.words.forSale)
          listOf(wire, server).forEach((sold, i) => {
            const y = s.sale[1] + s.firstRow + i * s.rowStep
            const left = stockOf(wire, server, sold.item)
            const price = fragment(wire, sold.item, 'price')
            const afford = goldOf >= price.buy
            band('shop', `sale.${i}.back`, [s.sale[0], y], s.rowSize, false)
            slot('shop', `sale.${i}.icon`, [s.sale[0] + s.icon[0], y + s.icon[1]], s.iconSize, sold.item, quality(sold.item))
            text('shop', `sale.${i}.name`, 'body', [s.sale[0] + s.name[0], y + s.name[1]], items(sold.item).name, quality(sold.item))
            text('shop', `sale.${i}.left`, 'small', [s.sale[0] + s.name[0], y + s.leftY], left === Infinity ? h.words.always : left === 0 ? h.words.soldOut : fill(h.words.left, { n: left }))
            gold('shop', `sale.${i}.price`, [s.sale[0] + s.priceX, y + s.priceY], price.buy, afford ? undefined : h.colours.short)
            if (left > 0 && afford) button('shop', `sale.${i}.buy`, 'smallButton', h.words.buy, [s.sale[0] + s.buyX, y + s.buyY], () => send.buy(i, 1))
          })
          text('shop', 'sellH', 'heading', s.sell, h.words.sellHeading)
          const selling = carried.filter(e => fragment(wire, e.instance.definition, 'price') && !equipped.some(q => q.instance === e.instance.id) && !bar1.slots.includes(e.instance.id))
          selling.forEach((e, i) => {
            const y = s.sell[1] + s.firstRow + i * s.smallStep
            const d = e.instance.definition
            band('shop', `sell.${e.instance.id}.back`, [s.sell[0], y], s.smallSize, false)
            slot('shop', `sell.${e.instance.id}.icon`, [s.sell[0] + s.smallIcon[0], y + s.smallIcon[1]], s.smallIconSize, d, quality(d))
            text('shop', `sell.${e.instance.id}.name`, 'body', [s.sell[0] + s.smallName[0], y + s.smallName[1]], fill(h.words.lootItem, { name: items(d).name, count: e.count }), quality(d))
            gold('shop', `sell.${e.instance.id}.price`, [s.sell[0] + s.sellPriceX, y + s.smallName[1]], fragment(wire, d, 'price').sell * e.count)
            button('shop', `sell.${e.instance.id}.go`, 'smallButton', h.words.sell, [s.sell[0] + s.sellX, y + s.smallButtonY], () => send.sell(e.instance.id))
          })
          const back = me!.data.buyback as Back[]
          const by = s.sell[1] + s.firstRow + selling.length * s.smallStep + s.backGap
          if (back.length) text('shop', 'backH', 'heading', [s.sell[0], by], h.words.buyBackHeading)
          back.forEach((k, i) => {
            const y = by + s.firstRow + i * s.smallStep
            const d = k.instance.definition
            band('shop', `back.${i}.back`, [s.sell[0], y], s.smallSize, false)
            slot('shop', `back.${i}.icon`, [s.sell[0] + s.smallIcon[0], y + s.smallIcon[1]], s.smallIconSize, d, quality(d))
            text('shop', `back.${i}.name`, 'body', [s.sell[0] + s.smallName[0], y + s.smallName[1]], fill(h.words.lootItem, { name: items(d).name, count: k.count }), quality(d))
            gold('shop', `back.${i}.price`, [s.sell[0] + s.sellPriceX, y + s.smallName[1]], k.price, goldOf >= k.price ? undefined : h.colours.short)
            if (goldOf >= k.price) button('shop', `back.${i}.go`, 'smallButton', h.words.buyBack, [s.sell[0] + s.sellX, y + s.smallButtonY], () => send.buyBack(i))
          })
        }
        function trainer(who: string, server: Row, purse: (panel: string, size: At) => void) {
          const t = h.trainer
          frame('trainer', t.size, fill(h.words.teaches, { who }), '', h.colours.friendly)
          purse('trainer', t.size)
          trainerOf(wire, server).forEach((o, i) => {
            const y = t.first[1] + i * t.step
            const r = recipesOf(wire)[o.recipe]
            band('trainer', `${o.recipe}.back`, [t.first[0], y], t.rowSize, false)
            slot('trainer', `${o.recipe}.icon`, [t.first[0] + t.icon[0], y + t.icon[1]], t.iconSize, r.creates.item, quality(r.creates.item))
            text('trainer', `${o.recipe}.name`, 'body', [t.first[0] + t.name[0], y + t.name[1]], r.name, quality(r.creates.item))
            text('trainer', `${o.recipe}.needs`, 'small', [t.first[0] + t.name[0], y + t.needsY], r.reagents.map(g => fill(h.words.lootItem, { name: items(g.item).name, count: g.count })).join(h.words.join))
            if (fact(me!, `recipe.${o.recipe}`)) text('trainer', `${o.recipe}.known`, 'body', [t.first[0] + t.costX, y + t.name[1]], h.words.known, h.colours.enough).anchor.set(1, 0)
            else {
              gold('trainer', `${o.recipe}.cost`, [t.first[0] + t.costX, y + t.name[1]], o.cost, goldOf >= o.cost ? undefined : h.colours.short)
              if (goldOf >= o.cost) button('trainer', `${o.recipe}.learn`, 'smallButton', h.words.learn, [t.first[0] + t.learnX, y + t.learnY], () => send.learn(o.recipe))
            }
          })
        }
        function enchanter(who: string, server: Row, purse: (panel: string, size: At) => void) {
          const n = h.enchanter
          frame('enchanter', n.size, who, '', h.colours.friendly)
          purse('enchanter', n.size)
          const offered = enchanterOf(wire, server)
          text('enchanter', 'enchantH', 'heading', n.enchants, h.words.enchantHeading)
          if (enchanting === null || !offered.includes(enchanting)) enchanting = offered[0] ?? null
          offered.forEach((id, i) => {
            const e = enchantsOf(wire)[id]
            const y = n.enchants[1] + n.firstRow + i * n.enchantStep
            band('enchanter', `${id}.back`, [n.enchants[0], y], n.enchantSize, id === enchanting, () => { enchanting = id })
            text('enchanter', `${id}.name`, 'name', [n.enchants[0] + n.pad, y + n.pad], e.name, h.colours.enchant)
            text('enchanter', `${id}.does`, 'small', [n.enchants[0] + n.pad, y + n.doesY], [h.classes[e.class], ...setSays(e.abilitySet)].join(h.words.dot))
            e.reagents.forEach((g, j) => {
              const has = entries.filter(x => x.instance.definition === g.item).reduce((s, x) => s + x.count, 0)
              text('enchanter', `${id}.${g.item}`, 'small', [n.enchants[0] + n.pad, y + n.reagents + j * n.reagentStep], fill(h.words.reagent, { name: items(g.item).name, has, count: g.count }), has >= g.count ? h.colours.enough : h.colours.short)
            })
            text('enchanter', `${id}.feeH`, 'small', [n.enchants[0] + n.pad, y + n.reagents + e.reagents.length * n.reagentStep], h.words.fee)
            gold('enchanter', `${id}.fee`, [n.enchants[0] + n.feeX, y + n.reagents + e.reagents.length * n.reagentStep], e.gold, goldOf >= e.gold ? undefined : h.colours.short)
          })
          const id = enchanting
          if (id !== null) {
            const e = enchantsOf(wire)[id]
            const fits = carried.filter(x => fragment(wire, x.instance.definition, 'equippable')?.class === e.class)
            text('enchanter', 'onH', 'heading', n.weapons, fill(h.words.onWhich, { class: h.classes[e.class] }))
            if (weapon === null || !fits.some(x => x.instance.id === weapon)) weapon = fits[0]?.instance.id ?? null
            fits.forEach((x, i) => {
              const y = n.weapons[1] + n.firstRow + i * n.weaponStep
              const d = x.instance.definition
              band('enchanter', `w.${x.instance.id}`, [n.weapons[0], y], n.weaponSize, x.instance.id === weapon, () => { weapon = x.instance.id })
              slot('enchanter', `w.${x.instance.id}.icon`, [n.weapons[0] + n.icon[0], y + n.icon[1]], n.iconSize, d, quality(d))
              text('enchanter', `w.${x.instance.id}.name`, 'body', [n.weapons[0] + n.name[0], y + n.name[1]], items(d).name, quality(d))
              text('enchanter', `w.${x.instance.id}.where`, 'small', [n.weapons[0] + n.whereX, y + n.name[1]], bar1.slots.includes(x.instance.id) ? h.words.inYourHands : isWorn(x.instance.id) ? h.words.worn : h.words.inBag).anchor.set(1, 0)
            })
            const w = fits.find(x => x.instance.id === weapon)
            const y = n.weapons[1] + n.firstRow + fits.length * n.weaponStep + n.gap
            if (w?.instance.enchant) text('enchanter', 'replace', 'small', [n.weapons[0], y], fill(h.words.replaces, { name: enchantsOf(wire)[w.instance.enchant.name].name }), h.colours.short)
            if (w) button('enchanter', 'go', 'wide', fill(h.words.enchantFor, { n: e.gold }), [n.weapons[0], y + n.lineStep], () => send.enchant(id, w.instance.id))
          }
        }

      // death
      if (me.data.dead) {
        const d = h.death
        text('death', 'title', 'death', d.title, h.words.died).anchor.set(0.5, 0)
        button('death', 'rise', 'wide', h.words.release, d.button, () => send.release())
      }
    },
  }
}
