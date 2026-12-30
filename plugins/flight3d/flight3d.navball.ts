// The nav ball. A scene has one with one line, `world.flight3d.navball: true`, and gives nothing else: how it looks and
// where it is are here. `flight3d.plugin.ts` draws it each frame at the bottom left of the game's canvas, on a canvas of
// its own laid over it and under the ui's, for the aircraft the page's own seat flies (`flown`). It is as big on a canvas
// of another height as it is on one 720 tall, by that height's share.
//
// A direction in the world is a point of the ball: the nose's is at the middle, and one 90 degrees off it on the rim, so a
// direction `a` off the nose is the radius times the sine of `a` from the middle, the way the pilot would look for it.
// Drawn on it are the sky over the ground, the horizon, lines of pitch and heading and their numbers, which lie on the ball
// and turn with it; over it, still, the bank scale, the aircraft's mark, and the speed (m/s) and altitude (m) on two
// plates. It is worked out from the aircraft's attitude itself, never from a pitch, a bank and a heading, so it turns
// through straight up, straight down and upside down as through any other attitude.
//
// Round its top left are the autopilot's three buttons, S, A and H, for speed, altitude and heading, on a plane that has an
// autopilot (`world.flight3d.planes.<plane>.autopilot`). One is on, filled in, while the plane's row has that goal. A click on one
// sends the seat's `player` row the act `speed`, `altitude` or `heading`, which the game hands `press` (`flight3d.autopilot.ts`).
//
// At its top right, on a VTOL plane, is a plate with its engine's angle, degrees (`flight3d.vtol.ts`).
import type { Plugins } from '#engine/browser.ts'
import { unrotate, windAngles, type Quat, type Vec3 } from './flight3d.sim.ts'
import { possessed } from '#plugins/player/player.plugin.ts'
import type { Goals } from './flight3d.autopilot.ts'
import { sightOf } from './flight3d.hover.ts'
import { attitudeOf, flown } from './flight3d.ui.ts'

const DEG = 180 / Math.PI, TAU = 2 * Math.PI
export const TALL = 720 // the canvas height every size here is for
const EDGE = 112 // the ball's middle from the canvas's left and bottom edges, and the reach of all that is drawn round it
export const R = 84 // the ball's radius
const PIECES = 48 // the pieces each curve is drawn in
const FACING = 0.35 // a number is drawn while the ball faces the pilot there by more than this cosine
export const FONT = 'bold 11px Menlo, Consolas, monospace'
export const GREEN = '#7ef29a'
const SKY = '#3c7dc4', GROUND = '#7d4f2a', WHITE = '#ffffff', FAINT = 'rgba(255, 255, 255, 0.4)', AMBER = '#ffb02e', RIM = '#1b1e22'
const TICKS = [0, 10, 20, 30, 45, 60] // of the bank scale, degrees either side
const BUTTON = 11 // a button's radius
// The buttons, their middles outside the bank scale, by their degrees left of the top.
const BUTTONS = ([['S', 'speed', 58], ['A', 'altitude', 45], ['H', 'heading', 32]] as [string, keyof Goals, number][])
  .map(([letter, goal, left]) => ({ letter, goal, x: -116 * Math.sin(left / DEG), y: -116 * Math.cos(left / DEG) }))

const three = (n: number) => String(n).padStart(3, '0')

/** The world's direction at `heading` and `pitch` degrees. */
export const wayOf = (heading: number, pitch: number): Vec3 => {
  const h = heading / DEG, p = pitch / DEG
  return [Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)]
}
/** Where the world's direction `way` is on a ball of radius 1 turned as `rot`: across, down, and how squarely it faces
 *  the pilot, 1 at the middle, 0 at the rim and below 0 on the far side. */
export const onBall = (rot: Quat, way: Vec3): Vec3 => {
  const b = unrotate(rot, way)
  return [b[0], -b[1], -b[2]]
}

export type Pen = CanvasRenderingContext2D

// A curve of points of the ball, added to the path where it faces the pilot and cut where it goes over the rim.
function curve(g: Pen, at: (t: number) => Vec3) {
  const over = (a: Vec3, b: Vec3) => { const t = a[2] / (a[2] - b[2]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }
  let was = at(0)
  for (let i = 1; i <= PIECES; i++) {
    const p = at(i / PIECES)
    if (was[2] >= 0 || p[2] >= 0) {
      const from = was[2] >= 0 ? was : over(was, p), to = p[2] >= 0 ? p : over(was, p)
      if (was[2] < 0 || i === 1) g.moveTo(from[0] * R, from[1] * R)
      g.lineTo(to[0] * R, to[1] * R)
    }
    was = p
  }
}

/** The ball drawn about the pen's origin, turned as `rot`, with `speed` (m/s) and `altitude` (m) on its plates. */
export function drawBall(g: Pen, rot: Quat, speed: number, altitude: number) {
  const line = (colour: string, width: number, path: () => void) => {
    g.beginPath()
    path()
    g.strokeStyle = colour
    g.lineWidth = width
    g.stroke()
  }
  const disc = (r: number) => { g.moveTo(r, 0); g.arc(0, 0, r, 0, TAU) }
  const write = (text: string) => {
    g.strokeStyle = '#000000'
    g.lineWidth = 2
    g.strokeText(text, 0, 0)
    g.fillStyle = WHITE
    g.fillText(text, 0, 0)
  }
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.font = FONT
  g.textAlign = 'center'
  g.textBaseline = 'middle'

  // The ground is the whole disc and the sky laid over it: round the half of the horizon that faces the pilot from rim to
  // rim, and back round the rim on the side the world's up is. `up` is where straight up is on the ball.
  const up = onBall(rot, [0, 1, 0]), flat = Math.hypot(up[0], up[1])
  const [ux, uy] = flat > 1e-9 ? [up[0] / flat, up[1] / flat] : [0, -1]
  const half = Array.from({ length: PIECES + 1 }, (_, i) => Math.PI * (i / PIECES))
  // the rim's two ends of the horizon are (−uy, ux) and (uy, −ux); the middle of its near half is −up[2] from the middle, along up
  const horizon = half.map(t => [-uy * Math.cos(t) - ux * up[2] * Math.sin(t), ux * Math.cos(t) - uy * up[2] * Math.sin(t)])
  const rim = half.map(t => [uy * Math.cos(t) + ux * Math.sin(t), -ux * Math.cos(t) + uy * Math.sin(t)])
  g.beginPath()
  disc(R)
  g.fillStyle = GROUND
  g.fill()
  g.beginPath()
  for (const [x, y] of [...horizon, ...rim]) g.lineTo(x * R, y * R)
  g.closePath()
  g.fillStyle = SKY
  g.fill()

  line(FAINT, 0.75, () => {
    for (let pitch = -80; pitch <= 80; pitch += 10) if (pitch !== 0) curve(g, t => onBall(rot, wayOf(t * 360, pitch)))
    for (let heading = 0; heading < 360; heading += 45) curve(g, t => onBall(rot, wayOf(heading, t * 180 - 90)))
  })
  line(WHITE, 2, () => curve(g, t => onBall(rot, wayOf(t * 360, 0))))

  // A number lying on the ball: turned as the world's up is there, and as narrow and as short as the ball's turn makes it.
  const number = (text: string, heading: number, pitch: number) => {
    const at = onBall(rot, wayOf(heading, pitch))
    if (at[2] < FACING) return
    const north = onBall(rot, wayOf(heading, pitch + 90)), east = onBall(rot, wayOf(heading + 90, 0))
    g.save()
    g.translate(at[0] * R, at[1] * R)
    g.rotate(Math.atan2(north[0], -north[1]))
    g.scale(Math.hypot(east[0], east[1]), Math.hypot(north[0], north[1]))
    write(text)
    g.restore()
  }
  for (let heading = 0; heading < 360; heading += 45) {
    for (const pitch of [-60, -30, 30, 60]) number(String(Math.abs(pitch)), heading, pitch)
    number(three(heading), heading, 0)
  }

  // The shade, each ring darker than the one inside it as a ball turns from the light.
  for (let i = 0; i < 12; i++) {
    const mid = (i + 0.5) / 12
    line(`rgba(0, 0, 0, ${0.6 * (1 - Math.sqrt(1 - mid * mid))})`, R / 12, () => disc(R * mid))
  }
  line(RIM, 4, () => disc(R))

  // The bank scale, from its own end so no line runs in from the middle, and the pointer in it, over their shadow.
  const { bank } = attitudeOf(rot)
  const around = (r: number, a: number) => [r * Math.sin(a), -r * Math.cos(a)] as const
  const scale = () => {
    const out = R + 4, most = TICKS[TICKS.length - 1] / DEG
    g.moveTo(...around(out, -most))
    g.arc(0, 0, out, -Math.PI / 2 - most, -Math.PI / 2 + most)
    for (const tick of TICKS) for (const side of tick ? [-1, 1] : [1]) {
      g.moveTo(...around(out, side * tick / DEG))
      g.lineTo(...around(out + (tick % 30 === 0 ? 8 : 4), side * tick / DEG))
    }
    const tip = around(R - 2, -bank), foot = around(R - 10, -bank), [hx, hy] = [4.8 * Math.cos(bank), -4.8 * Math.sin(bank)]
    g.moveTo(...tip)
    g.lineTo(foot[0] - hx, foot[1] - hy)
    g.lineTo(foot[0] + hx, foot[1] + hy)
    g.closePath()
  }
  line('rgba(0, 0, 0, 0.35)', 3.5, scale)
  line(GREEN, 1.5, scale)

  // The aircraft, still: two wings and a dot.
  line(AMBER, 3, () => {
    for (const s of [-1, 1]) { g.moveTo(s * 34, 0); g.lineTo(s * 12, 0); g.lineTo(s * 12, 6) }
  })
  g.beginPath()
  disc(3)
  g.fillStyle = AMBER
  g.fill()

  for (const [x, text] of [[-30, `${Math.round(speed)} M/S`], [30, `${Math.round(altitude)} M`]] as const) {
    g.fillStyle = 'rgba(0, 0, 0, 0.75)'
    g.fillRect(x - 28, 81, 56, 18)
    line('rgba(126, 242, 154, 0.8)', 1, () => g.rect(x - 28, 81, 56, 18))
    g.save()
    g.translate(x, 90)
    write(text)
    g.restore()
  }
}

/** The autopilot's buttons drawn about the pen's origin, the ball's middle, each on while `goals` has its goal. */
function drawButtons(g: Pen, goals: Goals | undefined) {
  for (const { letter, goal, x, y } of BUTTONS) {
    const on = goals?.[goal] !== undefined
    g.save()
    g.translate(x, y)
    g.beginPath()
    g.arc(0, 0, BUTTON, 0, TAU)
    g.fillStyle = on ? GREEN : 'rgba(0, 0, 0, 0.75)'
    g.fill()
    g.strokeStyle = GREEN
    g.lineWidth = 1
    g.stroke()
    g.fillStyle = on ? '#000000' : WHITE
    g.fillText(letter, 0, 0)
    g.restore()
  }
}

/** A VTOL plane's engine angle on its plate, drawn about the pen's origin, the ball's middle. */
function drawAngle(g: Pen, angle: number) {
  g.save()
  g.translate(82, -98)
  g.fillStyle = 'rgba(0, 0, 0, 0.75)'
  g.fillRect(-29, -9, 58, 18)
  g.strokeStyle = GREEN
  g.lineWidth = 1
  g.strokeRect(-29, -9, 58, 18)
  g.fillStyle = WHITE
  g.fillText(`ENG ${Math.round(angle)}°`, 0, 0)
  g.restore()
}

/** A canvas laid over the game's and under the ui's, as big as it: `pen` hands its pen, the pixels to one of a canvas `TALL`
 *  high and its own height, or nothing with no page to draw on, as on node. */
export function sheet() {
  let canvas: HTMLCanvasElement | undefined
  return {
    get canvas() { return canvas },
    pen({ render3d, wire }: Plugins) {
      if (!render3d.canvas || typeof document === 'undefined') return
      if (!canvas) {
        canvas = document.createElement('canvas')
        canvas.style.pointerEvents = 'none'
        render3d.canvas.after(canvas)
      }
      const { width, height } = wire.scene.prefabs.engine as { width: number; height: number }
      const w = Math.round(width * devicePixelRatio), h = Math.round(height * devicePixelRatio)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        canvas.style.width = `${width}px`
        canvas.style.height = `${height}px`
      }
      return { g: canvas.getContext('2d')!, k: h / TALL, h }
    },
    close() {
      canvas?.remove()
      canvas = undefined
    },
  }
}

/** The page's nav ball: `draw` it as this frame's rows have the aircraft, `close` it with the page. */
export function navball() {
  const paper = sheet()
  let pressable: Plugins | undefined // the page's, while the buttons are drawn
  const onClick = (e: MouseEvent) => {
    if (!pressable) return
    const { ui, wire } = pressable
    if (ui?.hit(e.offsetX, e.offsetY)) return // the ui's click, the menu's over the ball
    const box = paper.canvas!.getBoundingClientRect(), k = TALL / box.height
    const x = (e.clientX - box.left) * k - EDGE, y = (e.clientY - box.bottom) * k + EDGE
    const button = BUTTONS.find(b => Math.hypot(x - b.x, y - b.y) <= BUTTON)
    if (button) wire.send(possessed(wire.rows)!.id, button.goal)
  }
  const close = () => {
    if (!paper.canvas) return
    removeEventListener('click', onClick)
    paper.close()
  }
  return {
    draw(plugins: Plugins) {
      if (!plugins.wire.scene.world!.flight3d.navball) return close()
      const fresh = !paper.canvas, on = paper.pen(plugins)
      if (!on) return
      if (fresh) addEventListener('click', onClick)
      const { g, k, h } = on
      g.setTransform(k, 0, 0, k, EDGE * k, h - EDGE * k)
      g.clearRect(-EDGE, -EDGE, 2 * EDGE, 2 * EDGE)
      const it = flown(plugins)
      pressable = undefined
      if (!it || it.p.crashed) return
      const rot = sightOf(it.p)
      drawBall(g, rot, windAngles({ vel: it.p.vel, rot }, it.f.air).speed, it.p.pos[1])
      if (it.f.planes[it.p.type]?.vtol) drawAngle(g, it.p.angle ?? 0)
      if (!it.f.planes[it.p.type]?.autopilot) return
      drawButtons(g, it.p.autopilot)
      pressable = plugins
    },
    close,
  }
}
