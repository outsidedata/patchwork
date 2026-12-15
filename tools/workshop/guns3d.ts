// The guns3d workshop's page (`/guns3d?game=<game>[&gun=<gun>][&carry=<carry>]`): the game's holder holding one of its
// guns, standing, walking and running, at moments through each clip, from fixed views. It writes nothing. A gun is held
// in the holder's `hand` by its `grip` point (`plugins/guns3d/guns3d.sheet.ts`), so the one number set per gun is its
// `grip`, in the game's guns sheet; the page draws again when that file, or a move it names, changes on disk.
//
// The stage. The game's own plugins (the loader, supershader3d, item3d, anim, guns3d, ik3d, particle3d, decal3d where
// the scene lists it, render3d) on a stand-in scene of the game's world, with one row: the sheet's holder at the
// origin facing +z, playing a body clip, holding the gun armed by guns3d's own `arm`. The page sets the row and ticks
// every plugin as the game would, then draws the views.
//
// The views. For each motion of the gun's stance (its `stance` in the sheet: standing, walking and running, the
// stance's still clip and its slowest and fastest gears straight ahead) and each moment (`MOMENTS`, a share of the clip and of the
// carry), the holder from its right side, the front and above, and the gun close from its right; the gun drawn flat
// orange so it is told from the body.
//
// The hold. Under each close view, how far each hand is from its point and the stock from the right shoulder; above
// the views, buttons that move and turn the gun's grip and support, and lift and turn the carry's `gun`, each press
// saved at once (`POST /api/guns3d/<game>`), so the page draws again with it.
//
// `window.__guns3d` is `{ P, drawn, save }`: the plugins, a promise of each view's distances, and the save.
import * as THREE from 'three'
import { type Row, type W } from '#engine/engine.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { prepared } from '#plugins/loader/loader.sim.ts'
import { loader } from '#plugins/loader/loader.plugin.ts'
import { supershader3d } from '#plugins/supershader3d/supershader3d.plugin.ts'
import { item3d } from '#plugins/item3d/item3d.plugin.ts'
import { anim } from '#plugins/anim/anim.plugin.ts'
import { ik3d } from '#plugins/ik3d/ik3d.plugin.ts'
import { particle3d } from '#plugins/particle3d/particle3d.plugin.ts'
import { render3d } from '#plugins/render3d/render3d.plugin.ts'
import { decal3d } from '#plugins/decal3d/decal3d.plugin.ts'
import { guns3d } from '#plugins/guns3d/guns3d.plugin.ts'
import { arm } from '#plugins/guns3d/guns3d.sim.ts'
import { momentOf } from '#plugins/anim/anim.sim.ts'
import type { Sheet } from '#plugins/guns3d/guns3d.sheet.ts'
import type { Move } from '#plugins/guns3d/guns3d.moves.ts'
import { unbloomed } from './drawn.ts'

type Json = any
type Summary = {
  game: string; scene: string; file: string; url: string; key: string; sheet: Sheet
  moves: Record<string, { file: string; url: string; move: Move }>
  world: Json; plugins: string[]; render3d: Json; dt: number; home: string
}
type V3 = [number, number, number]

const MOMENTS = [0, 1 / 3, 2 / 3]
const ORDER = ['loader', 'supershader3d', 'item3d', 'anim', 'guns3d', 'ik3d', 'particle3d', 'decal3d', 'render3d']
const ROW = 1
const W_ = 640, H_ = 480

const $ = (q: string) => document.querySelector(q) as HTMLElement
const fail = (e: unknown) => { const b = $('#error'); b.textContent = e instanceof Error ? (e.stack ?? e.message) : String(e); b.style.display = 'block'; console.error(e) }
const pause = () => new Promise(r => setTimeout(r, 0))
const query = new URLSearchParams(location.search)
const game = query.get('game') ?? ''

let S: Summary
let P: Json
let three: THREE.Scene
let rig: Json
let reads: Record<string, string>

// The clips the body plays in a stance: standing (the stance's `still`), walking and running (its gears straight
// ahead, the slowest and the fastest).
function motionsOf(stance: string): Record<string, string> {
  const still = momentOf(rig, stance, 'still')
  const ahead = Object.entries<Json>(rig.clips).filter(([, c]) => typeof c === 'object' && c.gear === 0 && (c.stance === undefined || c.stance === stance))
    .map(([name]) => ({ name, speed: rig.table[name].forward / rig.table[name].dur })).sort((a, b) => a.speed - b.speed)
  if (!still || !ahead.length) throw new Error(`the stance ${stance} of the holder's rig has no still clip or no gear straight ahead`)
  return { standing: still, walking: ahead[0].name, running: ahead[ahead.length - 1].name }
}

function bodyRow(clip: string, stance: string) {
  const d: Record<string, Json> = { clip, clipT: 0, blend: 1, rig: stance }
  d[reads.pos] = [0, 0, 0]
  d[reads.yaw] = 0
  d[reads.vel] = [0, 0, 0]
  d[reads.grounded] = true
  d[reads.limp] = false
  if (reads.aim) {
    const path = reads.aim.split('.')
    let o = d
    for (const f of path.slice(0, -1)) o = o[f] ??= {}
    o[path[path.length - 1]] = 0
  }
  return d
}

async function stageUp() {
  const r = await fetch(`/api/guns3d/${game}`)
  S = await r.json()
  if (!r.ok) throw new Error((S as Json).error)
  const world = structuredClone(S.world)
  if (world.particle3d?.mods) { const { solids: _s, light: _l, ...mods } = world.particle3d.mods; world.particle3d.mods = mods }
  const holder = Object.keys(S.sheet.holders)[0]
  const kind = world.anim.kinds[holder]
  if (!kind) throw new Error(`the holder ${holder} is no kind of the scene's world.anim.kinds: ${Object.keys(world.anim.kinds).join(', ')}`)
  reads = kind.reads
  world.anim.kinds = { [holder]: kind }
  world.ik3d = { kinds: {}, mods: { body: 'anim', limbs: 'guns3d' } }
  const order = ORDER.filter(n => n !== 'decal3d' || S.plugins.includes('decal3d'))
  if (world.decal3d?.mods) world.decal3d.mods = { ...world.decal3d.mods, words: ['render3d'], behaviors: ['render3d'] }
  world.scenemanager = { ...world.scenemanager, home: new URL(S.home, location.href).href }
  const scene = {
    plugins: order, world,
    prefabs: { engine: { width: W_, height: H_, dt: S.dt }, render3d: { ...unbloomed(S.render3d), camera: { fov: 30, near: 0.01, far: 500, at: [2, 1.4, 0], look: [0, 1.2, 0] } } },
  }
  await prepare({} as Json, [], world)
  P = {
    wire: { n: 1, rows: [{ id: ROW, kind: holder, data: {} }], scene, between: 1 }, loader: loader(), supershader3d: supershader3d(), item3d: item3d(), anim: anim(),
    guns3d: guns3d(), ik3d: ik3d(), particle3d: particle3d(), ...(order.includes('decal3d') ? { decal3d: decal3d() } : {}), render3d: render3d(),
  }
  P.order = order
  const canvas = document.createElement('canvas')
  $('#stage').append(canvas)
  P.render3d.mount(canvas)
  P.loader.tick(P)
  P.render3d.tick(P)
  P.render3d.ratio(1)
  P.render3d.renderer.setSize(W_, H_)
  three = P.render3d.scene
  three.background = new THREE.Color(0x0f1012)
  three.add(new THREE.HemisphereLight(0xdfe6f0, 0x4a4540, 1.6))
  const sun = new THREE.DirectionalLight(0xfff2e0, 2)
  sun.position.set(3, 6, 4)
  three.add(sun)
  P.render3d.claim('workshop')
  rig = await prepared(world, kind.rig)
  for (const name of [S.key, ...Object.keys(S.moves)]) await prepared(world, name)
}

// Every plugin ticked as the game ticks them, but for render3d's afterTick (the page draws its views itself) and
// guns3d's (it draws the gun's looks and throws, for a gun that fires, which this one never does)
function tick() {
  for (const n of P.order) P[n].tick?.(P)
  for (const n of P.order) if (n !== 'render3d' && n !== 'guns3d') P[n].afterTick?.(P)
}

const moveOf = (gun: string, role: string) => S.moves[S.sheet.guns[gun].moves[role]].move

async function hold(gun: string) {
  const row = P.wire.rows[0] as Row
  row.data = bodyRow(momentOf(rig, S.sheet.guns[gun].stance, 'still')!, S.sheet.guns[gun].stance)
  row.data.gun = { name: gun }
  arm(row, { world: P.wire.scene.world, find: () => undefined, die: () => 0.5 } as unknown as W)
  const armed = structuredClone(row.data.gun)
  for (let i = 0; i < 2000 && !P.guns3d.object(ROW); i++) { tick(); await pause() }
  if (!P.guns3d.object(ROW)) throw new Error(`the gun ${gun} was never drawn`)
  return armed
}

// The holder `k` of the way through the body clip `clip` and the carry.
function pose(gun: string, armed: Json, carry: string, clip: string, k: number) {
  const d = P.wire.rows[0].data
  d.rig = S.sheet.guns[gun].stance
  d.clip = clip
  d.clipT = k * rig.table[clip].dur
  d.blend = 1
  d.gun = { ...armed, carry, carried: carry, carryT: k * moveOf(gun, carry).length, move: '', moveT: 0, act: false, fired: [], sighted: 0 }
  tick(); tick(); tick()
  three.updateMatrixWorld(true)
}

function paint() {
  const g = P.guns3d.object(ROW) as THREE.Object3D
  const orange = new THREE.MeshLambertMaterial({ color: 0xff7a1a })
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = orange })
}

// A point of the gun (kit frame: x right, y toward the muzzle, z up) in the world, through the item's frame (y up,
// the muzzle toward -z).
function gunPoint(gun: string, point: string) {
  const [x, y, z] = S.sheet.guns[gun].points[point].at
  return (P.guns3d.object(ROW) as THREE.Object3D).localToWorld(new THREE.Vector3(x, z, -y))
}

function bone(name: string) {
  let b: THREE.Object3D | undefined
  three.traverse(o => { if (!b && o.name.endsWith(name)) b = o })
  if (!b) throw new Error(`the holder has no bone ${name}`)
  return b.getWorldPosition(new THREE.Vector3())
}

// How far off the hold is: each hand from the point it reaches (ik3d's short, right then left), and the gun's
// stock from the right shoulder's joint.
function off(gun: string) {
  const [right, left] = P.ik3d.short(ROW) ?? [NaN, NaN]
  const stock = gunPoint(gun, 'stock').distanceTo(bone('RightArm'))
  return { right, left, stock }
}

function shot(name: string, from: V3, to: V3, said = '') {
  const camera = P.render3d.camera as THREE.PerspectiveCamera
  const renderer = P.render3d.renderer as THREE.WebGLRenderer
  camera.aspect = W_ / H_
  camera.updateProjectionMatrix()
  camera.position.fromArray(from)
  camera.up.set(0, 1, 0)
  camera.lookAt(new THREE.Vector3().fromArray(to))
  renderer.render(three, camera)
  const c = document.createElement('canvas')
  c.width = W_; c.height = H_
  c.getContext('2d')!.drawImage(renderer.domElement, 0, 0, W_, H_)
  const fig = document.createElement('figure')
  const cap = document.createElement('figcaption')
  cap.innerHTML = said ? `${name}: ${said}` : name
  fig.append(c, cap)
  $('#tiles').append(fig)
}

async function open() {
  if (!game) throw new Error('the guns3d workshop needs a game: /guns3d?game=<game>')
  await stageUp()
  const guns = Object.keys(S.sheet.guns)
  const gun = query.get('gun') ?? guns[0]
  if (!S.sheet.guns[gun]) throw new Error(`${game}'s guns sheet has no gun ${gun}: its guns are ${guns.join(', ')}`)
  const carries = Object.keys(S.sheet.guns[gun].moves).filter(r => moveOf(gun, r).loop)
  const carry = query.get('carry') ?? S.sheet.guns[gun].carry
  if (!carries.includes(carry)) throw new Error(`the gun ${gun} has no carry ${carry}: its carries are ${carries.join(', ')}`)
  const link = (p: Record<string, string>) => `?${new URLSearchParams({ game, gun, carry, ...p })}`
  $('#title').textContent = `${game}: ${gun}, ${carry}`
  $('#guns').innerHTML = guns.map(g => `<a href="${link({ gun: g, carry: S.sheet.guns[g].carry })}" class="${g === gun ? 'on' : ''}">${g}</a>`).join(' ')
  $('#carries').innerHTML = carries.map(c => `<a href="${link({ carry: c })}" class="${c === carry ? 'on' : ''}">${c}</a>`).join(' ')
  const armed = await hold(gun)
  paint()
  controls(gun, carry)
  const offs: Json[] = []
  for (const [motion, clip] of Object.entries(motionsOf(S.sheet.guns[gun].stance))) for (const k of MOMENTS) {
    pose(gun, armed, carry, clip, k)
    const o = off(gun)
    offs.push({ motion, clip, k, ...o })
    const c = new THREE.Box3().setFromObject(P.guns3d.object(ROW)).getCenter(new THREE.Vector3())
    const at: V3 = [0, c.y - 0.1, 0.1]
    const when = `${motion} (${clip}), ${Math.round(k * 100)}% through`
    shot(`${when}, right side`, [-2.2, at[1] + 0.1, at[2]], at)
    shot(`${when}, front`, [0, at[1] + 0.1, at[2] + 2.2], at)
    shot(`${when}, top`, [0.01, at[1] + 2.2, at[2]], at)
    shot(`${when}, close`, [c.x - 0.9, c.y + 0.05, c.z], c.toArray() as V3,
      `right hand <b>${mm(o.right)}</b> off the grip, left hand <b>${mm(o.left)}</b> off the support, stock <b>${mm(o.stock)}</b> from the right shoulder`)
    await pause()
  }
  return offs
}

const mm = (m: number) => `${Math.round(m * 1000)} mm`
const round = (v: number[]) => v.map(x => Math.round(x * 10000) / 10000)

// Saved at once: the sheet or the move written in place, and the page drawn again by the file's change.
async function save(edits: { file: string; path: (string | number)[]; value: number[] }[]) {
  const r = await fetch(`/api/guns3d/${game}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ edits }) })
  const b = await r.json()
  if (!r.ok) fail(new Error(b.error))
}

// The hold's nudges: the gun's grip and support (kit frame, 5 mm and 5 degrees a press), and the carry's lift of the
// gun about its grip (every cue of the carry's `gun`, in the item's frame: x right, y up, z back).
function controls(gun: string, carry: string) {
  const g = S.sheet.guns[gun]
  const entry = g.moves[carry]
  const move = S.moves[entry]
  const box = $('#hold')
  const nudges: [string, number, string][] = [['left', 0, '-'], ['right', 0, '+'], ['back', 1, '-'], ['forward', 1, '+'], ['down', 2, '-'], ['up', 2, '+']]
  const lifts: [string, number, string][] = [['left', 0, '-'], ['right', 0, '+'], ['down', 1, '-'], ['up', 1, '+'], ['forward', 2, '-'], ['back', 2, '+']]
  const turns: [string, number, string][] = [['x−', 0, '-'], ['x+', 0, '+'], ['y−', 1, '-'], ['y+', 1, '+'], ['z−', 2, '-'], ['z+', 2, '+']]
  const html: string[] = []
  for (const point of ['grip', 'support']) {
    const p = g.points[point]
    html.push(`<div class="group"><b>${point}</b> <code>at ${JSON.stringify(p.at)} turn ${JSON.stringify(p.turn ?? [0, 0, 0])}</code></div>`)
    html.push(`<div class="group">${nudges.map(([n, i, sg]) => `<button data-point="${point}" data-key="at" data-i="${i}" data-by="${sg}0.005">${n}</button>`).join('')}</div>`)
    html.push(`<div class="group">${turns.map(([n, i, sg]) => `<button data-point="${point}" data-key="turn" data-i="${i}" data-by="${sg}5">${n}</button>`).join('')}</div>`)
  }
  if (move.move.gun?.length) {
    html.push(`<div class="group"><b>${carry} (${move.file.split('/').pop()})</b> <code>gun ${JSON.stringify(move.move.gun[0].slice(1, 3))}</code></div>`)
    html.push(`<div class="group">${lifts.map(([n, i, sg]) => `<button data-carry="1" data-key="1" data-i="${i}" data-by="${sg}0.01">${n}</button>`).join('')}</div>`)
    html.push(`<div class="group">${turns.map(([n, i, sg]) => `<button data-carry="1" data-key="2" data-i="${i}" data-by="${sg}5">${n}</button>`).join('')}</div>`)
  }
  box.innerHTML = html.join('')
  box.onclick = e => {
    const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null
    if (!b) return
    const i = +b.dataset.i!, by = +b.dataset.by!
    if (b.dataset.carry) {
      const k = +b.dataset.key!
      save(move.move.gun!.map((cue: Json[], n: number) => {
        const v = [...(cue[k] as number[])]
        v[i] += by
        return { file: move.file, path: ['gun', n, k], value: round(v) }
      }))
    } else {
      const point = b.dataset.point!, key = b.dataset.key as 'at' | 'turn'
      const v = [...(g.points[point][key] ?? [0, 0, 0])]
      v[i] += by
      save([{ file: S.file, path: ['guns', gun, 'points', point, key], value: round(v) }])
    }
  }
}

const api = (window as Json).__guns3d = {} as Json
api.drawn = open().catch(fail)
api.save = save
Object.defineProperty(api, 'P', { get: () => P })

// a file of the game written on disk: the sheet or a move it names, drawn again
new EventSource('/api/events').onmessage = e => {
  const file = String(e.data).replace(/^changed /, '')
  if (S && (file === S.file || Object.values(S.moves).some(m => m.file === file))) location.reload()
}
