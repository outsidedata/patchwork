// The damage panel. A scene has one with one line, `world.flight3d.damage: true`, and gives nothing else: how it looks and
// where it is are here. `flight3d.plugin.ts` draws it each frame beside the nav ball, on a canvas laid over the game's as the
// nav ball's is, for the aircraft the page's own seat flies, crashed or not.
//
// It is a plane from above, the same one whatever is flown, with every system a plane can lose on it: the scene's
// `world.flight3d.parts` and the engines of the plane flown. Each is green, and red once the row's `broken` has it, on the
// plane and in the list of names under it.
import type { Plugins } from '#engine/browser.ts'
import { FONT, GREEN, sheet, TALL, type Pen } from './flight3d.navball.ts'
import { flown } from './flight3d.ui.ts'

const LEFT = 236, WIDE = 120, EDGE = 12 // its left edge and width, and its foot over the canvas's bottom
const NOSE = 84, TAIL = 80, EVERY = 13 // the plane's reach ahead of its middle and behind it, and one name to the next
const RED = '#ff2020', DIM = 'rgba(126, 242, 154, 0.25)'

type Shape = number[][]
const mirrored = (s: Shape): Shape => s.map(([x, y]) => [-x, y])
const WING = [[8, -14], [50, 18], [50, 30], [8, 22]], AILERON = [[28, 28], [50, 32], [50, 38], [28, 34]]
const TAILPLANE = [[8, 46], [28, 58], [28, 64], [8, 60]], ELEVATOR = [[8, 62], [28, 66], [28, 72], [8, 68]]
const BODY = [[0, -78], [5, -58], [8, -30], [9, 20], [9, 62], [-9, 62], [-9, 20], [-8, -30], [-5, -58]]
const PARTS: Record<string, { label: string; shapes: Shape[] }> = {
  wingLeft: { label: 'L WING', shapes: [mirrored(WING)] },
  wingRight: { label: 'R WING', shapes: [WING] },
  aileronLeft: { label: 'L AILERON', shapes: [mirrored(AILERON)] },
  aileronRight: { label: 'R AILERON', shapes: [AILERON] },
  tailplane: { label: 'TAILPLANE', shapes: [mirrored(TAILPLANE), TAILPLANE] },
  elevator: { label: 'ELEVATOR', shapes: [mirrored(ELEVATOR), ELEVATOR] },
  fin: { label: 'FIN', shapes: [[[-1.5, 26], [1.5, 26], [1.5, 54], [-1.5, 54]]] },
  rudder: { label: 'RUDDER', shapes: [[[-1.5, 57], [1.5, 57], [1.5, 74], [-1.5, 74]]] },
}

/** The panel drawn from its top left corner at the pen's origin, `high` tall. */
function drawDamage(g: Pen, systems: { name: string; label: string; shapes: Shape[] }[], broken: string[], high: number) {
  const trace = (shape: Shape, fill: string, edge: string) => {
    g.beginPath()
    for (const [x, y] of shape) g.lineTo(WIDE / 2 + x, NOSE + y)
    g.closePath()
    g.fillStyle = fill
    g.fill()
    g.strokeStyle = edge
    g.lineWidth = 1
    g.stroke()
  }
  g.fillStyle = 'rgba(0, 0, 0, 0.75)'
  g.fillRect(0, 0, WIDE, high)
  g.strokeStyle = GREEN
  g.lineWidth = 1
  g.strokeRect(0, 0, WIDE, high)
  g.font = FONT.replace('11px', '9px')
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  trace(BODY, 'rgba(0, 0, 0, 0.75)', GREEN)
  systems.forEach(({ name, label, shapes }, i) => {
    const lost = broken.includes(name)
    for (const shape of shapes) trace(shape, lost ? RED : DIM, lost ? RED : GREEN)
    g.fillStyle = lost ? RED : GREEN
    g.fillText(label, WIDE * (i % 2 ? 0.75 : 0.25), NOSE + TAIL + EVERY * (Math.floor(i / 2) + 0.5))
  })
}

/** The page's damage panel: `draw` it as this frame's rows have the aircraft, `close` it with the page. */
export function damagePanel() {
  const paper = sheet()
  return {
    draw(plugins: Plugins) {
      if (!plugins.wire.scene.world!.flight3d.damage) return paper.close()
      const on = paper.pen(plugins)
      if (!on) return
      const { g, k } = on
      g.setTransform(k, 0, 0, k, 0, 0)
      g.clearRect(LEFT - 1, 0, WIDE + 2, TALL)
      const it = flown(plugins)
      if (!it) return
      const engines = it.f.planes[it.p.type]?.engines ?? []
      // side by side across the tail, in the order the plane has them
      const wide = 14 / engines.length
      const systems = [
        ...Object.keys(it.f.parts).map(name => ({ name, ...PARTS[name] })),
        ...engines.map(({ name }, i) => {
          const x = -7 + wide * i
          return { name, label: name.toUpperCase(), shapes: [[[x + 0.5, 30], [x + wide - 0.5, 30], [x + wide - 0.5, 58], [x + 0.5, 58]]] }
        }),
      ]
      const high = NOSE + TAIL + EVERY * Math.ceil(systems.length / 2) + 4
      g.translate(LEFT, TALL - EDGE - high)
      drawDamage(g, systems, it.p.broken, high)
    },
    close: paper.close,
  }
}
