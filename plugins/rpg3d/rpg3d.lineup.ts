// lineup: a part of rpg3d (`rpg3d.sim.ts`), the classes standing on a stage while the seat picks one, as a role-playing game's
// character screen shows them. It has no server half and no row: while the seat's own `player` row (`possessed`) has
// no `class`, it draws, in render3d's overlay (drawn over the world with the depth cleared, lit by its own lights
// alone), a backdrop that darkens the world and, for each class of the classes file (`rpg3d.classes.ts`), in the
// file's order, that class's body standing on a glowing disc in its class colour, playing its idle clip, its weapon
// in its hand. The hud draws each class's card and its button under its body (`rpg3d.hud.ts`). The class whose button
// the ui has focused (`<id>.pick` on the `classes` panel) stands lit, its disc and its rim light at `lit`; the others
// at `dim`. The frame it picks a class, every piece is taken off the overlay and let go.
//   Each class's body is its `look` in the classes file: `model`, a loader model with its clips; `clip`, the clip of
// that model it plays, looping; and `prop`, `{ model, bone, at, turn }`, a loader model put at the world frame of the
// first bone whose name ends with `bone`, that frame's scale taken off, moved by `at` metres and turned by `turn`
// degrees (an XYZ Euler) in the bone's frame, as motion3d hangs a prop; a class whose look gives none stands bare-handed.
//   It has no numbers of its own: every place, size, colour and light is the `player` definition's `lineup`:
//   depth        metres in front of the camera the bodies stand
//   across       each body's place across the screen, -1 to 1 (left to right), in the file's order
//   feet         where the feet stand on the screen, -1 to 1 (bottom to top)
//   face         degrees each body is turned from facing the camera, toward the middle of the screen
//   backdrop     `{ depth, inner, outer, innerAlpha, outerAlpha }`: a plane `depth` metres out, as big as the view,
//                darkening the world from `inner` at its middle to `outer` at its corners
//   disc         `{ radius, height, alpha }`: the disc under each body, in its class colour
//   light        `{ sky, ground, hemisphere, key, keyAt, rim, rimAt, distance }`: a hemisphere light, a white key
//                light from `keyAt` (camera space) and a rim light behind each body in its class colour, at `rimAt`
//                from its feet, reaching `distance` metres
//   lit, dim     `{ disc, rim }`: the disc's alpha scale and the rim light's intensity, for the focused class and
//                the others
//   near, far    the overlay camera's near and far while it draws
// The class colours are the hud's (`hud.classColours`). It places its pieces in its `afterTick`, after chasecamera3d
// has put the camera in its `tick`, with `userData.teleport` up, so they stand where they are set every frame.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { possessed } from '#addons/player/player.addon.ts'
import { def } from '#plugins/loader/loader.sim.ts'
import { classesOf, type Class } from './rpg3d.classes.ts'

type Body = {
  id: string
  root: THREE.Object3D
  mixer: THREE.AnimationMixer
  held?: { hand: THREE.Object3D; prop: THREE.Object3D }
  disc: THREE.Mesh
  rim: THREE.PointLight
}

// The first object under `root`, depth first, whose name ends with `suffix`.
const socket = (root: THREE.Object3D, suffix: string) => {
  let found: THREE.Object3D | undefined
  root.traverse(o => { if (!found && o.name.endsWith(suffix)) found = o })
  if (!found) throw new Error(`lineup: no bone ending ${suffix}`)
  return found
}

export function lineup() {
  let stage: THREE.Group | undefined
  let backdrop: THREE.Mesh | undefined
  let bodies: Body[] = []
  let last = 0
  let plugins: Plugins | undefined

  const clear = () => {
    if (!stage) return
    stage.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh && m.geometry && (o === backdrop || bodies.some(b => b.disc === o))) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    })
    for (const b of bodies) { b.mixer.stopAllAction(); b.held?.prop.removeFromParent() }
    stage.removeFromParent()
    stage = undefined
    backdrop = undefined
    bodies = []
  }

  // Everything made once every model it names has landed; false until then.
  const build = (p: Plugins, classes: Record<string, Class>): boolean => {
    const T: typeof THREE = p.render3d.THREE
    const looks = Object.values(classes).map(c => c.look)
    const models = looks.flatMap(l => (l.prop ? [l.model, l.prop.model] : [l.model]))
    if (!models.every(m => p.loader.ready(m))) {
      for (const m of models) p.loader.load(m)
      return false
    }
    const me = possessed(p.wire.rows)!
    const d = def(p.wire, me.kind)
    const L = d.lineup
    const colours = d.hud.classColours as Record<string, string>
    stage = new T.Group()
    stage.name = 'lineup'
    stage.userData.teleport = true
    p.render3d.overlay.scene.add(stage)

    // the backdrop, as big as the view at its depth, its middle lighter than its corners
    const cam = p.render3d.camera as THREE.PerspectiveCamera
    const high = 2 * L.backdrop.depth * Math.tan((cam.fov * Math.PI) / 360)
    const b = L.backdrop
    backdrop = new T.Mesh(new T.PlaneGeometry(high * cam.aspect, high), new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        inner: { value: new T.Color(b.inner) }, outer: { value: new T.Color(b.outer) },
        innerAlpha: { value: b.innerAlpha }, outerAlpha: { value: b.outerAlpha },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 inner; uniform vec3 outer; uniform float innerAlpha; uniform float outerAlpha; varying vec2 vUv;' +
        'void main() { float k = clamp(length(vUv - 0.5) / 0.7071, 0.0, 1.0); gl_FragColor = vec4(mix(inner, outer, k), mix(innerAlpha, outerAlpha, k)); }',
    }))
    backdrop.position.set(0, 0, -b.depth)
    backdrop.renderOrder = -1
    stage.add(backdrop)

    const l = L.light
    const sky = new T.HemisphereLight(l.sky, l.ground, l.hemisphere)
    const key = new T.DirectionalLight(0xffffff, l.key)
    key.position.fromArray(l.keyAt)
    key.target.position.set(0, 0, -L.depth)
    stage.add(sky, key, key.target)

    // each class's body, standing where `across` and `feet` put it on the screen at `depth`
    const halfY = L.depth * Math.tan((cam.fov * Math.PI) / 360)
    Object.entries(classes).forEach(([id, c], i) => {
      const x = L.across[i] * halfY * cam.aspect, y = L.feet * halfY, z = -L.depth
      const made = p.loader.model(c.look.model)
      const root = made.scene as THREE.Object3D
      root.position.set(x, y, z)
      root.rotation.y = (-Math.sign(L.across[i]) * L.face * Math.PI) / 180
      stage!.add(root)
      const mixer = new T.AnimationMixer(root)
      const clip = (made.animations as THREE.AnimationClip[]).find(a => a.name === c.look.clip)
      if (!clip) throw new Error(`lineup: ${c.look.model} has no clip ${c.look.clip}`)
      mixer.clipAction(clip).play()
      const prop = c.look.prop && (p.loader.model(c.look.prop.model).scene as THREE.Object3D)
      if (prop) p.render3d.overlay.scene.add(prop)
      const colour = new T.Color(colours[id])
      const disc = new T.Mesh(new T.CylinderGeometry(L.disc.radius, L.disc.radius, L.disc.height, 48), new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: L.disc.alpha, blending: T.AdditiveBlending, depthWrite: false }))
      disc.position.set(x, y - L.disc.height / 2, z)
      stage!.add(disc)
      const rim = new T.PointLight(colour, L.dim.rim, l.distance)
      rim.position.set(x + l.rimAt[0], y + l.rimAt[1], z + l.rimAt[2])
      stage!.add(rim)
      bodies.push({ id, root, mixer, held: prop && { hand: socket(root, c.look.prop!.bone), prop }, disc, rim })
    })
    return true
  }

  return {
    afterTick(p: Plugins) {
      plugins = p
      const me = possessed(p.wire.rows)
      if (!me || me.data.class !== null) { clear(); return }
      const classes = classesOf(p.wire)
      if (!stage && !build(p, classes)) return
      const T: typeof THREE = p.render3d.THREE
      const L = def(p.wire, me.kind).lineup
      const overlay = p.render3d.overlay
      overlay.camera.near = L.near
      overlay.camera.far = L.far
      // the stage held in front of the camera as it stands this frame
      const cam = p.render3d.camera as THREE.Camera
      cam.updateMatrixWorld()
      cam.matrixWorld.decompose(stage!.position, stage!.quaternion, stage!.scale)
      stage!.scale.set(1, 1, 1)
      stage!.updateMatrixWorld(true)
      const now = performance.now() / 1000
      const dt = last ? Math.min(now - last, 0.1) : 0
      last = now
      const focusedOf = (id: string) => {
        const button = p.ui.panel('classes').getChildByLabel(`${id}.pick`)
        return !!button && p.ui.focused(button)
      }
      const at = new T.Vector3(), turn = new T.Quaternion(), scale = new T.Vector3(), offset = new T.Vector3()
      for (const b of bodies) {
        b.mixer.update(dt)
        b.root.updateMatrixWorld(true)
        // the prop at the hand's world frame, its scale taken off, moved and turned in that frame
        const c = classes[b.id].look.prop
        if (b.held && c) {
          const { hand, prop } = b.held
          hand.matrixWorld.decompose(at, turn, scale)
          prop.position.copy(at.add(offset.fromArray(c.at).applyQuaternion(turn)))
          prop.quaternion.copy(turn).multiply(new T.Quaternion().setFromEuler(new T.Euler(...(c.turn as [number, number, number]).map(a => (a * Math.PI) / 180))))
          prop.userData.teleport = true
        }
        const lit = focusedOf(b.id) ? L.lit : L.dim
        ;(b.disc.material as THREE.MeshBasicMaterial).opacity = L.disc.alpha * lit.disc
        b.rim.intensity = lit.rim
      }
    },
    close() {
      if (plugins) clear()
    },
  }
}
