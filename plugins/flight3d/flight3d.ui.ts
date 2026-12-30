// flight3d's mod of the ui: the instruments a player flies by. It delivers the ui a word for each, so a panel of
// `world.ui` that gives one is drawn as it: a scene names it in `world.ui.mods.behaviors: ['flight3d']` and lists
// `flight3d` before `ui` in its `plugins` (the ui checks). A game has the instruments its panels name and no others.
//
// They read the aircraft of the page's own seat: the row its `player` row holds (`holding`), or, where it holds none,
// its `player` row. Nothing is drawn where that is no aircraft, or while something has claimed render3d's camera, a
// cutscene say. A crashed aircraft shows `crashed` and `cue` alone. One in flight3d's hover (`flight3d.hover.ts`) is
// read along the way it faces (`sightOf`), with hover's own push for its G and no stall, each mixed through a switch.
//
// Every number and word is the scene's, and a word with a field missing throws, naming it. Places and sizes are pixels
// of the panel, angles degrees, a `style` one of the ui's `styles`, a colour a number. `stroke` is
// `{ colour, width, shadow: { colour, alpha, width } }`: every line is drawn twice, the shadow under it, so it reads over
// sky and ground alike. Up the glass is the aircraft's roof, so the world tilts round the nose as it banks.
//
//   ladder     the horizon, a line `horizon` across with `gap` cut from its middle, and a rung every `step` degrees of
//              pitch, two halves `rung` long either side of the gap, their tips `tip` long turned toward the horizon,
//              numbered in `style` `label` past each end, dashed `dash` below the horizon. `centre` is the nose,
//              `pxPerDeg` the pixels a degree takes, and only what is within `reach` of the nose is drawn.
//   boresight  the nose: a W at `centre`, `wing` either side, its two dips `drop` down.
//   fpm        where it is going: a ring `radius` with wings `wing` and a fin `fin`, off `centre` by the angle of attack,
//              down, and the sideslip, right, `pxPerDeg` a degree, held within `reach`; none below the air's `calm`.
//   bank       an arc `radius` round `centre` from the last of `ticks` on one side to the last on the other, a tick at 0 and
//              at each of `ticks` either side, `long` at 0 and each multiple of 30, else `tick`; and a triangle
//              `pointer: { long, half, off }` inside it, `off` in from the arc, `half` each way at its foot, pointing at the sky.
//   heading    a tape along its spine at `at`, `width` across holding `span` degrees, a tick every `tick`, `big` long on each
//              multiple of `label`, which is written `under` it, else `small`; the heading in a box over the middle,
//              `box: { size, off, style }`, `off` up from the spine. North is −z.
//   speed      a tape up its spine at `at`, `height` tall holding `span` m/s, ticks as `heading`'s reaching left, their labels
//              `beside` them, none within `clear` of the box; the speed in `box: { size, style }`; a `band: { colour, width,
//              off }` up the other side from the bottom to the 1 g stall speed at this height (a plane's alone); and
//              `unit: { text, off }` over the top.
//   altitude   the same on the right, in metres, its band up to the ground under the aircraft (the mod `land`).
//   readouts   the lines of the aircraft's set, `lines: { <set>: { left, right } }`, in `style`, one every `line` down from
//              `left` and from `right`. A set is `plane`, `helicopter`, or one the mod `craft` names. A line is words with
//              readings in braces, `"THR {throttle}%{burner}"`; one with a reading that has no value now is not shown.
//                every aircraft   `g`, its load factor; `climb`, m/s; `radar`, the height over the ground while under
//                                 `radar` metres, no value above it or with no land
//                a plane          `throttle`, %; `burner`, `burner.text` while the lever is at or past `burner.from.<type>`,
//                                 else nothing; `aoa`, degrees
//                a helicopter     `rotor`, % of its governed speed; `torque`, % of the most its engine gives here;
//                                 `collective`, %
//   warnings   each of `say: [{ when, style, text, blinks, of }]` that is on, down from `at`, one every `line`; one that
//              `blinks` flashes `blink` times a second, and `of`, left out for every type, lists the types it is for.
//                `stall`   a plane's wing is stalled past `stall`, 0 to 1
//                `pull`    sinking faster than `pull.sink` m/s with the ground under `pull.seconds` away at that sink
//                `brake`   the airbrake is out
//                `rotor`   a helicopter's rotor turns slower than `rotor` of its governed speed
//                `engine`  a helicopter's engine is stopped
//                `aid`     a helicopter's stability aid is off
//   crashed    `text` in `style` at `at`, once it has crashed.
//   cue        a mark on each target the mods `cues` hand over: a diamond `size` round its place on the screen, its label
//              `under` it; off the glass, or outside `inset` of the panel's edge, a triangle on the ellipse `edge` round
//              `centre`, pointing the way to it, its label `inside` it. Its panel gives a `size`.
//
// The nav ball is no word of the ui's: flight3d draws it itself (`flight3d.navball.ts`).
import type * as PIXI from 'pixi.js'
import type { Row } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import { mod, modsOf, provided } from '#addons/scenemanager/scenemanager.addon.ts'
import { holding, possessed } from '#plugins/player/player.plugin.ts'
import type { Behaviors, Ui } from '../ui/ui.plugin.ts'
import { aero, airframeOf, densityAt, rotate, stallSpeed, windAngles, type Airframe, type Craft, type Cue, type Flight, type Plane, type Quat, type Vec3 } from './flight3d.sim.ts'
import { burn, isRocket, rocketOf } from './flight3d.rocket.ts'
import { heliOf, isHelicopter, powerAt, rotors, type Heli } from './flight3d.heli.ts'
import { hoverOf, hoverPush, hoverShare, sightOf } from './flight3d.hover.ts'

type At = [number, number]
type Line = { colour: number; alpha: number; width: number }
type Stroke = { colour: number; width: number; shadow: Line }
type Pointer = { long: number; half: number; off: number }
type Scale = { radius: number; ticks: number[]; tick: number; long: number; pointer: Pointer }
type Tape = { span: number; tick: number; label: number; small: number; big: number; style: string }
export type Ladder = { stroke: Stroke; centre: At; pxPerDeg: number; step: number; reach: number; rung: number; gap: number; tip: number; horizon: number; dash: number; label: number; style: string }
export type Boresight = { stroke: Stroke; centre: At; wing: number; drop: number }
export type Fpm = { stroke: Stroke; centre: At; pxPerDeg: number; reach: number; radius: number; wing: number; fin: number }
export type Bank = Scale & { stroke: Stroke; centre: At }
export type Heading = Tape & { stroke: Stroke; at: At; width: number; under: number; box: { size: At; off: number; style: string } }
export type Upright = Tape & {
  stroke: Stroke; at: At; height: number; beside: number; clear: number; box: { size: At; style: string }
  band: { colour: number; width: number; off: number }; unit: { text: string; off: number }
}
export type Readouts = { style: string; line: number; left: At; right: At; radar: number; burner: { text: string; from: Record<string, number> }; lines: Record<string, { left: string[]; right: string[] }> }
export type Say = { when: string; style: string; text: string; blinks: boolean; of?: string[] }
export type Warnings = { at: At; line: number; blink: number; stall: number; rotor: number; pull: { sink: number; seconds: number }; say: Say[] }
export type Crashed = { at: At; style: string; text: string }
export type Cues = { stroke: Stroke; centre: At; size: number; inset: number; edge: At; style: string; under: number; inside: number }
type Made = { panel: string; ui: Ui; plugins: Plugins }

const DEG = 180 / Math.PI
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const three = (n: number) => String(((Math.round(n) % 360) + 360) % 360).padStart(3, '0')
const signed = (n: number, digits: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}`

// ------------------------------------------------------------ the settings, checked

const STROKE = { colour: 0, width: 0, shadow: { colour: 0, alpha: 0, width: 0 } }
const SCALE = { radius: 0, ticks: [], tick: 0, long: 0, pointer: { long: 0, half: 0, off: 0 } }
const TAPE = { span: 0, tick: 0, label: 0, small: 0, big: 0, style: '' }
const UPRIGHT = { ...TAPE, stroke: STROKE, at: [], height: 0, beside: 0, clear: 0, box: { size: [], style: '' }, band: { colour: 0, width: 0, off: 0 }, unit: { text: '', off: 0 } }
// What each word must be given: a field of the same sort as the one here, all the way down.
const FIELDS: Record<string, Record<string, unknown>> = {
  ladder: { stroke: STROKE, centre: [], pxPerDeg: 0, step: 0, reach: 0, rung: 0, gap: 0, tip: 0, horizon: 0, dash: 0, label: 0, style: '' },
  boresight: { stroke: STROKE, centre: [], wing: 0, drop: 0 },
  fpm: { stroke: STROKE, centre: [], pxPerDeg: 0, reach: 0, radius: 0, wing: 0, fin: 0 },
  bank: { ...SCALE, stroke: STROKE, centre: [] },
  heading: { ...TAPE, stroke: STROKE, at: [], width: 0, under: 0, box: { size: [], off: 0, style: '' } },
  speed: UPRIGHT,
  altitude: UPRIGHT,
  readouts: { style: '', line: 0, left: [], right: [], radar: 0, burner: { text: '', from: {} }, lines: {} },
  warnings: { at: [], line: 0, blink: 0, stall: 0, rotor: 0, pull: { sink: 0, seconds: 0 }, say: [] },
  crashed: { at: [], style: '', text: '' },
  cue: { stroke: STROKE, centre: [], size: 0, inset: 0, edge: [], style: '', under: 0, inside: 0 },
}
const sort = (v: unknown) => (Array.isArray(v) ? 'list' : v === null ? 'nothing' : typeof v)
function check(where: string, look: unknown, want: Record<string, unknown>) {
  for (const [k, w] of Object.entries(want)) {
    const v = (look as Record<string, unknown>)?.[k]
    if (sort(v) !== sort(w)) throw new Error(`${where} has ${v === undefined ? 'no' : `a ${sort(v)} for its`} ${k}, which is a ${sort(w)}`)
    if (sort(w) === 'object') check(`${where}'s ${k}`, v, w as Record<string, unknown>)
  }
}

// ------------------------------------------------------------ the aircraft

// What the page's own seat flies, and whether it has crashed; undefined while there is nothing to read.
export type Flown = { row: Row; p: Plane; f: Flight; craft?: Craft }
export function flown(plugins: Plugins): Flown | undefined {
  const { wire, render3d } = plugins
  if (render3d?.claimed() !== undefined) return
  const f: Flight | undefined = wire.scene.world?.flight3d
  if (!f) throw new Error('the ui draws flight3d\'s instruments, and the scene has no world.flight3d')
  const row = (holding(wire.rows) ?? possessed(wire.rows)) as Row | undefined
  if (!row?.data.pos || !row.data.rot) return
  provided(wire.scene, 'flight3d', 'craft')
  const craft = mod<(plugins: Plugins, row: Row) => Craft | undefined>(wire.scene.world!, 'flight3d', 'craft')?.(plugins, row)
  const type = row.data.type as string
  if (!craft && !isHelicopter(f, type) && !isRocket(f, type) && !Object.hasOwn(f.planes, type)) return
  return { row, p: row.data as Plane, f, craft }
}

type Ground = (x: number, z: number) => number
// The land's height under a place, as this page has it: undefined with no land, or before it has come down.
function groundOn(plugins: Plugins): Ground | undefined {
  provided(plugins.wire.scene, 'flight3d', 'land')
  const land = mod<(plugins: Plugins) => { height: Ground } | undefined>(plugins.wire.scene.world!, 'flight3d', 'land')?.(plugins)
  return land && ((x, z) => land.height(x, z))
}

// The air an aircraft flies in and what it does to it: `force` (N, the weight in it) and `weight`, how stalled it is,
// and the airframe of one held up by a wing.
type Air = { speed: number; aoa: number; slip: number; force: Vec3; weight: number; stall: number; wing?: Airframe; heli?: ReturnType<typeof heliOf>; power: number }
function airOf({ p, f, craft }: Flown, ground: Ground | undefined): Air {
  const wind = windAngles({ vel: p.vel, rot: sightOf(p) }, f.air)
  if (craft) return { ...wind, force: craft.force, weight: craft.weight, stall: 0, power: 0 }
  if (isHelicopter(f, p.type)) {
    const heli = heliOf(f, p.type), r = rotors(p as Heli, f, heli, ground)
    return { ...wind, force: r.force, weight: heli.mass * f.gravity, stall: 0, heli, power: r.power }
  }
  if (isRocket(f, p.type)) return { ...wind, ...burn(p, f, rocketOf(f, p.type)), stall: 0, power: 0 }
  const t = airframeOf(f, p.type), a = aero(p, p, f, t, 0)
  const hover = hoverOf(f, p.type), share = hover ? hoverShare(p) : 0
  if (!hover || !share) return { ...wind, force: a.force, weight: a.weight, stall: a.stall, wing: t, power: 0 }
  const { push } = hoverPush(p, hover, ground)
  return { ...wind, force: a.force.map((v, i) => v + (push[i] * t.mass - v) * share), weight: a.weight, stall: a.stall * (1 - share), power: 0 }
}

// How it is turned, off its attitude: pitch the nose's angle over the horizon; bank the right wing's drop against the
// roof's rise, so it runs on through knife-edge and inverted; heading the nose clockwise from north, −z, from above.
export function attitudeOf(rot: Quat) {
  const nose = rotate(rot, [0, 0, -1]), right = rotate(rot, [1, 0, 0]), up = rotate(rot, [0, 1, 0])
  return { pitch: Math.asin(clamp(nose[1], -1, 1)) * DEG, bank: Math.atan2(-right[1], up[1]), heading: Math.atan2(nose[0], -nose[2]) * DEG, up }
}

const setOf = ({ p, f, craft }: Flown) => (craft ? craft.lines : isHelicopter(f, p.type) ? 'helicopter' : isRocket(f, p.type) ? 'rocket' : 'plane')

// Every reading of the aircraft by its name; one with no value now is there and undefined.
function readingsOf(it: Flown, look: Readouts, ground: Ground | undefined): Record<string, string | undefined> {
  const { p, f, craft } = it
  const a = airOf(it, ground)
  const height = ground && p.pos[1] - ground(p.pos[0], p.pos[2])
  const percent = (v: number) => String(Math.round(v * 100))
  const common = {
    g: (dot([a.force[0], a.force[1] + a.weight, a.force[2]], attitudeOf(sightOf(p)).up) / a.weight).toFixed(1),
    climb: signed(p.vel[1], 1),
    radar: height !== undefined && height < look.radar ? String(Math.max(0, Math.round(height))) : undefined,
  }
  if (craft) return { ...common, ...craft.readings }
  if (a.heli) {
    const h = p as Heli
    return {
      ...common,
      rotor: percent((h.rotor ?? 0) / a.heli.rotor.speed),
      torque: percent(a.power / powerAt(a.heli, densityAt(f.air, p.pos[1]), f.air.density)),
      collective: percent(h.collective ?? 0),
    }
  }
  const from = look.burner.from[p.type]
  return { ...common, throttle: percent(p.throttle), burner: from !== undefined && p.throttle >= from ? look.burner.text : '', aoa: (a.aoa * DEG).toFixed(1) }
}

// Every warning by its name, on or off.
function warningsOf(it: Flown, look: Warnings, ground: Ground | undefined): Record<string, boolean> {
  const { p, craft } = it
  const a = airOf(it, ground), h = p as Heli
  const height = ground && p.pos[1] - ground(p.pos[0], p.pos[2]), sink = -p.vel[1]
  return {
    stall: a.stall > look.stall,
    pull: height !== undefined && sink > look.pull.sink && height / sink < look.pull.seconds,
    brake: p.airbrake > 0,
    rotor: !!a.heli && (h.rotor ?? 0) < look.rotor * a.heli.rotor.speed,
    engine: !!a.heli && !h.engine,
    aid: !!a.heli && !h.aid,
    ...craft?.warnings,
  }
}

// ------------------------------------------------------------ the drawing

// One instrument on its panel: `under`, its lines' shadows; `lines` over them; and its words over both, each made once by
// its name, which is its `label`, and hidden in a frame that does not write it.
type Drawn = PIXI.Container & { under: PIXI.Graphics; lines: PIXI.Graphics; words: Map<string, PIXI.Text>; said: Set<string> }
function board({ panel, ui }: Made, word: string) {
  const d = ui.show(panel, word, () => {
    const c = new ui.PIXI.Container() as Drawn
    c.under = new ui.PIXI.Graphics()
    c.lines = new ui.PIXI.Graphics()
    c.words = new Map()
    c.addChild(c.under, c.lines)
    return c
  }) as Drawn
  d.under.clear()
  d.lines.clear()
  for (const t of d.words.values()) t.visible = false
  const say = (key: string, style: string, text: string, x: number, y: number, ax = 0.5, ay = 0.5, rotation = 0) => {
    let t = d.words.get(key)
    if (!t) {
      t = new ui.PIXI.Text({ style: ui.style(style), label: key })
      d.words.set(key, t)
      d.addChild(t)
    }
    t.text = text
    t.anchor.set(ax, ay)
    t.position.set(x, y)
    t.rotation = rotation
    t.visible = true
    return t
  }
  // A path stroked as an instrument's `stroke` says: its shadow, then itself, or in a band's colour and width.
  const pen = (s: Stroke) => {
    const stroke = (path: (g: PIXI.Graphics) => void, colour = s.colour, width = s.width) => {
      path(d.under)
      d.under.stroke({ width: width + s.shadow.width - s.width, color: s.shadow.colour, alpha: s.shadow.alpha, cap: 'round', join: 'round' })
      path(d.lines)
      d.lines.stroke({ width, color: colour, cap: 'round', join: 'round' })
    }
    const segment = (a: number[], b: number[], colour?: number, width?: number) => stroke(g => g.moveTo(a[0], a[1]).lineTo(b[0], b[1]), colour, width)
    return { stroke, segment }
  }
  return { d, say, pen }
}
type Pen = ReturnType<ReturnType<typeof board>['pen']>

// A bank scale round (cx, cy) and the pointer in it, `bank` radians.
function scale({ stroke, segment }: Pen, k: Scale, [cx, cy]: At, bank: number) {
  const most = k.ticks[k.ticks.length - 1] / DEG
  // From its own end: an arc goes on from wherever the path last stood, which would draw a line in from the middle.
  stroke(g => g.moveTo(cx - k.radius * Math.sin(most), cy - k.radius * Math.cos(most)).arc(cx, cy, k.radius, -Math.PI / 2 - most, -Math.PI / 2 + most))
  for (const deg of [0, ...k.ticks.flatMap(v => [-v, v])]) {
    const th = deg / DEG, out = k.radius + (deg % 30 === 0 ? k.long : k.tick)
    segment([cx + k.radius * Math.sin(th), cy - k.radius * Math.cos(th)], [cx + out * Math.sin(th), cy - out * Math.cos(th)])
  }
  const P = k.pointer, tip = k.radius - P.off
  const at = (r: number, side: number) => [cx - r * Math.sin(bank) + side * P.half * Math.cos(bank), cy - r * Math.cos(bank) - side * P.half * Math.sin(bank)]
  const [a, b, c] = [at(tip, 0), at(tip - P.long, -1), at(tip - P.long, 1)]
  stroke(g => g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).lineTo(c[0], c[1]).closePath())
}

// A tape up its spine, `side` −1 for ticks reaching left and 1 right, `value` at its middle, its band up to `floor`.
function upright(made: Made, name: string, k: Upright, side: number, value: number, least: number, floor: number | undefined) {
  const { say, pen } = board(made, name), { stroke, segment } = pen(k.stroke)
  const [x, y] = k.at, per = k.height / k.span, top = y - k.height / 2, bottom = y + k.height / 2, [bw, bh] = k.box.size
  segment([x, top], [x, bottom])
  for (let v = Math.max(least, Math.ceil((value - k.span / 2) / k.tick) * k.tick); v <= value + k.span / 2; v += k.tick) {
    const py = y - (v - value) * per, big = v % k.label === 0
    segment([x, py], [x + side * (big ? k.big : k.small), py])
    if (big && Math.abs(py - y) > bh / 2 + k.clear) say(`${name} ${v}`, k.style, String(v), x + side * (k.big + k.beside), py, side < 0 ? 1 : 0, 0.5)
  }
  const bx = x + side * (k.big + k.beside + bw / 2)
  stroke(g => g.rect(bx - bw / 2, y - bh / 2, bw, bh))
  say(name, k.box.style, String(Math.round(value)), bx, y)
  say(`${name} unit`, k.style, k.unit.text, x, top - k.unit.off, 0.5, 1)
  if (floor === undefined) return
  const py = clamp(y - (floor - value) * per, top, bottom), px = x - side * (k.band.width / 2 + k.band.off)
  if (py < bottom) segment([px, bottom], [px, py], k.band.colour, k.band.width)
}

// ------------------------------------------------------------ the words

export const behaviors = (): Behaviors => {
  const checked = new Set<string>()
  // A word drawn for an aircraft in the air: its settings checked the first time, and nothing where there is none.
  const flying = <L>(word: string, draw: (look: L, made: Made, it: Flown) => void) => (look: L, made: Made) => {
    settle(word, look, made)
    const it = flown(made.plugins)
    if (it && !it.p.crashed) draw(look, made, it)
  }
  const settle = (word: string, look: unknown, { panel }: Made) => {
    if (checked.has(`${panel} ${word}`)) return
    check(`ui panel ${panel}'s ${word}`, look, FIELDS[word])
    checked.add(`${panel} ${word}`)
  }

  return {
    ladder: flying<Ladder>('ladder', (k, made, { p }) => {
      const { say, pen } = board(made, 'ladder'), { segment } = pen(k.stroke)
      const { pitch, bank } = attitudeOf(sightOf(p)), [cx, cy] = k.centre
      const cb = Math.cos(bank), sb = Math.sin(bank)
      // a point `x` along the horizon and `y` below the nose, in the world's upright frame, on the glass
      const turn = (x: number, y: number) => [cx + x * cb + y * sb, cy - x * sb + y * cb]
      for (let deg = -90; deg <= 90; deg += k.step) {
        const y = (pitch - deg) * k.pxPerDeg
        if (Math.abs(y) > k.reach) continue
        for (const s of [-1, 1]) {
          const inner = s * k.gap / 2
          if (deg === 0) { segment(turn(inner, y), turn(s * k.horizon / 2, y)); continue }
          if (deg > 0) segment(turn(inner, y), turn(inner + s * k.rung, y))
          else for (let x = 0; x < k.rung; x += 2 * k.dash) segment(turn(inner + s * x, y), turn(inner + s * Math.min(x + k.dash, k.rung), y))
          segment(turn(inner, y), turn(inner, y + (deg > 0 ? k.tip : -k.tip)))
          const at = turn(inner + s * (k.rung + k.label), y)
          say(`rung ${deg} ${s}`, k.style, String(Math.abs(deg)), at[0], at[1], 0.5, 0.5, -bank)
        }
      }
    }),
    boresight: flying<Boresight>('boresight', (k, made) => {
      const [x, y] = k.centre, w = k.wing
      board(made, 'boresight').pen(k.stroke).stroke(g => g.moveTo(x - w, y).lineTo(x - w / 2, y).lineTo(x - w / 4, y + k.drop).lineTo(x, y)
        .lineTo(x + w / 4, y + k.drop).lineTo(x + w / 2, y).lineTo(x + w, y))
    }),
    fpm: flying<Fpm>('fpm', (k, made, { p, f }) => {
      const { speed, slip, aoa } = windAngles({ vel: p.vel, rot: sightOf(p) }, f.air)
      if (speed < f.air.calm) return
      const { stroke, segment } = board(made, 'fpm').pen(k.stroke)
      const fx = slip * DEG * k.pxPerDeg, fy = aoa * DEG * k.pxPerDeg, held = Math.min(1, k.reach / Math.hypot(fx, fy))
      const x = k.centre[0] + fx * held, y = k.centre[1] + fy * held
      stroke(g => g.circle(x, y, k.radius))
      segment([x - k.radius - k.wing, y], [x - k.radius, y])
      segment([x + k.radius, y], [x + k.radius + k.wing, y])
      segment([x, y - k.radius], [x, y - k.radius - k.fin])
    }),
    bank: flying<Bank>('bank', (k, made, { p }) => scale(board(made, 'bank').pen(k.stroke), k, k.centre, attitudeOf(sightOf(p)).bank)),
    heading: flying<Heading>('heading', (k, made, { p }) => {
      const { say, pen } = board(made, 'heading'), { stroke, segment } = pen(k.stroke)
      const { heading } = attitudeOf(sightOf(p)), [x, y] = k.at, per = k.width / k.span, [bw, bh] = k.box.size
      segment([x - k.width / 2, y], [x + k.width / 2, y])
      for (let deg = Math.ceil((heading - k.span / 2) / k.tick) * k.tick; deg <= heading + k.span / 2; deg += k.tick) {
        const px = x + (deg - heading) * per, big = deg % k.label === 0
        segment([px, y], [px, y + (big ? k.big : k.small)])
        if (big) say(`heading ${three(deg)}`, k.style, three(deg), px, y + k.big + k.under, 0.5, 0)
      }
      const by = y - bh / 2 - k.box.off
      stroke(g => g.rect(x - bw / 2, by - bh / 2, bw, bh))
      say('heading', k.box.style, three(heading), x, by)
    }),
    speed: flying<Upright>('speed', (k, made, it) => {
      const a = airOf(it, groundOn(made.plugins))
      upright(made, 'speed', k, -1, a.speed, 0, a.wing && stallSpeed(a.wing, it.f.gravity, densityAt(it.f.air, it.p.pos[1])))
    }),
    altitude: flying<Upright>('altitude', (k, made, { p }) => upright(made, 'altitude', k, 1, p.pos[1], -Infinity, groundOn(made.plugins)?.(p.pos[0], p.pos[2]))),
    readouts: flying<Readouts>('readouts', (k, made, it) => {
      const { say } = board(made, 'readouts'), set = setOf(it), lines = k.lines[set]
      const where = `ui panel ${made.panel}'s readouts`
      if (!lines) throw new Error(`${where} give no lines for ${set}: they give ${Object.keys(k.lines).join(', ') || 'none'}`)
      const has = readingsOf(it, k, groundOn(made.plugins))
      for (const side of ['left', 'right'] as const) {
        lines[side].forEach((line, i) => {
          let shown = true
          const text = line.replace(/\{(\w+)\}/g, (_, name: string) => {
            if (!(name in has)) throw new Error(`${where} say {${name}}, which is no reading of ${set}: ${Object.keys(has).join(', ')}`)
            if (has[name] === undefined) shown = false
            return has[name] ?? ''
          })
          if (shown) say(`${side} ${i}`, k.style, text, k[side][0], k[side][1] + i * k.line, 0, 0)
        })
      }
    }),
    warnings: flying<Warnings>('warnings', (k, made, it) => {
      const { say } = board(made, 'warnings'), on = warningsOf(it, k, groundOn(made.plugins))
      const lit = Math.floor((performance.now() / 1000) * k.blink * 2) % 2 === 0
      let i = 0
      for (const w of k.say) {
        if (!(w.when in on)) throw new Error(`ui panel ${made.panel}'s warnings say ${w.when}, which is no warning: ${Object.keys(on).join(', ')}`)
        if (!on[w.when] || (w.of && !w.of.includes(it.p.type))) continue
        if (!w.blinks || lit) say(w.when, w.style, w.text, k.at[0], k.at[1] + i * k.line)
        i++
      }
    }),
    crashed(k: Crashed, made: Made) {
      settle('crashed', k, made)
      if (flown(made.plugins)?.p.crashed) board(made, 'crashed').say('crashed', k.style, k.text, k.at[0], k.at[1])
    },
    cue(k: Cues, made: Made) {
      settle('cue', k, made)
      const { panel, ui, plugins } = made
      if (!flown(plugins)) return
      const size = ui.panel(panel).boundsArea
      if (!size) throw new Error(`ui panel ${panel}'s cue is held inside the panel's edge, and the panel gives no size`)
      provided(plugins.wire.scene, 'flight3d', 'cues')
      const cues = modsOf<(plugins: Plugins) => Cue[]>(plugins.wire.scene.world!, 'flight3d', 'cues').flatMap(f => f(plugins))
      const { say, pen } = board(made, 'cue'), { stroke } = pen(k.stroke), [cx, cy] = k.centre, S = k.size
      for (const c of cues) {
        const s = ui.project(c.at), at = ui.panel(panel).toLocal({ x: s.x, y: s.y })
        if (!s.behind && at.x >= k.inset && at.x <= size.width - k.inset && at.y >= k.inset && at.y <= size.height - k.inset) {
          stroke(g => g.poly([at.x, at.y - S, at.x + S, at.y, at.x, at.y + S, at.x - S, at.y]))
          say(c.key, k.style, c.label, at.x, at.y + S + k.under, 0.5, 0)
          continue
        }
        // Off the glass, the way to it from the middle: a point behind the camera projects mirrored through the middle, so
        // its way is turned round.
        const flip = s.behind ? -1 : 1, way = Math.atan2(flip * (at.y - cy), flip * (at.x - cx))
        const ux = Math.cos(way), uy = Math.sin(way), ex = cx + k.edge[0] * ux, ey = cy + k.edge[1] * uy
        stroke(g => g.poly([ex + ux * S, ey + uy * S, ex - ux * S - uy * S * 0.7, ey - uy * S + ux * S * 0.7, ex - ux * S + uy * S * 0.7, ey - uy * S - ux * S * 0.7]))
        say(c.key, k.style, c.label, cx + (k.edge[0] - k.inside) * ux, cy + (k.edge[1] - k.inside) * uy)
      }
    },
  }
}
