// closeup3d's browser half (`closeup3d.sim.ts` is the server's): for the seat's own row (`possessed`), it places
// render3d's camera in the view of the thing used, draws the box a game's screen sits in, and pins the prompt over the
// thing in reach.
//
// The camera. While the row's `closeup3d.open` is set it claims render3d's camera (`claim`), and from the frame it
// first holds it keeps the pose the camera had then (where chasecamera3d last put it), and places the camera that far
// between that pose and the thing's view as the offer's `curve` of the row's `t` says: position and look point
// together, the way it turns slerped, the field of view between the two. So the ease in starts where the play camera
// was, and the ease out, the row's `t` back to 0, ends on it; the seat's rule ignores its stick and its camera while
// it is busy, so the play camera is where it was left. Nothing eases on the page by its own clock: `t` is the row's,
// and render3d draws the camera between steps. The use over, it releases the camera and gives back the fov it took.
// While another owner holds the camera (a cutscene) it places nothing.
//
// The box. `box(plugins, key, make)` is the game's to call while its seat's use is `open`: it shows, on the ui panel
// `look.panel` (a `modal` panel of `world.ui`, sized), under the key `closeup3d.<key>`, a box the panel's width and as
// tall as what `make` hands back, of `look.box` `{ fill, alpha, radius, pad, gap }`, with that content `pad` in from
// its corner. `make(width)` is handed the width the content has inside the box (undefined on a panel with no size), and
// is called once a key: a new key draws it again. The ui keeps it until another thing is shown on the panel.
//
// The prompt. While no use is open and `near` is set it shows, on the ui panel `look.promptPanel`, the offer's
// `prompt` after `look.key` and a space, in the ui style `look.prompt`, its foot's middle pinned (`ui.pin`) `lift`
// metres over the thing.
//
// List it after render3d, chasecamera3d (when the scene has it) and ui: its tick reads the pose chasecamera3d placed
// and shows on the ui. Moving the camera and showing the prompt are the whole of it, so a scene that lists no render3d
// or no ui, or whose render3d made no camera, throws on its first tick.
import type * as THREE_ from 'three'
import type { Plugins } from '#engine/browser.ts'
import { possessed } from '#addons/player/player.addon.ts'
import { CURVES, viewOf, type Open, type Settings, type State } from './closeup3d.sim.ts'

export function box(plugins: Plugins, key: string, make: (width: number | undefined) => any) {
  const ui = plugins.ui
  const { PIXI } = ui
  const look = (plugins.wire.scene.world!.closeup3d as Settings).look
  return ui.show(look.panel, `closeup3d.${key}`, () => {
    // the panel's width, or, on a panel with no size, as wide as what the box holds
    const area = ui.panel(look.panel).boundsArea as { width: number } | undefined
    const b = look.box
    const holder = new PIXI.Container()
    const bg = new PIXI.Graphics()
    holder.addChild(bg)
    const content = make(area ? area.width - 2 * b.pad : undefined)
    content.position.set(b.pad, b.pad)
    holder.addChild(content)
    bg.roundRect(0, 0, area?.width ?? content.width + 2 * b.pad, content.height + 2 * b.pad, b.radius).fill({ color: b.fill, alpha: b.alpha })
    return holder
  })
}

export function closeup3d() {
  const me = 'closeup3d'
  // the pose the camera had when it was taken, and its fov
  let taken: { pos: THREE_.Vector3; quat: THREE_.Quaternion; fov: number } | undefined
  let render3d: any

  const letGo = () => {
    if (!taken || !render3d) return
    const holder = render3d.claimed()
    if (holder === undefined || holder === me) {
      render3d.release(me)
      render3d.camera.fov = taken.fov
      render3d.camera.updateProjectionMatrix()
    }
    taken = undefined
  }

  const place = (s: Settings, open: Open) => {
    const camera = render3d.camera as THREE_.PerspectiveCamera | undefined
    if (!camera) throw new Error('closeup3d places render3d\'s camera, and the scene gives no render3d prefab to make one')
    if (!render3d.claim(me)) return
    const THREE = render3d.THREE as typeof THREE_
    taken ??= { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov }
    const o = s.offers[open.offer]
    const e = CURVES[o.curve](open.t)
    const v = viewOf(open.at, open.yaw, o.view)
    const eye = new THREE.Vector3().fromArray(v.eye)
    const toQuat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, new THREE.Vector3().fromArray(v.look), new THREE.Vector3(0, 1, 0)))
    camera.position.copy(taken.pos).lerp(eye, e)
    camera.quaternion.copy(taken.quat).slerp(toQuat, e)
    camera.fov = taken.fov + (o.view.fov - taken.fov) * e
    camera.updateProjectionMatrix()
  }

  const prompt = (plugins: Plugins, s: Settings, near: NonNullable<State['near']>) => {
    const ui = plugins.ui
    const { PIXI } = ui
    const o = s.offers[near.offer]
    const t = ui.show(s.look.promptPanel, 'closeup3d.prompt', () => {
      const made = new PIXI.Text({ text: '', style: ui.style(s.look.prompt) })
      made.anchor.set(0.5, 1)
      return made
    })
    t.text = s.look.key ? `${s.look.key} ${o.prompt}` : o.prompt
    ui.pin(t, [near.at[0], near.at[1] + o.lift, near.at[2]])
  }

  return {
    tick(plugins: Plugins) {
      for (const p of ['render3d', 'ui']) if (!plugins[p]) throw new Error(`closeup3d draws through ${p}, and the scene lists no ${p}`)
      render3d = plugins.render3d
      const s = plugins.wire.scene.world!.closeup3d as Settings
      const row = possessed(plugins.wire.rows)
      const state = row?.data.closeup3d as State | undefined
      if (!row || !state?.open) {
        letGo()
        if (row && state?.near) prompt(plugins, s, state.near)
        return
      }
      place(s, state.open)
    },
    close() {
      letGo()
    },
  }
}
