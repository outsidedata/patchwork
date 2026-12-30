// world3d's panel: the god view, on a game's dev page. A dev page hands it its lil-gui panel once, and the page's
// plugins every frame:
//
//   import { panel as world3dPanel } from '#plugins/world3d/world3d.panel.ts'
//   const world3d = world3dPanel(gui)
//   // each frame, before page.frame
//   const folder = world3d(page.client?.plugins)
//
// The `world3d` folder holds a checkbox, `god view`, and, once world3d has read the place's world file on its first
// tick, controls written straight into the world it holds (`plugins.world3d.settings()`, `world3d.sim.ts`'s `World`),
// which world3d reads every frame, so a change shows on the next frame with no rebake, and is gone on a reload or a
// rebake: the bake is the world's. `rooms` (`distance`, metres, no room further drawn, and `hops`, how many steps out
// over `connected` from the camera's room are drawn: 0 the room alone, 1 the rooms it is connected to too, 2 theirs
// too), `lamps` (the same two for which rooms' lamps shine), `areas reach` (a slider from 0 to across the place; the
// god view boxes each area kept in blue and each dropped in red), then `useGlobalSettings`, a checkbox for world3d's
// own debug switch (`plugins.world3d.useGlobalSettings`): ticked, the world's indoor look is laid in every room,
// passing over the rooms' own looks. Then two folders, `indoor look` and `outdoor look`, a control for each value of
// the world's `indoor` and `outdoor` (exposure, ambient color and intensity, sky, fog color and density, grade tint,
// saturation and contrast). The `god view` checkbox: Ticked, the screen is drawn from the god camera, a second
// three camera the panel flies, while render3d's camera stays the chase camera: world3d chooses its room, the rooms
// it draws, the room's look and the sky's light it lets in from it, as ever, and the panel only hands the renderer the god camera
// where render3d hands it its own (its `render`, which render3d's RenderPass calls too). Over it, the marks, a scene
// of the panel's own: a green see-through box of the room world3d shows (`culled().room`), a yellow one of every
// other room it draws, an arrow from the sky into the room the sky's light is let into, along the sky's key light, in its
// colour, a white circle outline, LANDMARK metres across, flat at every landmark of the place's crowd, animals and
// bugs files (`crowdOf`, `animalsOf`, `bugsOf`), and a mark at every light on the game's scene in its colour, dashed
// while it is off (`lightMarks`, `lightLines`): a small three-ring star at each; a point's reach as three rings; a
// spot's cone and its inner cone (the penumbra) out to its reach; a rectangle's outline at its size and a metre out of
// its lit face; a directional light's arrow along its light; a square round each that casts shadows. Ticked, it also turns on nav3d's drawing of the scene's graphs
// (`plugins.nav3d.graphs`), its lines where the graphs are, and unticked turns it off. While it is
// ticked the keys and the mouse fly the god camera and go no further (the panel excepted): w a s d along and across
// the view, e up, q down, Shift four times as fast, the right button dragged turns and tilts, the wheel sets the
// speed; ticking it lets go of every key and button the game was holding, and the first time it is ticked the god
// camera stands where the game's camera does. The folder is built again for each new client whose scene has
// world3d, and the folder of the client before it taken away; the frame it is built, it is handed back, so the page
// may place it, and every other frame nothing is.
//
// Under `god view`, `lighting`, a list of every lighting preset the scene can name (`world3d.scenemanager.ts`) and
// `none`, standing at the one the scene was booted with. Picking one sets `?lighting=<name>` on the page's address and
// loads the page again, so the preset is laid in before the boot; the dev page lays it in with `lighting(scene)`.
//
// Under `lighting`, `shapes3d outlines`, a checkbox, off: ticked, every shapes3d shape (the place's files of shapes
// and every row of a shapes3d kind) is outlined in the game's scene (`world3d.outlines.ts`), seen from the game's
// camera and from the god view.
//
// For a script: `outlines(on)` swaps the outlines when handed a value and says whether they are on, `god(on)` swaps when handed a value and says whether it is on, `godAt(at, look)` places the god
// camera, and `marks()` is what the marks show, `{ green, yellow, sun: { on, way }, lights }` (each light a `LightMark`), and where the god camera
// stands, `camera: { at, yaw, pitch, held, speed }`.
import type GUI from 'lil-gui'
import type { Plugins } from '#engine/browser.ts'
import { presetsOf } from './world3d.scenemanager.ts'
import { outliner } from './world3d.outlines.ts'
import { animalsOf, bugsOf, crowdOf, entry } from './world3d.sim.ts'

// A light's mark in the god view: what kind it is, where it is, the way it shines, its colour (its brightest channel
// at 1), whether it is on and casts shadows, its reach (its `distance`, UNLIMITED metres when it has none), a spot's
// cone (`angle`) and the cone its full light fills (`inner`, `angle × (1 − penumbra)`), a rectangle's `size`.
export type LightMark = {
  kind: 'point' | 'spot' | 'rect' | 'directional' | 'other'
  at: number[], way: number[] | null, colour: number[], on: boolean, shadow: boolean,
  reach?: number, angle?: number, inner?: number, size?: number[], up?: number[]
}
// a light with no `distance` drawn this far, metres
export const UNLIMITED = 5
export function lightMarks(light: any, T: any): LightMark {
  light.updateWorldMatrix(true, false)
  const at = new T.Vector3().setFromMatrixPosition(light.matrixWorld)
  const kind = light.isSpotLight ? 'spot' : light.isRectAreaLight ? 'rect' : light.isDirectionalLight ? 'directional' : light.isPointLight ? 'point' : 'other'
  let way: any = null
  if (kind === 'spot' || kind === 'directional') {
    light.target.updateWorldMatrix(true, false)
    way = new T.Vector3().setFromMatrixPosition(light.target.matrixWorld).sub(at).normalize()
  } else if (kind === 'rect') way = new T.Vector3(0, 0, -1).transformDirection(light.matrixWorld)
  const c = light.color ?? new T.Color(1, 1, 1), top = Math.max(c.r, c.g, c.b)
  const mark: LightMark = {
    kind, at: at.toArray(), way: way?.toArray() ?? null,
    colour: top > 0 ? [c.r / top, c.g / top, c.b / top] : [0, 0, 0],
    on: light.visible !== false && (light.intensity ?? 1) > 0, shadow: !!light.castShadow,
  }
  if (kind === 'point' || kind === 'spot') mark.reach = light.distance > 0 ? light.distance : UNLIMITED
  if (kind === 'spot') { mark.angle = light.angle; mark.inner = light.angle * (1 - (light.penumbra ?? 0)) }
  if (kind === 'rect') { mark.size = [light.width, light.height]; mark.up = new T.Vector3(0, 1, 0).transformDirection(light.matrixWorld).toArray() }
  return mark
}
// the line pairs that draw a light's mark, world space: a three-ring star at every light, a spot's outer and inner cone
// out to its reach, a point's reach ring, a rectangle's outline and a metre out of its lit face, a directional's arrow,
// a square round the light when it casts shadows
export function lightLines(m: LightMark, T: any): number[][] {
  const out: number[][] = []
  const at = new T.Vector3().fromArray(m.at)
  const seg = (a: any, b: any) => out.push(a.toArray(), b.toArray())
  const ring = (c: any, u: any, v: any, r: number, n = 24) => {
    for (let i = 0; i < n; i++) {
      const p = (k: number) => c.clone().addScaledVector(u, Math.cos(k / n * Math.PI * 2) * r).addScaledVector(v, Math.sin(k / n * Math.PI * 2) * r)
      seg(p(i), p(i + 1))
    }
  }
  const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1)
  ring(at, X, Y, 0.25); ring(at, Y, Z, 0.25); ring(at, Z, X, 0.25)
  const way = m.way && new T.Vector3().fromArray(m.way)
  // two directions square to `way`
  const across = (w: any) => { const u = new T.Vector3().crossVectors(w, Math.abs(w.y) > 0.9 ? X : Y).normalize(); return [u, new T.Vector3().crossVectors(w, u).normalize()] }
  if (m.kind === 'point' && m.reach) { ring(at, X, Z, m.reach, 48); ring(at, X, Y, m.reach, 48); ring(at, Y, Z, m.reach, 48) }
  if (m.kind === 'spot' && way) {
    const [u, v] = across(way)
    for (const a of [m.angle!, m.inner!]) {
      if (!(a > 0)) continue
      const end = at.clone().addScaledVector(way, m.reach! * Math.cos(a)), r = m.reach! * Math.sin(a)
      ring(end, u, v, r, 32)
      for (let i = 0; i < 8; i++) seg(at, end.clone().addScaledVector(u, Math.cos(i / 8 * Math.PI * 2) * r).addScaledVector(v, Math.sin(i / 8 * Math.PI * 2) * r))
    }
    seg(at, at.clone().addScaledVector(way, m.reach!))
  }
  if (m.kind === 'rect' && way) {
    const up = new T.Vector3().fromArray(m.up!), side = new T.Vector3().crossVectors(up, way).normalize()
    const [w, h] = m.size!.map(n => n / 2)
    const c = (a: number, b: number) => at.clone().addScaledVector(side, a * w).addScaledVector(up, b * h)
    seg(c(-1, -1), c(1, -1)); seg(c(1, -1), c(1, 1)); seg(c(1, 1), c(-1, 1)); seg(c(-1, 1), c(-1, -1))
    seg(at, at.clone().addScaledVector(way, 1))
  }
  if (m.kind === 'directional' && way) {
    const tip = at.clone().addScaledVector(way, 3), [u, v] = across(way)
    seg(at, tip)
    for (const d of [u, v, u.clone().negate(), v.clone().negate()]) seg(tip, tip.clone().addScaledVector(way, -0.6).addScaledVector(d, 0.3))
  }
  if (m.shadow) { const [u, v] = across(way ?? Y); const s = 0.4; const c = (a: number, b: number) => at.clone().addScaledVector(u, a * s).addScaledVector(v, b * s); seg(c(-1, -1), c(1, -1)); seg(c(1, -1), c(1, 1)); seg(c(1, 1), c(-1, 1)); seg(c(-1, 1), c(-1, -1)) }
  return out
}

// The page's address key the `lighting` list boots the page with.
export const LIGHTING = 'lighting'

// The preset the page's address names (`?lighting=<name>`) laid into `scene` as its `world.world3d.lightingOverrides`,
// before the page boots it: a dev page calls it on the scene it enters. With none named, the scene is left as it is.
export function lighting(scene: { world?: Record<string, any> }) {
  const name = new URLSearchParams(location.search).get(LIGHTING)
  if (!name) return
  scene.world ??= {}
  scene.world.world3d = { ...scene.world.world3d, lightingOverrides: name }
}

// a landmark's circle outline's radius, metres
const LANDMARK = 0.5

const GREEN = '#22ff55', YELLOW = '#ffd21f', KEPT = '#2fb8ff', DROPPED = '#ff3b3b'

type Shown = { green: string | undefined; yellow: string[]; sun: { on: boolean; way: number[] | null }; kept: string[]; dropped: string[]; lights?: LightMark[] }

export function panel(gui: GUI) {
  const god = {
    on: false, placed: false, speed: 8, yaw: 0, pitch: 0, held: new Set<string>(), turning: false,
    client: undefined as Plugins | undefined, camera: undefined as any, marks: undefined as any,
    shown: { green: undefined, yellow: [], sun: { on: false, way: null }, kept: [], dropped: [] } as Shown,
  }
  let folder: GUI | undefined
  let shown: Plugins | undefined
  // whether the folder holds the world's controls yet: world3d reads its world file on its first tick
  let settingsAdded = false
  let last: number | undefined
  // the shapes3d outlines: whether they are shown, and the client's outliner
  const outlines = { on: false, of: undefined as ReturnType<typeof outliner> | undefined }
  // the keys and buttons the game holds while the game's view is on, each the event that pressed it
  const pressed = new Map<string, KeyboardEvent | MouseEvent>()
  let letting = false

  // the god camera turned by its yaw and pitch, and of the game camera's field of view, shape and near
  const aim = () => {
    const r3 = god.client!.render3d, cam = god.camera
    cam.rotation.set(god.pitch, god.yaw, 0, 'YXZ')
    cam.fov = r3.camera.fov
    cam.aspect = r3.camera.aspect
    cam.near = r3.camera.near
    cam.far = r3.camera.far * 10
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  const lookAlong = (d: { x: number; y: number; z: number }) => {
    god.yaw = Math.atan2(-d.x, -d.z)
    god.pitch = Math.asin(Math.max(-1, Math.min(1, d.y)))
  }
  const toGame = () => {
    const r3 = god.client?.render3d
    if (!r3?.camera || !god.camera) return
    r3.camera.updateMatrixWorld()
    r3.camera.getWorldPosition(god.camera.position)
    lookAlong(r3.camera.getWorldDirection(new r3.THREE.Vector3()))
    god.placed = true
  }
  const swap = (on: boolean) => {
    if (on === god.on) return
    if (on) {
      // the game lets go of what it was holding, so the player does not run on
      letting = true
      for (const e of pressed.values()) dispatchEvent(e.type === 'keydown' ? new KeyboardEvent('keyup', { code: (e as KeyboardEvent).code, key: (e as KeyboardEvent).key }) : new MouseEvent('mouseup', { button: (e as MouseEvent).button }))
      letting = false
      pressed.clear()
      if (!god.placed) toGame()
    } else {
      god.held.clear()
      god.turning = false
      if (god.client?.nav3d) god.client.nav3d.graphs = false
    }
    god.on = on
  }

  // the god camera's own scene of marks, made once world3d has its rooms or its areas
  const markUp = (client: Plugins) => {
    const w3 = client.world3d, T = client.render3d.THREE
    // of the place's crowd, animals and bugs files, those its catalogue has
    const world = client.wire.scene.world!, assets = world.loader?.assets ?? {}
    const lives = ([['crowd', crowdOf], ['animals', animalsOf], ['bugs', bugsOf]] as const).filter(([part]) => entry(world, part) in assets)
    const landmarks = lives.flatMap(([, of]) => Object.values(of(client.wire).landmarks))
    let lit = false
    client.render3d.scene?.traverse((o: any) => { if (o.isLight) lit = true })
    if (!w3?.rooms().length && !w3?.areas().length && !landmarks.length && !lit) return null
    const scene = new T.Scene()
    const fill = (c: string) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.14, depthTest: false, depthWrite: false, side: T.DoubleSide, toneMapped: false })
    const line = (c: string) => new T.LineBasicMaterial({ color: c, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
    const looks = { green: [fill(GREEN), line(GREEN)], yellow: [fill(YELLOW), line(YELLOW)] }
    const shapes: Record<string, any> = { box: new T.BoxGeometry(1, 1, 1), cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 48) }
    const edges: Record<string, any> = { box: new T.EdgesGeometry(shapes.box), cylinder: new T.EdgesGeometry(shapes.cylinder, 30) }
    const rooms = new Map()
    for (const r of w3.rooms()) {
      const g = new T.Group()
      const body = new T.Mesh(shapes[r.shape], looks.yellow[0])
      const rim = new T.LineSegments(edges[r.shape], looks.yellow[1])
      body.renderOrder = 1
      rim.renderOrder = 2
      g.add(body, rim)
      g.position.fromArray(r.centre)
      g.scale.fromArray(r.size)
      g.rotation.y = r.turn
      g.visible = false
      scene.add(g)
      rooms.set(r.name, { room: r, body, rim, group: g })
    }
    // each area but the place's top, a box from its `min` to its `max`: blue while it is drawn, red when dropped
    const areaLooks = { kept: line(KEPT), dropped: line(DROPPED) }
    const areas = new Map()
    for (const a of w3.areas()) {
      if (a.parent < 0 || !a.min) continue
      const rim = new T.LineSegments(edges.box, areaLooks.kept)
      rim.position.set((a.min[0] + a.max[0]) / 2, (a.min[1] + a.max[1]) / 2, (a.min[2] + a.max[2]) / 2)
      rim.scale.set(a.max[0] - a.min[0], a.max[1] - a.min[1], a.max[2] - a.min[2])
      rim.renderOrder = 2
      rim.visible = false
      scene.add(rim)
      areas.set(a.name, rim)
    }
    // each landmark, a circle outline flat at its `at`
    const ring = new T.BufferGeometry().setFromPoints(Array.from({ length: 48 }, (_, i) => new T.Vector3(Math.cos(i / 48 * Math.PI * 2) * LANDMARK, 0, Math.sin(i / 48 * Math.PI * 2) * LANDMARK)))
    const ringLook = line('#ffffff')
    for (const l of landmarks) {
      const circle = new T.LineLoop(ring, ringLook)
      circle.position.fromArray(l.at)
      circle.renderOrder = 2
      scene.add(circle)
    }
    const arrow = new T.ArrowHelper(new T.Vector3(0, -1, 0), new T.Vector3(), 1, 0xffffff)
    const sun = new T.Mesh(new T.SphereGeometry(0.35, 16, 8), new T.MeshBasicMaterial({ depthTest: false, toneMapped: false }))
    for (const m of [arrow.line.material, arrow.cone.material]) Object.assign(m, { depthTest: false, depthWrite: false, toneMapped: false })
    arrow.renderOrder = sun.renderOrder = 3
    arrow.visible = sun.visible = false
    scene.add(arrow, sun)
    return { scene, rooms, looks, areas, areaLooks, arrow, sun, lights: new Map(), way: new T.Vector3(), colour: new T.Color() }
  }
  // the marks laid out for this frame, from what world3d showed and the sky's light it let in, and drawn over the frame
  const drawMarks = (client: Plugins) => {
    const r3 = client.render3d, w3 = client.world3d
    god.marks ??= markUp(client)
    const m = god.marks
    if (!m || !r3.renderer) return
    const s = w3.culled()
    const green: string | undefined = s?.room
    const yellow: string[] = s ? s.runs.filter((r: any) => r.drawn && r.name !== green && m.rooms.has(r.name)).map((r: any) => r.name) : []
    for (const [name, k] of m.rooms) {
      const look = name === green ? m.looks.green : yellow.includes(name) ? m.looks.yellow : null
      k.group.visible = !!look
      if (look) { k.body.material = look[0]; k.rim.material = look[1] }
    }
    // the areas: each one world3d keeps blue, each it dropped red, an area under a dropped one not marked
    const kept: string[] = s?.areas.kept ?? [], dropped: string[] = s?.areas.dropped ?? []
    for (const [name, rim] of m.areas) {
      rim.visible = kept.includes(name) || dropped.includes(name)
      rim.material = dropped.includes(name) ? m.areaLooks.dropped : m.areaLooks.kept
    }
    // the sky's light let in: on as world3d's `letIn` has it, in a room with a way out to the sky, the sky drawn; its way is the
    // sky's key light's, from the room toward the sky
    const lit = green && m.rooms.get(green).room
    const sky = lit?.outside ? client.skydome3d?.light() : undefined
    const beam = !!sky
    m.arrow.visible = m.sun.visible = beam
    if (sky) {
      m.way.copy(sky.key).normalize()
      const reach = Math.max(...lit.size) / 2 + 4
      m.colour.copy(sky.keyColor)
      const top = Math.max(m.colour.r, m.colour.g, m.colour.b)
      if (top > 0) m.colour.multiplyScalar(1 / top)
      m.sun.position.fromArray(lit.centre).addScaledVector(m.way, reach)
      m.sun.material.color.copy(m.colour)
      m.arrow.position.copy(m.sun.position)
      m.arrow.setDirection(m.way.clone().negate())
      m.arrow.setLength(reach, Math.min(1.2, reach * 0.3), Math.min(0.6, reach * 0.15))
      m.arrow.setColor(m.colour)
    }
    // every light on the game's scene: its mark drawn in its colour, dashed while it is off, gone when the light goes
    const T = r3.THREE, seen = new Set(), lights: LightMark[] = []
    r3.scene?.traverse((o: any) => {
      if (!o.isLight || o.isAmbientLight) return
      const mark = lightMarks(o, T)
      lights.push(mark)
      seen.add(o.uuid)
      let k = m.lights.get(o.uuid)
      if (!k) {
        k = new T.LineSegments(new T.BufferGeometry(), new T.LineDashedMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, dashSize: 0.15, gapSize: 0.15 }))
        k.renderOrder = 3
        k.frustumCulled = false
        m.scene.add(k)
        m.lights.set(o.uuid, k)
      }
      k.geometry.setAttribute('position', new T.Float32BufferAttribute(lightLines(mark, T).flat(), 3))
      k.computeLineDistances()
      const black = mark.colour.every(n => n === 0)
      k.material.color.setRGB(...(black ? [0.5, 0.5, 0.5] : mark.colour))
      k.material.gapSize = mark.on ? 0 : 0.15
    })
    for (const [id, k] of m.lights) if (!seen.has(id)) { m.scene.remove(k); k.geometry.dispose(); k.material.dispose(); m.lights.delete(id) }
    god.shown = { green, yellow, sun: { on: beam, way: beam ? m.way.toArray() : null }, kept, dropped, lights }
    const renderer = r3.renderer, was = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(null)
    renderer.render(m.scene, god.camera)
    renderer.autoClear = was
  }
  // each new client: the god camera made, the renderer handed it in the god view, and the marks drawn after render3d
  const godUp = (client: Plugins) => {
    const r3 = client.render3d
    if (god.client === client || !r3?.renderer || !r3.camera) return
    god.client = client
    god.camera = new r3.THREE.PerspectiveCamera()
    god.marks = null
    god.placed = false
    if (god.on) toGame()
    const render = r3.renderer.render
    r3.renderer.render = function (scene: unknown, camera: unknown) {
      if (god.on && camera === r3.camera) { aim(); return render.call(this, scene, god.camera) }
      return render.call(this, scene, camera)
    }
    const after = r3.afterTick
    r3.afterTick = function (plugins: Plugins) {
      const out = after.call(this, plugins)
      if (god.on) { aim(); drawMarks(client) }
      return out
    }
  }
  // the god camera flown by the keys held, for `secs` seconds
  const fly = (secs: number) => {
    if (!god.on || !god.camera) return
    const k = god.held, cam = god.camera
    const go = (a: string, b: string) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0)
    const v = god.speed * (k.has('ShiftLeft') || k.has('ShiftRight') ? 4 : 1) * secs
    const along = go('KeyW', 'KeyS'), across = go('KeyD', 'KeyA'), up = go('KeyE', 'KeyQ')
    const cp = Math.cos(god.pitch)
    cam.position.x += (-Math.sin(god.yaw) * cp * along + Math.cos(god.yaw) * across) * v
    cam.position.y += (Math.sin(god.pitch) * along + up) * v
    cam.position.z += (-Math.cos(god.yaw) * cp * along - Math.sin(god.yaw) * across) * v
  }
  // caught on the way down, before the player plugin's listeners on the window hear it
  for (const type of ['keydown', 'keyup', 'mousedown', 'mouseup', 'mousemove', 'mouseout', 'click', 'contextmenu', 'wheel']) {
    addEventListener(type, ev => {
      if (letting || gui.domElement.contains(ev.target as Node)) return
      const e = ev as KeyboardEvent & MouseEvent & WheelEvent
      if (!god.on) {
        if (type === 'keydown') pressed.set(e.code, e)
        else if (type === 'keyup') pressed.delete(e.code)
        else if (type === 'mousedown') pressed.set(`Mouse${e.button}`, e)
        else if (type === 'mouseup') pressed.delete(`Mouse${e.button}`)
        return
      }
      if (type === 'keydown') god.held.add(e.code)
      else if (type === 'keyup') god.held.delete(e.code)
      else if (type === 'mousedown' && e.button === 2) god.turning = true
      else if (type === 'mouseup' && e.button === 2) god.turning = false
      else if (type === 'mousemove' && god.turning) {
        god.yaw -= e.movementX * 0.003
        god.pitch = Math.max(-1.55, Math.min(1.55, god.pitch - e.movementY * 0.003))
      } else if (type === 'wheel') god.speed = Math.max(0.5, Math.min(200, god.speed * (e.deltaY > 0 ? 0.8 : 1.25)))
      if (type === 'contextmenu' || type === 'wheel') e.preventDefault()
      e.stopImmediatePropagation()
    }, { capture: true, passive: false })
  }
  addEventListener('blur', () => { god.held.clear(); god.turning = false })

  const each = (plugins: Plugins | undefined): GUI | undefined => {
    const now = performance.now()
    const secs = last === undefined ? 0 : Math.min((now - last) / 1000, 0.25)
    last = now
    if (!plugins?.world3d) return
    godUp(plugins)
    if (god.on && plugins.nav3d) plugins.nav3d.graphs = true
    fly(secs)
    const made = plugins !== shown
    if (made) {
      shown?.render3d && outlines.of?.close(shown)
      shown = plugins
      outlines.of = outliner()
      settingsAdded = false
      folder?.destroy()
      folder = gui.addFolder('world3d')
      folder.add({ get 'god view'() { return god.on }, set 'god view'(v: boolean) { swap(v) } }, 'god view').listen()
      // the lighting preset the scene was booted with, and every one it can name; picking one boots the page again with it
      const sceneWorld = plugins.wire.scene.world ?? {}
      const names = ['none', ...Object.keys(presetsOf(sceneWorld))]
      const lit = { lighting: sceneWorld.world3d?.lit?.preset ?? 'none' }
      folder.add(lit, 'lighting', names).onChange((name: string) => {
        const q = new URLSearchParams(location.search)
        if (name === 'none') q.delete(LIGHTING)
        else q.set(LIGHTING, name)
        location.search = q.toString()
      })
      folder.add(outlines, 'on').name('shapes3d outlines').listen()
    }
    if (plugins.render3d?.scene) outlines.of!.tick(plugins, outlines.on)
    // the world world3d holds, once it has read it
    const world = plugins.world3d.settings()
    if (folder && !settingsAdded && world) {
      settingsAdded = true
      folder.add(world.rooms, 'distance', 1, 200, 1).name('rooms distance (m)').listen()
      folder.add(world.rooms, 'hops', 0, 8, 1).name('rooms hops (drawn)').listen()
      folder.add(world.lamps, 'distance', 1, 200, 1).name('lamps distance (m)').listen()
      folder.add(world.lamps, 'hops', 0, 8, 1).name('lamps hops (lit)').listen()
      // the slider runs from 0 to across the whole place (its top area's box), so every area can be dropped by it
      const top = plugins.world3d.areas()[0]
      const across = top?.min ? Math.ceil(Math.hypot(top.max[0] - top.min[0], top.max[1] - top.min[1], top.max[2] - top.min[2])) : world.areas.reach
      folder.add(world.areas, 'reach', 0, across, 1).name('areas reach (m)').listen()
      const w3d = plugins.world3d
      folder.add({ get useGlobalSettings() { return w3d.useGlobalSettings() }, set useGlobalSettings(v: boolean) { w3d.useGlobalSettings(v) } }, 'useGlobalSettings').listen()
      for (const which of ['indoor', 'outdoor'] as const) {
        const l = world[which]
        const f = folder.addFolder(`${which} look`)
        f.add(l, 'exposure', 0, 4, 0.01)
        f.addColor(l.ambient, 'color').name('ambient color')
        f.add(l.ambient, 'intensity', 0, 4, 0.01).name('ambient intensity')
        f.add(l, 'sky', 0, 1, 0.01)
        f.addColor(l.fog, 'color').name('fog color')
        f.add(l.fog, 'density', 0, 0.1, 0.0001).name('fog density')
        f.addColor(l.grade, 'tint').name('grade tint')
        f.add(l.grade, 'saturation', 0, 2, 0.01).name('grade saturation')
        f.add(l.grade, 'contrast', 0, 2, 0.01).name('grade contrast')
        for (const c of f.controllers) c.listen()
      }
    }
    return made ? folder : undefined
  }
  return Object.assign(each, {
    outlines: (on?: boolean) => { if (on !== undefined) outlines.on = !!on; return outlines.on },
    god: (on?: boolean) => { if (on !== undefined) swap(!!on); return god.on },
    godAt: (at: number[], look: number[]) => {
      if (!god.camera) return false
      god.camera.position.fromArray(at)
      lookAlong(new god.client!.render3d.THREE.Vector3().fromArray(look).sub(god.camera.position).normalize())
      god.placed = true
      return true
    },
    marks: () => ({ ...structuredClone(god.shown), camera: god.camera && { at: god.camera.position.toArray(), yaw: god.yaw, pitch: god.pitch, held: [...god.held], speed: god.speed } }),
  })
}
