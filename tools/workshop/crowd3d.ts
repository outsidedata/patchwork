// The crowd workshop's page (`/crowd3d?game=<game>&place=<scene>&role=<person>`): who the people of a game's
// world3d place are and what each looks like doing each thing it does, with no game running. It writes nothing.
//
// What it reads. The server's summary (`/api/crowd3d/<game>`): each scene whose world3d place has a crowd file,
// the file, each body crowd3d names with its catalogue entry, and the scene's render3d prefab. A role is a
// `person` word of the crowd file: how many people have it, its bodies (`model`, one or a list), and the verbs
// its people do, read by world3d's own `verbsOf` over the activities of the landmarks of its chains.
//
// The stage. Core's loader (its catalogue the bodies alone) and render3d with the scene's prefab, under a
// sky and a sun, on a grid of 1 m squares. Nothing else of the game is booted. Each body is the loader's
// `model` (its glb cloned with its skeleton) playing a clip of its own by three's AnimationMixer.
//   Everyone  one figure for each role, in a row, its name above it, each playing the first clip of the
//             first verb its people do that is not walking.
//   a role    each body the role is drawn as, side by side, playing the clip picked on the right; every verb
//             the role does is listed with its clips. A clip the body has not got is struck out.
//
// `window.__workshop` is `{ plugins, pick(role, clip?), everyone(), frame }` for driving the page from a console.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { loader } from '#plugins/loader/loader.plugin.ts'
import { render3d } from '#plugins/render3d/render3d.plugin.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { verbsOf, type Crowd } from '#plugins/world3d/world3d.sim.ts'

type Json = any
type Place = { scene: string; place: string; crowd: Crowd; bodies: Record<string, Json>; clips: string[]; render3d: Json; dt: number }
type Role = { person: string; count: number; models: string[]; verbs: { id: string; type: string; clips: string[] }[] }

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T
const view = $('#view')
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...kids: (Node | string)[]) {
  const e = document.createElement(tag)
  Object.assign(e, props)
  e.append(...kids)
  return e
}
const fail = (e: unknown) => { const b = $('#error'); b.textContent = e instanceof Error ? e.message : String(e); b.style.display = 'block' }
async function api<T>(url: string): Promise<T> {
  const r = await fetch(url)
  const body = await r.json()
  if (!r.ok) throw new Error(body.error ?? `${url}: ${r.status}`)
  return body as T
}

// ---------------------------------------------------------------- the roles

function rolesOf(crowd: Crowd): Role[] {
  const roles = new Map<string, Role>()
  for (const p of crowd.people) {
    const r = roles.get(p.person) ?? { person: p.person, count: 0, models: [], verbs: [] }
    r.count++
    for (const m of typeof p.model === 'string' ? [p.model] : p.model) if (!r.models.includes(m)) r.models.push(m)
    for (const chain of p.chains) for (const at of chain) for (const a of crowd.landmarks[at]?.activities ?? [])
      for (const type of ['loiter', 'transfer'] as const) for (const v of verbsOf(crowd, a, p.activities ?? {}, type))
        if (!r.verbs.some(x => x.id === v.id)) r.verbs.push({ id: v.id, type: v.type, clips: [...v.clips] })
    roles.set(p.person, r)
  }
  return [...roles.values()].sort((a, b) => b.count - a.count)
}
// What a role is shown doing in Everyone: the first clip of its first standing verb, else its first verb's.
const doing = (r: Role) => (r.verbs.find(v => v.type !== 'transfer') ?? r.verbs[0])?.clips[0] ?? 'idle'

// ---------------------------------------------------------------- what is open

const query = new URLSearchParams(location.search)
const game = query.get('game') ?? ''
let place: Place
let roles: Role[] = []
let role: Role | undefined
let clip = ''

const keep = () => {
  const q = new URLSearchParams({ game, place: place.scene })
  if (role) q.set('role', role.person)
  if (role && clip) q.set('clip', clip)
  history.replaceState(null, '', `?${q}`)
}

// ---------------------------------------------------------------- the stage

let P: Json
let orbit: OrbitControls
const shown: { root: THREE.Object3D; mixer: THREE.AnimationMixer; tag: HTMLElement; height: number }[] = []
const clipsOf = (body: string): string[] | undefined => {
  try { return (P.loader.model(body).animations as THREE.AnimationClip[]).map(a => a.name) } catch { return undefined }
}

async function build(f: Place) {
  const assets: Json = {}
  for (const [body, entry] of Object.entries(f.bodies)) if (entry) assets[body] = entry
  const world = { loader: { assets }, scenemanager: { home: new URL('/tools/workshop/', location.href).href } }
  const scene = {
    plugins: ['loader', 'render3d'], world,
    prefabs: { engine: { width: view.clientWidth, height: view.clientHeight, dt: f.dt }, render3d: { ...f.render3d, camera: { fov: 40, near: 0.05, far: 500, at: [0, 1.6, 6], look: [0, 1, 0] } } },
  }
  await prepare({}, [], world)
  P = { wire: { n: 1, rows: [], scene, between: 1 }, loader: loader(), render3d: render3d() }
  const canvas = document.createElement('canvas')
  view.prepend(canvas)
  P.render3d.mount(canvas)
  P.loader.tick(P)
  P.render3d.tick(P)
  P.render3d.ratio(devicePixelRatio)
  P.render3d.claim('workshop')
  const three = P.render3d.scene as THREE.Scene
  if (three.background === null) three.background = new THREE.Color(0x2a2d33)
  three.add(new THREE.HemisphereLight(0xdfe6f0, 0x4a4540, 1.2))
  const sun = new THREE.DirectionalLight(0xfff2e0, 2.4)
  sun.position.set(4, 8, 6)
  three.add(sun)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), P.render3d.dress(new THREE.MeshStandardMaterial({ color: 0x6f737c, roughness: 1 })))
  three.add(ground)
  const grid = new THREE.GridHelper(200, 200, 0x5a5e68, 0x4a4d55)
  grid.position.y = 0.003
  three.add(grid)
  orbit = new OrbitControls(P.render3d.camera, canvas)
  const fit = () => {
    const w = view.clientWidth, h = view.clientHeight
    if (!w || !h) return
    const cam = P.render3d.camera as THREE.PerspectiveCamera
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    P.render3d.renderer.setSize(w, h)
    P.render3d.composer?.setSize(w, h)
  }
  addEventListener('resize', fit)
  fit()
  const loop = () => { try { frame() } catch (e) { fail(e) } requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
  await Promise.all(Object.keys(assets).map(b => P.loader.load(b).catch(() => undefined)))
}

// Puts figures on the stage, one for each [body, clip, name], in a row, and frames them.
function stand(figures: [string, string, string][]) {
  const three = P.render3d.scene as THREE.Scene
  for (const s of shown) { three.remove(s.root); s.mixer.stopAllAction(); s.tag.remove() }
  shown.length = 0
  const gap = 1.8
  figures.forEach(([body, c, name], i) => {
    const x = (i - (figures.length - 1) / 2) * gap
    if (!place.bodies[body]) {
      const tag = el('div', { className: 'tag', innerHTML: `${name}<br><small style="color:var(--bad)">${body} missing</small>` })
      view.append(tag)
      const root = new THREE.Object3D(); root.position.x = x
      shown.push({ root, mixer: new THREE.AnimationMixer(root), tag, height: 1.8 })
      return
    }
    let m: { scene: THREE.Object3D; animations: THREE.AnimationClip[] }
    try { m = P.loader.model(body) } catch (e) { fail(e); return }
    const root = m.scene
    root.position.x = x
    root.traverse(o => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false })
    three.add(root)
    const mixer = new THREE.AnimationMixer(root)
    const a = m.animations.find(k => k.name === c)
    if (a) mixer.clipAction(a).play()
    const height = 1.85
    const tag = el('div', { className: 'tag', innerHTML: `${name}<br><small${a ? '' : ' style="color:var(--bad)"'}>${a ? c : `${body} has no clip ${c}`}</small>` })
    view.append(tag)
    shown.push({ root, mixer, tag, height })
  })
  const half = Math.max(1.5, figures.length * gap / 2)
  const cam = P.render3d.camera as THREE.PerspectiveCamera
  const far = half / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / Math.max(cam.aspect, 0.5) + 2
  cam.position.set(0, 1.5, Math.max(far, 3.5))
  orbit.target.set(0, 1, 0)
  orbit.update()
}

// ---------------------------------------------------------------- the columns

function columns() {
  $('#stats').textContent = `${roles.reduce((n, r) => n + r.count, 0)} people · ${roles.length} roles`
  $('#everyone').className = role ? '' : 'on'
  $('#cast').replaceChildren(...roles.map(r => {
    const missing = r.models.filter(m => !place.bodies[m])
    return el('div', { className: `role${r === role ? ' on' : ''}`, onclick: () => pick(r) },
      el('span', { className: 'count', textContent: `×${r.count}` }),
      el('div', { className: 'name', textContent: r.person }),
      el('div', { className: 'bodies', textContent: `drawn as ${r.models.join(' or ')}` }),
      el('div', { className: 'doing', textContent: `does ${r.verbs.map(v => v.id).join(', ') || 'nothing'}` }),
      ...missing.map(m => el('div', { className: 'bad', textContent: `${m} is not in the scene's crowd3d bodies` })))
  }))
  if (!role) {
    $('#verbsay').textContent = 'Everyone in the place, each playing what it does standing. Pick a role to see all its clips.'
    $('#verbs').replaceChildren()
    return
  }
  $('#verbsay').textContent = `What ${role.person} does. Pick a clip to play it on every body ${role.person} is drawn as.`
  const have = role.models.map(clipsOf)
  $('#verbs').replaceChildren(...role.verbs.map(v => el('div', { className: 'verb' },
    el('span', { className: 'id', textContent: v.id }), el('span', { className: 'type', textContent: v.type === 'transfer' ? 'walking' : 'standing' }),
    el('div', { className: 'clips' }, ...v.clips.map(c => el('span', {
      className: `clip${c === clip ? ' on' : ''}${have.some(h => h && !h.includes(c)) ? ' gone' : ''}`,
      textContent: c, onclick: () => play(c),
    }))))))
}

function everyone() {
  role = undefined
  clip = ''
  stand(roles.map(r => [r.models[0], doing(r), `${r.person} ×${r.count}`]))
  keep()
  columns()
}
function pick(r: Role, c = '') {
  role = r
  clip = c || doing(r)
  stand(r.models.map(m => [m, clip, `${r.person} as ${m}`]))
  keep()
  columns()
}
function play(c: string) { if (role) pick(role, c) }

// ---------------------------------------------------------------- the frame

const clock = new THREE.Clock()
const v = new THREE.Vector3()
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1)
  for (const s of shown) s.mixer.update(dt)
  orbit.update()
  P.loader.tick(P)
  P.render3d.tick(P)
  P.render3d.afterTick()
  const cam = P.render3d.camera as THREE.PerspectiveCamera
  for (const s of shown) {
    v.set(s.root.position.x, s.height + 0.15, s.root.position.z).project(cam)
    s.tag.style.left = `${(v.x + 1) / 2 * view.clientWidth}px`
    s.tag.style.top = `${(1 - v.y) / 2 * view.clientHeight}px`
    s.tag.style.display = v.z < 1 ? '' : 'none'
  }
  $('#hud').textContent = `${place.scene} of ${game}${shown.length ? '' : ', loading the bodies…'}`
}

// ---------------------------------------------------------------- opening

$<HTMLButtonElement>('#everyone').onclick = () => everyone()
$<HTMLSelectElement>('#game').onchange = e => { location.search = `?game=${(e.target as HTMLSelectElement).value}` }
$<HTMLSelectElement>('#place').onchange = e => { location.search = `?${new URLSearchParams({ game, place: (e.target as HTMLSelectElement).value })}` }

const games = await api<string[]>('/api/games')
$<HTMLSelectElement>('#game').replaceChildren(el('option', { value: '', textContent: 'game…' }), ...games.map(g => el('option', { value: g, textContent: g, selected: g === game })))
if (!game) $('#cast').append(el('div', { className: 'say', textContent: 'Pick a game.' }))
else {
  try {
    const s = await api<{ places: Place[] }>(`/api/crowd3d/${game}`)
    place = s.places.find(p => p.scene === query.get('place')) ?? s.places.find(p => p.crowd.people?.length) ?? s.places[0]
    $<HTMLSelectElement>('#place').replaceChildren(...s.places.map(p => el('option', { value: p.scene, textContent: `${p.scene} (${p.place}), ${p.crowd.people?.length ?? 0} people`, selected: p === place })))
    roles = rolesOf(place.crowd)
    await build(place)
    const r = roles.find(x => x.person === query.get('role'))
    if (r) pick(r, query.get('clip') ?? '')
    else everyone()
    ;(window as Json).__workshop = { get plugins() { return P }, pick: (person: string, c = '') => pick(roles.find(x => x.person === person)!, c), everyone, frame }
  } catch (e) {
    $('#cast').replaceChildren(el('div', { className: 'bad', textContent: (e as Error).message }))
    fail(e)
  }
}
