// The gauges: a tachometer, a speedometer and the gear between them. A scene has them with one line,
// `world.box3dvehicle.gauges: true`, and gives nothing else: how they look and where they are are here.
// `box3dvehicle.plugin.ts` draws them each frame along the bottom of the game's canvas, on a canvas of their own laid
// over it and under the ui's, for the car the page's own seat holds (`holding`, `plugins/player`). They are as big on a
// canvas of another height as they are on one 720 tall, by that height's share.
//
// The tachometer reads the engine's rpm up to the first `step` past its vehicle's `engine.redline`, with the arc from the
// redline on in red. The speedometer reads the speed over the ground in km/h, and shows it in figures. Between them are the
// letters of reverse, neutral and drive, the one the car is in lit, and in a forward gear of a petrol engine the gear's
// number past them. An electric car's motor rpm shows on the tachometer; a car with a direct-drive engine has no gear or
// revs, and shows its speedometer alone.
import type { Plugins } from '#engine/browser.ts'
import { holding } from '#plugins/player/player.plugin.ts'
import { design } from './box3dvehicle.sim.ts'

type Pen = CanvasRenderingContext2D
// Middle `at` from the cluster's top left; the scale swept clockwise from `sweep[0]` to `sweep[1]` radians, 0 along +x; a
// major tick every `step`, its value over `scale` beside it, and a minor one between each two.
type Dial = { at: [number, number]; step: number; scale: number; caption: { y: number; text: string } }

const TALL = 720 // the canvas height every size here is for
const WIDE = 840, HIGH = 236, UNDER = 12 // the cluster's size, and how far its foot is over the canvas's
const RADIUS = 108, SWEEP = [2.356, 7.069], LABELS = 80, HUB = 9
const MAJOR = 13, MINOR = 7 // how long each tick is, in from the rim
const NEEDLE = [90, 6, 16] // its length, its width at the hub, and how far it reaches back past it
const RED = 4 // the red arc's middle, in from the rim
const TACH: Dial = { at: [118, 118], step: 1000, scale: 1000, caption: { y: 44, text: 'x1000 r/min' } }
const SPEEDO: Dial = { at: [722, 118], step: 20, scale: 1, caption: { y: 76, text: 'km/h' } }
const FASTEST = 160 // km/h, the speedometer's top
const READOUT = 50 // the speed in figures, under the speedometer's middle
const GEARS = { at: [390, 196], gap: 30, letters: ['R', 'N', 'D'], number: 24 }

const FAMILY = 'Helvetica Neue, Arial, sans-serif'
const LABEL = `bold 15px ${FAMILY}`, CAPTION = `11px ${FAMILY}`, FIGURES = `bold 30px ${FAMILY}`
const GEAR = `bold 26px ${FAMILY}`, NUMBER = `bold 18px ${FAMILY}`
const FACE = 'rgba(12, 14, 18, 0.85)', RIM = '#b8bec8', PALE = '#f2f2f2', GREY = '#9aa0a8', REDLINE = '#e0362c'
const POINTER = '#ff5a1f', BOSS = '#2b2f36', WHITE = '#ffffff', LIT = '#6ee07a', UNLIT = '#5a6068'

const angle = (value: number, max: number) => SWEEP[0] + (SWEEP[1] - SWEEP[0]) * Math.max(0, Math.min(1, value / max))

// `text` centred on a place, the middle of the font's tallest letter to its lowest; `edged`, over a black edge.
function write(g: Pen, font: string, colour: string, x: number, y: number, text: string, edged = false) {
  g.font = font
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  const { actualBoundingBoxAscent: over, actualBoundingBoxDescent: under } = g.measureText('|ÉqÅM')
  const base = y + (over - under) / 2
  if (edged) {
    g.strokeStyle = '#000000'
    g.lineWidth = 4
    g.lineJoin = 'round'
    g.strokeText(text, x, base)
  }
  g.fillStyle = colour
  g.fillText(text, x, base)
}

// A dial reading `value` of up to `max`, its arc from `red` on in red.
function dial(g: Pen, d: Dial, value: number, max: number, red?: number) {
  const stroke = (colour: string, width: number) => { g.strokeStyle = colour; g.lineWidth = width; g.stroke() }
  g.save()
  g.translate(d.at[0], d.at[1])
  g.beginPath()
  g.arc(0, 0, RADIUS, 0, 2 * Math.PI)
  g.fillStyle = FACE
  g.fill()
  stroke(RIM, 3)
  if (red !== undefined) {
    g.beginPath()
    g.arc(0, 0, RADIUS - RED, angle(red, max), SWEEP[1])
    stroke(REDLINE, 7)
  }
  const majors = Math.round(max / d.step)
  for (let i = 0; i <= majors * 2; i++) {
    const major = i % 2 === 0, a = angle((i * d.step) / 2, max), from = RADIUS - (major ? MAJOR : MINOR)
    g.beginPath()
    g.moveTo(from * Math.cos(a), from * Math.sin(a))
    g.lineTo(RADIUS * Math.cos(a), RADIUS * Math.sin(a))
    stroke(major ? PALE : GREY, major ? 2.5 : 1.5)
  }
  for (let i = 0; i <= majors; i++) {
    const a = angle(i * d.step, max)
    write(g, LABEL, PALE, LABELS * Math.cos(a), LABELS * Math.sin(a), String((i * d.step) / d.scale))
  }
  write(g, CAPTION, GREY, 0, d.caption.y, d.caption.text)
  const [length, width, tail] = NEEDLE
  g.rotate(angle(value, max))
  g.beginPath()
  g.moveTo(-tail, -width / 2)
  g.lineTo(length, 0)
  g.lineTo(-tail, width / 2)
  g.closePath()
  g.fillStyle = POINTER
  g.fill()
  g.beginPath()
  g.arc(0, 0, HUB, 0, 2 * Math.PI)
  g.fillStyle = BOSS
  g.fill()
  g.restore()
}

/** The page's gauges: `draw` them as this frame's rows have the car, `close` them with the page. */
export function gauges() {
  let canvas: HTMLCanvasElement | undefined
  const close = () => { canvas?.remove(); canvas = undefined }
  return {
    draw(plugins: Plugins) {
      const { render3d, wire } = plugins
      if (!wire.scene.world!.box3dvehicle.gauges) return close()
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
      g.setTransform(k, 0, 0, k, w / 2 - (WIDE / 2) * k, h - (HIGH + UNDER) * k)
      g.clearRect(0, 0, WIDE, HIGH)
      const car = holding(wire.rows)
      const chassis = car?.kind === 'box3dvehicle' && wire.rows.find(r => r.id === car.data.chassis)
      if (!car || !chassis) return
      const { engine } = design(wire.scene.world!, car)

      const [vx, , vz] = chassis.data.vel as number[]
      const kmh = Math.hypot(vx, vz) * 3.6
      dial(g, SPEEDO, kmh, FASTEST)
      write(g, FIGURES, WHITE, SPEEDO.at[0], SPEEDO.at[1] + READOUT, String(Math.round(kmh)))
      if (!('curve' in engine) && !('power' in engine)) return

      dial(g, TACH, car.data.rpm, (Math.floor(engine.redline / TACH.step) + 1) * TACH.step, engine.redline)

      const gear: number = car.data.gear, [x, y] = GEARS.at
      GEARS.letters.forEach((letter, i) => write(g, GEAR, i === Math.sign(gear) + 1 ? LIT : UNLIT, x + i * GEARS.gap, y, letter, true))
      if (gear > 0 && 'curve' in engine) write(g, NUMBER, LIT, x + (GEARS.letters.length - 1) * GEARS.gap + GEARS.number, y, String(gear), true)
    },
    close,
  }
}
