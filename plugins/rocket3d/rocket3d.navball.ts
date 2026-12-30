// A rocket's nav ball, flight3d's (`plugins/flight3d/flight3d.navball.ts`) made a rocket's. A scene has it with
// `world.rocket3d.navball: true`, and gives nothing else: how it looks and where it is are here. `rocket3d.plugin.ts` draws
// it each frame at the bottom left of the game's canvas, on a canvas of its own laid over it and under the ui's (`overlay`,
// which the fuel panel is drawn by too), for the rocket the page's own seat holds. It is as big on a canvas of another height
// as it is on one 720 tall, by that height's share.
//
// A direction in the world is a point of the ball: the nose's is at the middle, and one 90 degrees off it on the rim, so a
// direction `a` off the nose is the radius times the sine of `a` from the middle, the way the pilot would look for it.
// Drawn on it are the sky over the ground, the horizon, lines of pitch and heading and their numbers, which lie on the ball
// and turn with it; over it, still, the bank scale, the rocket's mark, and the speed (m/s) and altitude (m) on two plates. It
// is worked out from the rocket's attitude itself, never from a pitch, a bank and a heading, so it turns through straight up,
// straight down and upside down as through any other attitude.
//
// At its top right is a plate with the rocket's push over its weight, both as they are now: it leaves the ground above 1.
import type { Plugins } from '#engine/browser.ts'
import { holding } from '#plugins/player/player.plugin.ts'
import { derivedOf, pushOver, rotate, unrotate, type Flying, type Quat, type Rockets, type Vec3 } from './rocket3d.sim.ts'

const DEG = 180 / Math.PI, TAU = 2 * Math.PI
const TALL = 720 // the canvas height every size here is for
const EDGE = 112 // the ball's middle from the canvas's left and bottom edges, and the reach of all that is drawn round it
export const R = 84 // the ball's radius
const PIECES = 48 // the pieces each curve is drawn in
const FACING = 0.35 // a number is drawn while the ball faces the pilot there by more than this cosine
export const FONT = 'bold 11px Menlo, Consolas, monospace'
export const SKY = '#3c7dc4', WHITE = '#ffffff', GREEN = '#7ef29a', AMBER = '#ffb02e'
const GROUND = '#7d4f2a', FAINT = 'rgba(255, 255, 255, 0.4)', RIM = '#1b1e22'
const TICKS = [0, 10, 20, 30, 45, 60] // of the bank scale, degrees either side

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
  const bank = Math.atan2(-rotate(rot, [1, 0, 0])[1], rotate(rot, [0, 1, 0])[1])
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

  // The rocket's mark, still: two bars and a dot.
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

/** The rocket's push over its weight on its plate, drawn about the pen's origin, the ball's middle. */
function drawPush(g: Pen, push: number) {
  g.save()
  g.translate(82, -98)
  g.fillStyle = 'rgba(0, 0, 0, 0.75)'
  g.fillRect(-29, -9, 58, 18)
  g.strokeStyle = GREEN
  g.lineWidth = 1
  g.strokeRect(-29, -9, 58, 18)
  g.fillStyle = WHITE
  g.fillText(`T/W ${push.toFixed(1)}`, 0, 0)
  g.restore()
}

/** A canvas of the plugin's own laid over the game's and under the ui's, as big as it: `draw` it, by `paint`, for the rocket the
 *  page's own seat holds as this frame's rows have it, while `world.rocket3d` has `on`; `close` it with the page. The pen's
 *  origin is the canvas's bottom left, its sizes those of a canvas 720 tall. */
export function overlay(on: 'navball' | 'fuel', paint: (g: Pen, p: Flying, R: Rockets) => void) {
  let canvas: HTMLCanvasElement | undefined
  const close = () => {
    if (!canvas) return
    canvas.remove()
    canvas = undefined
  }
  return {
    draw(plugins: Plugins) {
      const { render3d, wire } = plugins, R = wire.scene.world!.rocket3d as Rockets
      if (!R[on]) return close()
      if (!render3d.canvas || typeof document === 'undefined') return // no page to draw on, as on node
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
      const g = canvas.getContext('2d')!, k = h / TALL
      g.setTransform(k, 0, 0, k, 0, h)
      g.clearRect(0, -TALL, w / k, TALL)
      const row = holding(wire.rows)
      if (row) paint(g, row.data as Flying, R)
    },
    close,
  }
}

/** The page's nav ball: `draw` it as this frame's rows have the rocket, `close` it with the page. */
export const navball = () => overlay('navball', (g, p, R) => {
  g.translate(EDGE, -EDGE)
  drawBall(g, p.rot, Math.hypot(...p.vel), p.pos[1])
  drawPush(g, pushOver(p, derivedOf(R, p.type, p.fuel), R.gravity))
})
