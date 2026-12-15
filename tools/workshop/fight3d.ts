// The fight3d workshop's page (`/fight3d?game=<game>`): a game's own scene run in the page, each strike of a motion3d
// body played on it against what it fights, every number of the strike and of the bodies it strikes tuned as the
// game plays it, and saved into the files the game reads it from.
//
// What it reads. The server's summary (`/api/fight3d/<game>`): each motion3d kind of a scene that lists motion3d and
// melee3d and gives `world.fight3d`, its rig file, its motion3d file and the scene file whose own world gives fight3d
// (`fight3d`), as they are on disk, and `striker`, the fight3d kind its row is. fight3d's numbers are fight3d's own,
// so the page knows them and their ranges itself: a strike's `world.fight3d.kinds.<striker>.strikes.<clip>`,
// `{ damage, knock, stop }`, and each struck kind's (every kind of `world.fight3d.kinds` that gives no `strikes`)
// `stop`, `pace`, `drag`, `large`, `home`, `recover`, its `jolt`'s `stiffness`, `damping`, `gain` and `most` and its
// `knockdown`'s `from`, `knock`, `drag`, `lie` and `stop` (`plugins/fight3d/fight3d.sim.ts`). `&body=<kind>` opens one body and
// `&strike=<activity>.<motion>` one strike; the page keeps them in its address.
//
// A strike is a motion of the body's motion3d file whose first clip has a `blow` window in the rig (its markers). Its
// chain is the presses that reach it from standing: the motion itself, and before it, while the motion's `from`
// names only strikes, the first strike of its `from`, and so on back.
//
// The stage is the game. The page boots the game's manager on the summary's scene and makes one page on it over a
// loopback, as the game's `index.html` does, stepped on the page's clock, at the game speed picked, so the body, what
// it fights, melee3d's blows and the game's own reactions to them are the game's. Nothing stands in for any of it.
// **Strike** sends the chain's presses to the body's row (`press <key>`, as the game's own look sends a key): the
// first at once, each next one as the body begins the one before it, so the game's own buffer holds it until that
// motion's cancel point. **Back to the start** boots the scene again, as edited here. The camera is the page's own
// orbit round the body, which goes with it.
//
// A number changed is the file written, as far as the game knows: the page hands the loader the rig or the motion
// file as edited here (`loader.sim.ts`'s `written`, then the page's loader's `written`), and lays fight3d's numbers
// as edited here into the running scene's `world.fight3d.kinds`, so the truth and the page play the next strike by
// them, as they do when the files are written while the game runs.
//
// The right column is the strike picked:
//   Its time     the clip's `ms`, how long it plays whatever its length (motion3d's Speed), or its own length; and,
//                read off motion3d as it plays it, when it strikes, when its blow opens and closes, and when it ends,
//                in milliseconds from its first frame
//   Its speed    the clip's `rate` ramp, a point a line (its time in the clip, seconds, "NN%" or a moment, and its
//                speed), drawn over the clip with the blow window and the strike; with an `ms`, the ramp is the
//                shape and the speeds drawn are the ones it plays at
//   Its blow     the `blow` window's two times, and the limb its strike is read by
//   Its clip     the clip the motion plays, any of the rig's clips with a blow window
//   Its warp     the motion's warp onto its target: how far it reaches, how short of the target it lands, its
//                accel and its turn
//   fight3d's    the strike's numbers, `world.fight3d.kinds.<striker>.strikes.<clip>`: its damage, its knockback
//                (m/s) and the striker's hitstop (s); a clip the striker gives none for is shown so, and given
//                some (Save writes the entry whole)
// The left column's readout is each strike played, timed in the game's steps, and under the strikes, each body it
// strikes, every kind of `world.fight3d.kinds` that gives no `strikes`: how many blows its rows have taken (their
// `hits`), and its hitstop, frozen pace, knockback drag, large reaction from, walks home from, walks home after
// (`recover`) and, where it gives a `jolt`, the jolt's stiffness, damping, gain and most, and where it gives a
// `knockdown`, the damage it is knocked down from, its launch, slide drag, time lying and hitstop.
//
// **Save to game** sends each value changed (`POST /api/fight3d/<game>`), set in place in its file, a value taken
// out taken out of it; **Revert** reads the files again. A file written on disk by anything else is read again when
// nothing here is unsaved.
//
// `window.__workshop` is `{ plugins, truth, page, edited, strike, frame }`, for driving the page from a console:
// `frame()` is one frame, which a window behind others, given none by the browser, is stepped with, and `strike()`
// plays the strike picked.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { boot } from '#engine/engine.ts'
import { accept, link, load, manager, scene, view } from '#addons/scenemanager/scenemanager.addon.ts'
import { loopback } from '#addons/loopback/loopback.addon.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { blowOf, clipOf, playKind, rateAt, realSeconds, rigOf, secondsIn, timesOf, type Time } from '#plugins/motion3d/motion3d.play.ts'

type Json = any
type Path = (string | number)[]
type OnDisk = { file: string; url: string; text: string }
type Found = { scene: string; scenes: string[]; kind: string; rig: OnDisk; motion: OnDisk; measured?: string; fight3d: { file: string; text: string }; striker?: string }
type Summary = { game: string; bodies: Found[] }
// A number of fight3d's: its key, in its entry or in the entry's object `in` (a struck kind's `jolt`).
type Number_ = { key: string; label: string; unit: string; min: number; max: number; step: number; in?: string }
type Which = 'rig' | 'motion' | 'scene'
type Strike = { activity: string; motion: string }

const LIMBS = ['handL', 'handR', 'footL', 'footR']
// fight3d's numbers (`plugins/fight3d/fight3d.sim.ts`): a strike's, and a struck body's.
const STRIKE: Number_[] = [
  { key: 'damage', label: 'damage', unit: '', min: 0, max: 100, step: 1 },
  { key: 'knock', label: 'knockback', unit: 'm/s', min: 0, max: 20, step: 0.1 },
  { key: 'stop', label: 'hitstop', unit: 's', min: 0, max: 0.5, step: 0.01 },
]
const STRUCK: Number_[] = [
  { key: 'stop', label: 'hitstop', unit: 's', min: 0, max: 0.5, step: 0.01 },
  { key: 'pace', label: 'frozen pace', unit: '×', min: 0, max: 1, step: 0.01 },
  { key: 'drag', label: 'knockback drag', unit: '1/s', min: 0.5, max: 40, step: 0.5 },
  { key: 'large', label: 'large from', unit: 'dmg', min: 0, max: 100, step: 1 },
  { key: 'home', label: 'walks home from', unit: 'm', min: 0, max: 2, step: 0.01 },
  { key: 'recover', label: 'walks home after', unit: 's', min: 0, max: 2, step: 0.05 },
  { key: 'stiffness', in: 'jolt', label: 'jolt stiffness', unit: '1/s²', min: 10, max: 600, step: 1 },
  { key: 'damping', in: 'jolt', label: 'jolt damping', unit: '1/s', min: 0, max: 60, step: 0.5 },
  { key: 'gain', in: 'jolt', label: 'jolt gain', unit: 'rad/m²s', min: 0, max: 2, step: 0.01 },
  { key: 'most', in: 'jolt', label: 'jolt most', unit: 'rad', min: 0, max: 1.5, step: 0.01 },
  { key: 'from', in: 'knockdown', label: 'knocked down from', unit: 'dmg', min: 0, max: 100, step: 1 },
  { key: 'knock', in: 'knockdown', label: 'knockdown launch', unit: 'm/s', min: 0, max: 30, step: 0.1 },
  { key: 'drag', in: 'knockdown', label: 'knockdown slide drag', unit: '1/s', min: 0.5, max: 40, step: 0.5 },
  { key: 'lie', in: 'knockdown', label: 'lies for', unit: 's', min: 0, max: 10, step: 0.1 },
  { key: 'stop', in: 'knockdown', label: 'knockdown hitstop', unit: 's', min: 0, max: 0.5, step: 0.01 },
]
// A struck number's path under its kind's entry.
const under = (n: Number_): Path => (n.in ? [n.in, n.key] : [n.key])
// Where fight3d's kinds are in the scene file.
const KINDS: Path = ['world', 'fight3d', 'kinds']
const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T
const view3d = $('#view')
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e: HTMLElementTagNameMap[K] = document.createElement(tag)
  Object.assign(e, props)
  e.append(...kids)
  return e
}
function say(text: string, how: '' | 'ok' | 'bad' | 'dirty' = '') {
  const s = $('#state')
  s.textContent = text
  s.className = how
}
const fail = (e: unknown) => { const b = $('#error'); b.textContent = e instanceof Error ? e.message : String(e); b.style.display = 'block' }
const clearFail = () => { $('#error').style.display = 'none' }
async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init)
  const body = await r.json()
  if (!r.ok) throw new Error(body.error ?? `${url}: ${r.status}`)
  return body as T
}
const at = (root: Json, path: Path): Json => path.reduce((o, k) => o?.[k], root)
const put = (root: Json, path: Path, v: Json) => {
  let o = root
  for (const k of path.slice(0, -1)) o = o[k] ??= {}
  if (v === undefined) delete o[path[path.length - 1]]
  else o[path[path.length - 1]] = v
}
const same = (a: Json, b: Json) => JSON.stringify(a) === JSON.stringify(b)
const ms = (s: number) => `${Math.round(s * 1000)} ms`

// ---------------------------------------------------------------- what is open

const query = new URLSearchParams(location.search)
const game = query.get('game') ?? ''
let summary: Summary | undefined
let found: Found | undefined
// The three files as they are on disk, and as edited here.
let disk: Record<Which, Json> = { rig: {}, motion: {}, scene: {} }
let edited: Record<Which, Json> = { rig: {}, motion: {}, scene: {} }
let picked: Strike | undefined
let pace = 1

const fileOfWhich = (w: Which) => (w === 'scene' ? found!.fight3d.file : found![w].file)
// fight3d's kinds as edited here; the struck kinds, every one that gives no `strikes`.
const kindsOf = (files: Record<Which, Json>): Json => at(files.scene, KINDS) ?? {}
const struckKinds = (): string[] => Object.keys(kindsOf(edited)).filter(k => !kindsOf(edited)[k]?.strikes)
// The path of the striker's numbers of a clip.
const strikePath = (clip: string): Path => [...KINDS, found!.striker!, 'strikes', clip]

// Every strike of the motion file as edited: a motion whose first clip has a blow window in the rig.
const blows = (clip: string) => Array.isArray(edited.rig.clips?.[clip]?.markers?.blow)
function strikesOf(): Strike[] {
  const out: Strike[] = []
  for (const [activity, a] of Object.entries<Json>(edited.motion.activities ?? {}))
    for (const [motion, m] of Object.entries<Json>(a.motions ?? {})) if (m.clips?.length && blows(m.clips[0])) out.push({ activity, motion })
  return out
}
const motionOfStrike = (s: Strike): Json => edited.motion.activities[s.activity].motions[s.motion]
const clipOfStrike = (s: Strike): string => motionOfStrike(s).clips[0]
// The chain that reaches a strike from standing: back through the first strike its `from` names, while its `from`
// names only strikes.
function chainOf(s: Strike): string[] {
  const motions = edited.motion.activities[s.activity].motions
  const isStrike = (name: string) => !!motions[name]?.clips?.length && blows(motions[name].clips[0])
  const chain = [s.motion]
  for (;;) {
    const from: string[] | undefined = motions[chain[0]].from
    if (!from?.length || !from.every(isStrike)) return chain
    const before = from.find(name => !chain.includes(name))
    if (!before) return chain
    chain.unshift(before)
  }
}

// Each value the page can change, as a file and a path in it: the strike clips' time, speed, blow and limb in the
// rig; each strike's clip and warp in the motion file; fight3d's numbers of each strike clip, each number where the
// file gives the clip an entry and the entry whole where it gives none; and each struck kind's numbers.
function tracked(): { which: Which; path: Path }[] {
  const out: { which: Which; path: Path }[] = []
  const clips = new Set<string>()
  for (const s of [...strikesOfIn(disk.motion, disk.rig), ...strikesOf()]) {
    const m = at(edited.motion, ['activities', s.activity, 'motions', s.motion]) ?? at(disk.motion, ['activities', s.activity, 'motions', s.motion])
    out.push({ which: 'motion', path: ['activities', s.activity, 'motions', s.motion, 'clips'] })
    for (const k of ['reach', 'short', 'accel', 'turn']) if (m?.warp) out.push({ which: 'motion', path: ['activities', s.activity, 'motions', s.motion, 'warp', k] })
    for (const c of [at(disk.motion, ['activities', s.activity, 'motions', s.motion, 'clips', 0]), m?.clips?.[0]]) if (c) clips.add(c)
  }
  for (const c of clips) {
    for (const k of ['ms', 'rate', 'strike']) out.push({ which: 'rig', path: ['clips', c, k] })
    out.push({ which: 'rig', path: ['clips', c, 'markers', 'blow'] })
    if (found?.striker) {
      if (at(disk.scene, strikePath(c)) === undefined) out.push({ which: 'scene', path: strikePath(c) })
      else for (const n of STRIKE) out.push({ which: 'scene', path: [...strikePath(c), n.key] })
    }
  }
  for (const k of new Set([...Object.keys(kindsOf(disk)).filter(k => !kindsOf(disk)[k]?.strikes), ...struckKinds()]))
    for (const n of STRUCK) out.push({ which: 'scene', path: [...KINDS, k, ...under(n)] })
  const seen = new Set<string>()
  return out.filter(t => { const k = `${t.which}:${JSON.stringify(t.path)}`; if (seen.has(k)) return false; seen.add(k); return true })
}
function strikesOfIn(motion: Json, rig: Json): Strike[] {
  const out: Strike[] = []
  for (const [activity, a] of Object.entries<Json>(motion.activities ?? {}))
    for (const [m, mo] of Object.entries<Json>(a.motions ?? {})) if (mo.clips?.length && Array.isArray(rig.clips?.[mo.clips[0]]?.markers?.blow)) out.push({ activity, motion: m })
  return out
}
function edits(): { file: string; path: Path; value?: Json }[] {
  return tracked().filter(t => !same(at(disk[t.which], t.path), at(edited[t.which], t.path)))
    .map(t => ({ file: fileOfWhich(t.which), path: t.path, ...(at(edited[t.which], t.path) !== undefined ? { value: at(edited[t.which], t.path) } : {}) }))
}
const changedStrike = (s: Strike) => {
  const c = clipOfStrike(s), was = at(disk.motion, ['activities', s.activity, 'motions', s.motion])
  return !same(was, motionOfStrike(s)) || !same(disk.rig.clips?.[c], edited.rig.clips?.[c]) || (!!found?.striker && !same(at(disk.scene, strikePath(c)), at(edited.scene, strikePath(c))))
}
function told() {
  const n = edits().length
  if (n) say(`${n} value${n === 1 ? '' : 's'} changed`, 'dirty')
  else say('as the files are', 'ok')
  $<HTMLButtonElement>('#save').disabled = !n
  $<HTMLButtonElement>('#revert').disabled = !n
  for (const b of $('#strikes').children) {
    const [activity, motion] = (b as HTMLElement).dataset.strike!.split('.')
    b.classList.toggle('changed', changedStrike({ activity, motion }))
  }
}
function address() {
  const q = new URLSearchParams({ game })
  if (found) q.set('body', found.kind)
  if (picked) q.set('strike', `${picked.activity}.${picked.motion}`)
  history.replaceState(null, '', `${location.pathname}?${q}`)
}

// ---------------------------------------------------------------- an edit, played

// fight3d's numbers as edited here laid into the running scene's world, which its rules read each step.
function lay() {
  if (!truth || !found) return
  const w = scene(manager(truth), found.scene).world
  w.fight3d.kinds = structuredClone(kindsOf(edited))
}
// The files handed to the game as edited here, as files written while it runs.
const stale = new Set<Which>()
let flushing = false
async function flush() {
  if (flushing || !found) return
  flushing = true
  try {
    while (stale.size) {
      const w = [...stale][0]
      stale.delete(w)
      if (w === 'scene') { lay(); continue }
      written(found[w].url, JSON.stringify(edited[w]))
      if (P) await P.loader.written(found[w].url)
    }
  } finally {
    flushing = false
  }
}
// A value set as edited here, handed to the game, and the columns shown again.
function change(which: Which, path: Path, value: Json, redraw = true) {
  put(edited[which], path, value)
  stale.add(which)
  flush().catch(fail)
  told()
  if (redraw) numbers()
}

// ---------------------------------------------------------------- the columns

function picks() {
  const list = $('#strikes')
  const all = strikesOf()
  if (picked && !all.some(s => s.activity === picked!.activity && s.motion === picked!.motion)) picked = undefined
  picked ??= all[0]
  list.replaceChildren(...all.map(s => {
    const m = motionOfStrike(s)
    const chain = chainOf(s).map(name => edited.motion.activities[s.activity].motions[name].press ?? '?').join(', ')
    const b = el('button', {
      className: picked && s.activity === picked.activity && s.motion === picked.motion ? 'on' : '',
      onclick: () => { picked = s; picks(); numbers(); address(); told() },
    }, `${s.motion} · ${m.clips[0]}`, el('span', { className: 'chain', textContent: `${s.activity}: ${chain}` }))
    b.dataset.strike = `${s.activity}.${s.motion}`
    return b
  }))
  if (!all.length) list.replaceChildren(el('div', { className: 'say', textContent: `${found?.kind}'s motion file has no motion whose clip has a blow window.` }))
}

// A number with a slider and a box, `get` and `set` its value now; `changed` whether it differs from the file.
function numberLine(label: string, unit: string, min: number, max: number, step: number, get: () => number | undefined, setTo: (n: number) => void, changed: boolean): HTMLElement {
  const v = get()
  const row = el('div', { className: `line${changed ? ' changed' : ''}` })
  const slide = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(v ?? min) })
  const box = el('input', { type: 'number', step: String(step), value: v === undefined ? '' : String(v) })
  slide.oninput = () => { box.value = slide.value; setTo(Number(slide.value)) }
  box.onfocus = () => box.select()
  box.onchange = () => {
    const n = Number(box.value)
    if (box.value.trim() === '' || !Number.isFinite(n)) { box.value = v === undefined ? '' : String(get()); return }
    slide.value = String(n)
    setTo(n)
  }
  row.append(el('span', { className: 'lab', textContent: label }), slide, box, el('span', { className: 'unit', textContent: unit }))
  return row
}
// A time in a clip as the rig writes it: seconds, "NN%" or a moment, typed as text.
const timeOf = (text: string): Time => (/^-?\d+(\.\d+)?$/.test(text.trim()) ? Number(text) : text.trim())
function timeBox(get: () => Time, setTo: (t: Time) => void): HTMLInputElement {
  const box = el('input', { type: 'text', value: String(get()) })
  box.onchange = () => { if (box.value.trim() === '') { box.value = String(get()); return } setTo(timeOf(box.value)) }
  return box
}
const heading = (text: string, changed: boolean) => el('h3', { textContent: text, className: changed ? 'changed' : '' })

function numbers() {
  const col = $('#numbers')
  col.replaceChildren()
  if (!picked || !found) return
  const s = picked
  const motionPath: Path = ['activities', s.activity, 'motions', s.motion]
  const m = motionOfStrike(s)
  const clip = clipOfStrike(s)
  const e: Json = edited.rig.clips[clip]
  const d: Json = disk.rig.clips?.[clip] ?? {}
  const differs = (which: Which, path: Path) => !same(at(disk[which], path), at(edited[which], path))
  const dur: number | undefined = edited.rig.table?.[e.mirror ?? clip]?.dur ?? measuredDur(e.mirror ?? clip)

  // its time
  col.append(heading(`${s.motion} · ${clip}: its time`, !same(d.ms, e.ms)))
  col.append(el('div', { className: 'say', textContent: `The clip lasts ${dur === undefined ? '?' : ms(dur)} as it was made. Its time is how long it plays, whatever that is: its ramp below stays the shape of it.` }))
  const timed = el('input', { type: 'checkbox', checked: e.ms !== undefined })
  timed.onchange = () => {
    if (timed.checked) {
      // its time replaces a speed of one number; a ramp is kept as its shape
      if (typeof e.rate === 'number') put(edited.rig, ['clips', clip, 'rate'], undefined)
      change('rig', ['clips', clip, 'ms'], Math.round(playedMs(clip) ?? (dur ?? 0.3) * 1000))
    } else change('rig', ['clips', clip, 'ms'], undefined)
  }
  col.append(el('div', { className: 'line' }, el('label', {}, timed, ' plays in a time of its own')))
  if (e.ms !== undefined) col.append(numberLine('plays in', 'ms', 50, 2000, 5, () => e.ms, n => change('rig', ['clips', clip, 'ms'], n, false), !same(d.ms, e.ms)))
  else if (typeof e.rate === 'number') col.append(numberLine('speed', '×', 0.1, 4, 0.05, () => e.rate, n => change('rig', ['clips', clip, 'rate'], n, false), !same(d.rate, e.rate)))
  col.append(el('div', { className: 'readout', id: 'moments' }))

  // its speed
  const ramp: [Time, number][] | undefined = Array.isArray(e.rate) ? e.rate : undefined
  col.append(heading('its speed', !same(d.rate, e.rate)))
  col.append(el('div', { className: 'say', textContent: ramp
    ? e.ms !== undefined ? 'Its ramp: each point a time in the clip and a speed there. With a time of its own the speeds are its shape, scaled so the whole clip plays in that time; the line drawn is the speed it plays at.' : 'Its ramp: each point a time in the clip and the speed there, straight from one to the next.'
    : 'One speed all through. Give it a ramp to wind up, snap through the strike and recover.' }))
  col.append(el('canvas', { id: 'graph', width: 784, height: 300 }))
  col.append(el('div', { className: 'key', innerHTML: '<b style="background:#e0573a55">blow</b> <b style="color:#e0a33a">— strike</b> <b style="color:#5bbf7a">— speed</b> <b style="color:#d6d8dc">● point</b> <b style="color:#60c0ff">| playhead</b>' }))
  if (ramp) {
    ramp.forEach((p, i) => {
      const row = el('div', { className: 'line' })
      const speed = el('input', { type: 'number', step: '0.05', value: String(p[1]) })
      speed.onchange = () => { const n = Number(speed.value); if (!(n > 0)) { speed.value = String(p[1]); return } setRamp(clip, ramp.map((q, j) => (j === i ? [q[0], n] : q))) }
      row.append(
        el('span', { className: 'lab', textContent: `point ${i + 1}` }),
        timeBox(() => p[0], t => setRamp(clip, ramp.map((q, j) => (j === i ? [t, q[1]] : q)))),
        speed,
        el('button', { className: 'small', textContent: '×', disabled: ramp.length === 1, onclick: () => setRamp(clip, ramp.filter((_, j) => j !== i)) }),
      )
      col.append(row)
    })
    col.append(el('div', { className: 'line' },
      el('button', { className: 'small', textContent: 'Add a point', onclick: () => setRamp(clip, [...ramp, ['100%', ramp[ramp.length - 1][1]]]) }),
      el('button', { className: 'small', textContent: 'One speed all through', onclick: () => change('rig', ['clips', clip, 'rate'], undefined) }),
    ))
  } else {
    col.append(el('div', { className: 'line' }, el('button', { className: 'small', textContent: 'Give it a ramp', onclick: () => {
      const one = typeof e.rate === 'number' ? e.rate : 1
      setRamp(clip, [[0, one], ['strike-0.1', one], ['strike+0.1', one], ['100%', one]])
    } })))
  }

  // its blow
  const blow: [Time, Time] = e.markers.blow
  col.append(heading('its blow', !same(d.markers?.blow, e.markers.blow) || !same(d.strike, e.strike)))
  col.append(el('div', { className: 'say', textContent: 'The window its blow lands in, each end a time in the clip, and the limb its strike is read by: the fastest of the hands and feet when none is named.' }))
  col.append(el('div', { className: 'line' }, el('span', { className: 'lab', textContent: 'opens' }), timeBox(() => blow[0], t => change('rig', ['clips', clip, 'markers', 'blow'], [t, blow[1]]))))
  col.append(el('div', { className: 'line' }, el('span', { className: 'lab', textContent: 'closes' }), timeBox(() => blow[1], t => change('rig', ['clips', clip, 'markers', 'blow'], [blow[0], t]))))
  const limb = el('select', {}, el('option', { value: '', textContent: 'the fastest', selected: e.strike === undefined }), ...LIMBS.map(l => el('option', { value: l, textContent: l, selected: e.strike === l })))
  limb.onchange = () => change('rig', ['clips', clip, 'strike'], limb.value || undefined)
  col.append(el('div', { className: `line${!same(d.strike, e.strike) ? ' changed' : ''}` }, el('span', { className: 'lab', textContent: 'strikes with' }), limb))

  // its clip
  col.append(heading('its clip', differs('motion', [...motionPath, 'clips'])))
  const clips = Object.keys(edited.rig.clips).filter(blows)
  const pick = el('select', {}, ...clips.map(c => el('option', { value: c, textContent: `${c}${edited.rig.clips[c].file ? ` (${String(edited.rig.clips[c].file).split('/').pop()!.replace(/\.fbx$/, '')})` : ''}`, selected: c === clip })))
  pick.onchange = () => change('motion', [...motionPath, 'clips'], [pick.value, ...m.clips.slice(1)])
  col.append(el('div', { className: 'line' }, el('span', { className: 'lab', textContent: 'plays' }), pick))

  // its warp
  if (m.warp) {
    const w = (k: string): Path => [...motionPath, 'warp', k]
    col.append(heading('its warp', differs('motion', [...motionPath, 'warp'])))
    col.append(el('div', { className: 'say', textContent: `Bent onto its target until its ${m.warp.until ?? 'end'}.` }))
    col.append(numberLine('reaches', 'm', 0, 3, 0.05, () => m.warp.reach, n => change('motion', w('reach'), n, false), differs('motion', w('reach'))))
    col.append(numberLine('lands short by', 'm', 0, 2, 0.01, () => m.warp.short, n => change('motion', w('short'), n, false), differs('motion', w('short'))))
    col.append(numberLine('accel', 'm/s²', 0, 200, 1, () => m.warp.accel, n => change('motion', w('accel'), n, false), differs('motion', w('accel'))))
    col.append(numberLine('turn', '°', 0, 180, 1, () => m.warp.turn, n => change('motion', w('turn'), n, false), differs('motion', w('turn'))))
  }

  // fight3d's numbers of it
  const striker = found.striker
  if (!striker) {
    col.append(heading('fight3d', false), el('div', { className: 'say', textContent: `No kind of world.fight3d.kinds that gives strikes is drawn as ${found.kind}.` }))
    return
  }
  const base = strikePath(clip)
  const entry = at(edited.scene, base)
  const kind = kindsOf(edited)[striker]
  col.append(heading(`fight3d · ${striker} · ${clip}`, differs('scene', base)))
  if (entry === undefined) {
    col.append(el('div', { className: 'say', textContent: `world.fight3d.kinds.${striker}.strikes gives ${clip} no numbers: fight3d throws when it lands. Give it some, and Save writes its entry.` }))
    const was = at(edited.scene, strikePath(at(disk.motion, [...motionPath, 'clips', 0])))
    const like = was ?? Object.values<Json>(kind.strikes ?? {})[0]
    col.append(el('div', { className: 'line' }, el('button', {
      className: 'small',
      textContent: was ? 'Give it the numbers of the clip it played' : like ? `Give it the numbers of ${Object.keys(kind.strikes)[0]}` : 'Give it numbers',
      onclick: () => change('scene', base, like ? structuredClone(like) : { damage: STRIKE[0].min, knock: STRIKE[1].min }),
    })))
    return
  }
  col.append(el('div', { className: 'say', textContent: `Its damage, the knockback its blow pushes with, and the striker's hitstop when it lands: with none, the kind's ${kind.stop} s.` }))
  for (const n of STRIKE) {
    const line = numberLine(n.label, n.unit, n.min, n.max, n.step, () => entry[n.key], v => change('scene', [...base, n.key], v, false), differs('scene', [...base, n.key]))
    if (n.key === 'stop' && entry.stop !== undefined) line.append(el('button', { className: 'small', textContent: '×', title: 'the kind\'s hitstop', onclick: () => change('scene', [...base, 'stop'], undefined) }))
    col.append(line)
  }
}

// The bodies the striker strikes: each kind of `world.fight3d.kinds` that gives no `strikes`, its rows' hits, and
// its numbers.
function struck() {
  const box = $('#struck')
  box.replaceChildren()
  for (const kind of struckKinds()) {
    const entry = kindsOf(edited)[kind]
    const base: Path = [...KINDS, kind]
    box.append(heading(`struck · ${kind}`, !same(at(disk.scene, base), entry)))
    box.append(el('div', { className: 'readout', id: `hits-${kind}` }))
    // a jolt's or a knockdown's numbers only where the kind gives one: a jolt without its `limbs` turns nothing
    for (const n of STRUCK.filter(n => !n.in || entry[n.in])) {
      const path: Path = [...base, ...under(n)]
      let line: HTMLElement
      line = numberLine(n.label, n.unit, n.min, n.max, n.step, () => at(entry, under(n)), v => {
        change('scene', path, v, false)
        line.classList.toggle('changed', !same(at(disk.scene, path), at(edited.scene, path)))
      }, !same(at(disk.scene, path), at(entry, under(n))))
      box.append(line)
    }
  }
}
// How many blows each struck kind's rows have taken, off the page's rows.
function hits() {
  for (const kind of struckKinds()) {
    const out = document.getElementById(`hits-${kind}`)
    if (!out) continue
    const rows = ((P?.wire.rows ?? []) as Json[]).filter(r => r.kind === kind)
    out.textContent = rows.length ? rows.map(r => `${kind} ${r.id}: ${r.data.hits ?? 0} hits${r.data.stop > 0 ? ', frozen' : ''}`).join('\n') : `no ${kind} in the scene`
  }
}

function setRamp(clip: string, ramp: [Time, number][]) {
  if (typeof edited.rig.clips[clip].rate === 'number' && edited.rig.clips[clip].ms !== undefined) put(edited.rig, ['clips', clip, 'rate'], undefined)
  change('rig', ['clips', clip, 'rate'], ramp)
}

// ---------------------------------------------------------------- read off the game

// The body's row the page draws, and the rows of what it fights.
const heroOf = (): Json | undefined => (P?.wire.rows as Json[] | undefined)?.find(r => playKind(r) === found?.kind && typeof r.data.motion !== 'undefined')
// The clip's length as the bake measured it, off the page's rig.
function measuredDur(clip: string): number | undefined {
  try { return P ? rigOf(P.wire, found!.kind).table[clip]?.dur : undefined } catch { return undefined }
}
// How long the clip plays as motion3d plays it now, in ms.
function playedMs(clip: string): number | undefined {
  const me = heroOf()
  if (!me) return undefined
  const c = clipOf(rigOf(P.wire, found!.kind), clip)
  return realSeconds(P.wire, me, c, 0, c.dur) * 1000
}

// The moments of the strike picked as motion3d plays it, and the graph of its speed over the clip.
function drawn() {
  const out = $('#moments'), cv = $<HTMLCanvasElement>('#graph')
  const me = heroOf()
  if (!picked || !me || !out || !cv) return
  const clip = clipOfStrike(picked)
  let c, times, strike
  try {
    c = clipOf(rigOf(P.wire, found!.kind), clip)
    times = timesOf(P.wire, me, clip)
    strike = blowOf(P.wire, me, clip)
  } catch (e) {
    out.textContent = (e as Error).message
    return
  }
  const real = (t: number) => realSeconds(P.wire, me, c, 0, t)
  const win = times.windows.find(w => w.name === 'blow')!
  out.innerHTML = [
    `strikes at <span class="ok">${ms(real(strike.t))}</span>, with ${strike.limb}`,
    `its blow open from ${ms(real(win.from))} to ${ms(real(win.to))}`,
    `ends at ${ms(real(c.dur))}${c.ms !== null ? ` <span class="dim">(its time ${c.ms} ms)</span>` : ''}`,
  ].join('\n')
  const g = cv.getContext('2d')!
  const W = cv.width, H = cv.height, pad = 36
  g.clearRect(0, 0, W, H)
  const N = 200
  const speeds = Array.from({ length: N + 1 }, (_, i) => rateAt(P.wire, me, c, (c.dur * i) / N))
  const top = Math.max(...speeds) * 1.15 || 1
  const x = (t: number) => pad + ((W - pad * 1.5) * t) / c.dur
  const y = (v: number) => H - pad - ((H - pad * 1.6) * v) / top
  g.fillStyle = '#e0573a55'
  g.fillRect(x(win.from), y(top), x(win.to) - x(win.from), y(0) - y(top))
  g.strokeStyle = '#2c2f35'
  g.lineWidth = 2
  g.beginPath(); g.moveTo(pad, y(0)); g.lineTo(W - pad / 2, y(0)); g.moveTo(pad, y(0)); g.lineTo(pad, y(top)); g.stroke()
  g.fillStyle = '#8a8f98'
  g.font = '20px ui-monospace, monospace'
  g.fillText(`${top.toFixed(1)}×`, 2, y(top) + 16)
  g.fillText('0', 14, y(0))
  g.fillText(`${c.dur.toFixed(2)} s of clip`, W - 190, H - 6)
  g.strokeStyle = '#e0a33a'
  g.beginPath(); g.moveTo(x(strike.t), y(0)); g.lineTo(x(strike.t), y(top)); g.stroke()
  g.strokeStyle = '#5bbf7a'
  g.lineWidth = 3
  g.beginPath()
  speeds.forEach((v, i) => { const px = x((c.dur * i) / N); if (i) g.lineTo(px, y(v)); else g.moveTo(px, y(v)) })
  g.stroke()
  g.fillStyle = '#d6d8dc'
  for (const [i, p] of (c.ramp ?? []).entries()) {
    const t = secondsIn(P.wire, me, clip, `rate point ${i}`, p.at)
    g.beginPath(); g.arc(x(t), y(rateAt(P.wire, me, c, t)), 6, 0, Math.PI * 2); g.fill()
  }
  if (me.data.clip === clip) {
    g.strokeStyle = '#60c0ff'
    g.lineWidth = 2
    g.beginPath(); g.moveTo(x(me.data.clipT), y(0)); g.lineTo(x(me.data.clipT), y(top)); g.stroke()
  }
}

// ---------------------------------------------------------------- playing a strike

// The strike being played: its chain, how far through it the presses are, and what it did, timed in steps.
let playing: { strike: Strike; chain: string[]; sent: number; began: number | null; waited?: number; met: string[]; lines: string[] } | undefined
const did: string[] = []
function strike() {
  if (!picked || !P) return
  const me = heroOf()
  if (!me) return
  playing = { strike: picked, chain: chainOf(picked), sent: 0, began: null, met: [], lines: [] }
}
// Each step of the game: the next press sent as the body begins the one before it; the strike timed in the game's
// own steps, read off the scene's own rows after each step (the page's copy is only as new as its last frame,
// which may have run several steps): from the step its clip began, which already moved its playhead, to the step
// it is left, on which its playhead reached the end, both counted; each body its swing meets, and when.
function follow() {
  const child = scene(manager(truth), found!.scene)
  const me = (child.rows as Json[]).find(r => playKind(r) === found!.kind && typeof r.data.motion !== 'undefined')
  if (!playing || !me) return
  const p = playing
  const motions = edited.motion.activities[p.strike.activity].motions
  const target = p.chain[p.chain.length - 1]
  const press = (name: string) => P.wire.send(me.id, 'press', motions[name].press)
  if (p.sent === 0) { press(p.chain[0]); p.sent = 1 }
  else if (p.sent < p.chain.length && me.data.motion === p.chain[p.sent - 1]) { press(p.chain[p.sent]); p.sent++ }
  const dt: number = P.wire.scene.prefabs.engine.dt
  // what the swing before it met is not this strike's
  const n: number = child.n
  // the steps it has played, this one counted
  const since = () => ms((n - p.began! + 1) * dt)
  if (me.data.motion === target && p.began === null) { p.began = n; p.met = [...(me.data.struck ?? [])] }
  if (p.began !== null) {
    for (const key of (me.data.struck ?? []) as string[]) if (!p.met.includes(key)) {
      p.met.push(key)
      const [id, part] = key.split(':')
      const row = (child.rows as Json[]).find(r => r.id === Number(id))
      p.lines.push(`  met ${row?.kind ?? id}'s ${part} at ${since()}`)
    }
    if (me.data.motion !== target) {
      const asked = clipOf(rigOf(P.wire, found!.kind), clipOfStrike(p.strike)).ms
      did.unshift([`${p.strike.motion} · ${clipOfStrike(p.strike)}: played ${since()}${asked !== null ? ` (its time ${asked} ms)` : ''}`, ...(p.lines.length ? p.lines : ['  met nothing'])].join('\n'))
      did.splice(12)
      $('#did').textContent = did.join('\n')
      playing = undefined
      if ($<HTMLInputElement>('#keep').checked) strike()
    }
  } else if (p.sent === p.chain.length && n - (p.waited ??= n) > Math.round(2 / dt)) {
    did.unshift(`${p.strike.motion}: the body never began it; it is ${me.data.motion}`)
    $('#did').textContent = did.join('\n')
    playing = undefined
  }
}

// ---------------------------------------------------------------- the stage: the game's own scene

let P: Json
let truth: Json
let page: Json
let canvas: HTMLCanvasElement | undefined
const eye = new THREE.PerspectiveCamera()
let orbit: OrbitControls | undefined
let framed = false
const was = new THREE.Vector3()
let size = [0, 0]

// Before each frame is drawn: the canvas fitted and the camera put round the body, going with it.
function before() {
  const r3 = P.render3d
  const cam: THREE.PerspectiveCamera | undefined = r3.camera
  if (!cam || !r3.renderer) return
  const w = view3d.clientWidth, h = view3d.clientHeight
  if (w && h && (w !== size[0] || h !== size[1])) {
    size = [w, h]
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    r3.renderer.setSize(w, h)
    r3.composer?.setSize(w, h)
  }
  const me = heroOf()
  if (me && orbit) {
    const [x, y, z] = me.data.pos as number[]
    const mid = new THREE.Vector3(x, y + 1.0, z)
    if (!framed) {
      framed = true
      // from the body's side, so a strike and what it meets are seen across
      const yaw = typeof me.data.yaw === 'number' ? me.data.yaw : 0
      eye.position.set(mid.x + Math.cos(yaw) * 3.6, mid.y + 0.5, mid.z - Math.sin(yaw) * 3.6)
      orbit.target.copy(mid)
    } else {
      eye.position.add(mid).sub(was)
      orbit.target.add(mid).sub(was)
    }
    was.copy(mid)
    orbit.update()
  }
  cam.position.copy(eye.position)
  cam.quaternion.copy(eye.quaternion)
  cam.updateMatrixWorld(true)
  const lines = $<HTMLInputElement>('#lines').checked
  const world = P.wire.scene.world
  if (world.melee3d) {
    if (lines) world.melee3d.show = { colour: '#ffd040', radius: 0.012, limbs: '#60c0ff', struck: '#ff4040' }
    else delete world.melee3d.show
  }
}

function hook(plugins: Json) {
  P = plugins
  const r3 = plugins.render3d, draw = r3.afterTick.bind(r3)
  r3.afterTick = (...args: unknown[]) => {
    try { before() } catch (e) { fail(e) }
    return draw(...args)
  }
  // the right column read again off the game's own rig, now there is one
  queueMicrotask(() => { try { numbers() } catch (e) { fail(e) } })
}

let running = false
async function boots() {
  const base = new URL(`/games/${game}/`, location.href).href
  const top = await (await fetch(`${base}${game}.scene.json`)).json()
  if (top.prefabs?.scenemanager?.scenes) top.prefabs.scenemanager.entry = found!.scene
  const { sim } = await import(/* @vite-ignore */ `${base}${game}.sim.ts`)
  page?.close()
  canvas?.remove()
  P = undefined
  playing = undefined
  truth = boot(top, sim)
  await load(truth, base)
  // the files as edited here, before the scene's first step reads them
  for (const w of ['rig', 'motion'] as const) written(found![w].url, JSON.stringify(edited[w]))
  lay()
  page = view(link(loopback(accept(manager(truth)))), top, base, (me: Json) => {
    canvas = document.createElement('canvas')
    view3d.prepend(canvas)
    me.plugins.render3d.mount(canvas)
    orbit?.dispose()
    orbit = new OrbitControls(eye, canvas)
    framed = false
    size = [0, 0]
    hook(me.plugins)
  })
  return top.prefabs.engine.dt as number
}

async function build() {
  let dt = await boots()
  for (const [name, d] of Object.entries({ side: [1, 0.15, 0], front: [0, 0.15, 1], behind: [0, 0.3, -1], above: [0.001, 1, 0] }))
    $('#views').append(el('button', { textContent: name, onclick: () => {
      const me = heroOf()
      if (!orbit || !me) return
      const yaw = typeof me.data.yaw === 'number' ? me.data.yaw : 0
      const far = eye.position.distanceTo(orbit.target)
      const way = new THREE.Vector3(...d).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
      eye.position.copy(orbit.target).addScaledVector(way, far)
      orbit.update()
    } }))
  $<HTMLButtonElement>('#restart').onclick = async () => { running = false; dt = await boots(); running = true }
  let last = performance.now(), owed = 0
  // one frame at a time: a frame asked for while one still awaits the page (the console's `frame()` beside the
  // page's own loop) is skipped, so the game's first tick, which loads its shipped plugins, is never entered twice
  let busy = false
  const frame = async (now = performance.now()) => {
    if (!running || busy) { if (!running) last = now; return }
    busy = true
    owed += Math.min((now - last) / 1000, 0.25) * pace
    last = now
    try {
      while (owed >= dt) { truth.step(dt); owed -= dt; if (P) follow() }
      await page.frame(owed / dt)
      if (P) {
        drawn()
        hits()
        const me = heroOf()
        $('#hud').textContent = me ? `${found!.kind}: ${me.data.activity} ${me.data.motion}, ${me.data.clip} at ${ms(me.data.clipT)}\n${found!.scene} of ${game}, step ${truth.n}${pace !== 1 ? `, at ${pace}×` : ''}` : ''
      }
      clearFail()
    } catch (e) {
      fail(e)
    } finally {
      busy = false
    }
  }
  ;(window as Json).__workshop = { get plugins() { return P }, get truth() { return truth }, get page() { return page }, get edited() { return edited }, strike, frame }
  running = true
  const loop = async (now: number) => { await frame(now); requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
}

// ---------------------------------------------------------------- reading, saving

async function read() {
  summary = await api<Summary>(`/api/fight3d/${game}`)
  found = summary.bodies.find(b => b.kind === (found?.kind ?? query.get('body'))) ?? summary.bodies[0]
  disk = { rig: JSON.parse(found.rig.text), motion: JSON.parse(found.motion.text), scene: JSON.parse(found.fight3d.text) }
  edited = structuredClone(disk)
  $<HTMLSelectElement>('#body').replaceChildren(...summary.bodies.map(b => el('option', { value: b.kind, textContent: `${b.kind} (${b.scene})`, selected: b.kind === found!.kind })))
}
async function reread() {
  await read()
  for (const w of ['rig', 'motion', 'scene'] as Which[]) stale.add(w)
  await flush()
  picks()
  numbers()
  struck()
  told()
}

$<HTMLButtonElement>('#save').onclick = async () => {
  const list = edits()
  if (!list.length) return
  try {
    await api(`/api/fight3d/${game}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ edits: list }) })
    disk = structuredClone(edited)
    picks()
    numbers()
    struck()
    told()
  } catch (e) {
    say((e as Error).message, 'bad')
  }
}
$<HTMLButtonElement>('#revert').onclick = () => { reread().catch(fail) }
$<HTMLButtonElement>('#strike').onclick = strike
$<HTMLSelectElement>('#pace').onchange = e => { pace = Number((e.target as HTMLSelectElement).value) }
$<HTMLSelectElement>('#game').onchange = e => { location.search = `?game=${(e.target as HTMLSelectElement).value}` }
$<HTMLSelectElement>('#body').onchange = e => { location.search = `?${new URLSearchParams({ game, body: (e.target as HTMLSelectElement).value })}` }
addEventListener('beforeunload', e => { if (edits().length) e.preventDefault() })

const games = await api<string[]>('/api/games')
$<HTMLSelectElement>('#game').replaceChildren(el('option', { value: '', textContent: 'game…' }), ...games.map(g => el('option', { value: g, textContent: g, selected: g === game })))
if (!game) say('pick a game')
else {
  try {
    await read()
    const named = (query.get('strike') ?? '').split('.')
    if (named.length === 2) picked = strikesOf().find(s => s.activity === named[0] && s.motion === named[1])
    picks()
    struck()
    told()
    address()
    await build()
    numbers()
    // the files written on disk by anything else are read again when nothing here is unsaved
    new EventSource('/api/events').onmessage = async m => {
      const files = [found!.rig.file, found!.motion.file, found!.fight3d.file]
      if (!files.some(f => m.data === `changed ${f}`) || edits().length) return
      await reread()
    }
  } catch (e) {
    say((e as Error).message, 'bad')
    fail(e)
  }
}
