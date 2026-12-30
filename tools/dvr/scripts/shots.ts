// A dvr script that films a list of shots (`dvr.ts render <g> --script tools/dvr/scripts/shots.ts
// --with <shots.json>`). The JSON file is the whole film:
//
//   { "shots": [ {
//       "name": "ridge",                  what the shot is, for whoever reads the file
//       "seconds": 4,                     how long it lasts; 0 is one frame, a still
//       "from": { "pos": [x, y, z], "look": [x, y, z], "fov": 55 },   left out, the game's own camera films the shot
//       "to":   { "pos": [x, y, z], "look": [x, y, z], "fov": 55 },   left out, the camera stands still
//       "ease": "smooth",                 linear, smooth or smoother, as terrain3d's remap eases; linear left out
//       "press": [["tier", 2]],           the seat's presses on the shot's first frame, each a `player` input
//       "views": { "terrain3d": { "view": 2, "wire": true } }         how a plugin draws for the shot (VIEWS)
//   } ],
//     "wait": ["terrain3d"],              plugins asked whether their world is whole before a frame is photographed (WAITS)
//     "lead": 3,                          seconds of the game run before the first shot, the render's own `--from`:
//                                         the game's loading, with the camera already on the first shot's first frame
//     "playtest": true }                  the seat played by the game's playtester, `games/<game>/<game>.playtest.ts`
//                                         (benchmarking-a-game): its think for the scene the seat is in names the
//                                         press of every frame no shot's own `press` is sent on
//
// The shots play in order, each cutting to the next. For a shot with a `from` the camera is claimed
// from whatever drives it, placed at `pos` and turned to `look`, with y up; for a shot with none the
// claim is let go and the game's own camera has it, so a played game is filmed as its player sees it. A shot's `views` hold for that
// shot alone: a plugin a shot does not name is drawn as the game draws it. `wait` holds the film's
// time still (the script's `ready`) while a named plugin the client holds says it is still building,
// so no frame shows a half-built world; a plugin the client does not hold is not asked.
//
// VIEWS and WAITS hold what this script knows of each plugin. A plugin with no entry cannot be named.
import type { Row } from '#engine/engine.ts'

type Cam = { pos: number[]; look: number[]; fov?: number }
type Shot = { name: string; seconds: number; from?: Cam; to?: Cam; ease?: string; press?: unknown[][]; views?: Record<string, Record<string, unknown>> }
type With = { shots: Shot[]; wait?: string[]; lead?: number; playtest?: boolean }
type Film = { plugins: Record<string, any>; rows: Row[]; t: number; frame: number; fps: number; scene?: string; with?: With }

const owner = 'dvr shots'

const EASES: Record<string, (v: number) => number> = {
  linear: v => v,
  smooth: v => v * v * (3 - 2 * v),
  smoother: v => v * v * v * (v * (v * 6 - 15) + 10),
}

// How a plugin draws for a shot, and how it draws again when a shot names none. Each is handed the
// client's plugin and the shot's settings for it, or undefined for the game's own.
const VIEWS: Record<string, (plugin: any, view: Record<string, unknown> | undefined) => void> = {
  // `view` is the ground's `tdDebug` (terrain3d's Views: 0 lit, 2 weights, 3 warp, 4 mip, 5 albedo,
  // 6 normals, 7 biomes, 8 slope, 11 baked rings), `wire` its triangles drawn as lines.
  terrain3d(plugin, view) {
    for (const r of plugin.rings ?? []) {
      const u = r.mesh.material.userData.terrain3d
      if (u) u.tdDebug.value = (view?.view as number | undefined) ?? 0
      r.mesh.material.wireframe = view?.wire === true
    }
  },
}

// Whether a plugin's world is whole on this page.
const WAITS: Record<string, (plugin: any) => boolean> = {
  // The rings on the scene, no rebuild in hand, and no baked ring with a strip left to bake.
  terrain3d(plugin) {
    if (!plugin.shown()) return false
    const b = plugin.building()
    if (b && b.done < b.total) return false
    return (plugin.baked?.() ?? []).every((r: { left: number }) => r.left === 0)
  },
}

function given(film: { with?: With }) {
  const w = film.with
  if (!w || !Array.isArray(w.shots) || !w.shots.length) throw new Error('shots.ts is handed no shots: dvr.ts render <game> --script tools/dvr/scripts/shots.ts --with <shots.json>')
  return w
}

// The shot playing on a frame, the frame's share of the way through it, and whether it is the shot's first.
function playing(film: { frame: number; fps: number; with?: With }) {
  const { shots, lead } = given(film)
  // the frame counted from the first shot's first, the lead's frames all standing on it
  const at = Math.max(0, film.frame - Math.round((lead ?? 0) * film.fps))
  let first = 0
  for (let k = 0; k < shots.length; k++) {
    const frames = Math.max(1, Math.round(shots[k].seconds * film.fps))
    if (at < first + frames || k === shots.length - 1) {
      return { shot: shots[k], share: frames > 1 ? Math.min(1, (at - first) / (frames - 1)) : 0, starts: at === first && film.frame >= Math.round((lead ?? 0) * film.fps) }
    }
    first += frames
  }
  throw new Error('shots.ts found no shot')
}

// The game's playtester, asked for once: each scene's think by the scene's name.
const game = new URLSearchParams(location.search).get('game')
let played: Record<string, (rows: Row[]) => unknown[] | undefined> | undefined
let asked = false
function playtester() {
  if (asked) return
  asked = true
  void import(/* @vite-ignore */ `/games/${game}/${game}.playtest.ts`).then(m => { played = m.playtest })
}

// The presses of the shot starting on this frame, one a frame from its first on; on every other
// frame, with `playtest`, the press the game's playtester names for the seat's scene.
let queued: unknown[][] = []
export function think(rows: Row[], film: { frame: number; fps: number; scene?: string; with?: With }) {
  const p = playing(film)
  if (p.starts) queued = [...(p.shot.press ?? [])]
  if (queued.length) return queued.shift()
  if (!given(film).playtest) return undefined
  playtester()
  if (!played || film.scene === undefined) return undefined
  const think = played[film.scene]
  if (!think) throw new Error(`games/${game}/${game}.playtest.ts has no think for the scene ${film.scene}: it has ${Object.keys(played).join(', ')}`)
  return think(rows)
}

export function direct(film: Film) {
  const { shot, share } = playing(film)
  for (const name of Object.keys(shot.views ?? {})) if (!VIEWS[name]) throw new Error(`shot ${shot.name} names a view of ${name}, which is none of ${Object.keys(VIEWS).join(', ')}`)
  for (const [name, view] of Object.entries(VIEWS)) if (film.plugins[name]) view(film.plugins[name], shot.views?.[name])
  const r3 = film.plugins.render3d
  if (!shot.from) { r3?.release(owner); return }
  if (!r3?.camera || !r3.claim(owner)) return
  const ease = EASES[shot.ease ?? 'linear']
  if (!ease) throw new Error(`shot ${shot.name} eases ${shot.ease}, which is none of ${Object.keys(EASES).join(', ')}`)
  const v = ease(share), a = shot.from, b = shot.to ?? a
  const mix = (p: number[], q: number[]) => p.map((x, i) => x + (q[i] - x) * v) as [number, number, number]
  const fov = (a.fov ?? r3.camera.fov) + ((b.fov ?? a.fov ?? r3.camera.fov) - (a.fov ?? r3.camera.fov)) * v
  if (r3.camera.fov !== fov) { r3.camera.fov = fov; r3.camera.updateProjectionMatrix() }
  r3.camera.position.set(...mix(a.pos, b.pos))
  r3.camera.up.set(0, 1, 0)
  r3.camera.lookAt(...mix(a.look, b.look))
}

export function ready(film: Film) {
  // the playtester's file has landed before a frame it plays is photographed
  if (given(film).playtest) { playtester(); if (!played) return false }
  for (const name of given(film).wait ?? []) {
    if (!WAITS[name]) throw new Error(`the shots wait on ${name}, which is none of ${Object.keys(WAITS).join(', ')}`)
    if (film.plugins[name] && !WAITS[name](film.plugins[name])) return false
  }
  return true
}
