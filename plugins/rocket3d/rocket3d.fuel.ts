// A rocket's fuel panel. A scene has it with `world.rocket3d.fuel: true`, and gives nothing else: how it looks and where it is
// are here. `rocket3d.plugin.ts` draws it each frame beside the nav ball's plate of push over weight, for the rocket the page's
// own seat holds, on a canvas laid over the game's as the nav ball's is (`overlay`, `rocket3d.navball.ts`).
//
// It is a bar for each fuel the rocket carries, liquid over solid, as long as the share of it that is left, with that share
// written on it in percent. All of a rocket's solid motors are one bar.
import { AMBER, FONT, GREEN, overlay, SKY, WHITE, type Pen } from './rocket3d.navball.ts'
import { full, type Fuel } from './rocket3d.sim.ts'

const LEFT = 236, UP = 219 // the top bar's left and top edges, from the canvas's left and bottom edges
const WIDE = 116, HIGH = 18, EVERY = 24 // a bar's width and height, and one bar's top to the next's

/** The panel, its pen's origin the canvas's bottom left, for a rocket with `fuel` left of the `held` it holds full. */
function drawFuel(g: Pen, fuel: Fuel, held: Fuel) {
  const sum = (each: number[]) => each.reduce((s, v) => s + v, 0)
  const bars = [
    { name: 'LIQUID', left: fuel.liquid, of: held.liquid, colour: SKY },
    { name: 'SOLID', left: sum(fuel.solid), of: sum(held.solid), colour: AMBER },
  ].filter(b => b.of > 0)
  g.font = FONT
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  bars.forEach(({ name, left, of, colour }, i) => {
    const y = i * EVERY - UP, text = `${name} ${Math.ceil((100 * left) / of)}%`, at = [LEFT + WIDE / 2, y + HIGH / 2] as const
    g.fillStyle = 'rgba(0, 0, 0, 0.75)'
    g.fillRect(LEFT, y, WIDE, HIGH)
    g.fillStyle = colour
    g.fillRect(LEFT, y, (WIDE * left) / of, HIGH)
    g.strokeStyle = GREEN
    g.lineWidth = 1
    g.strokeRect(LEFT, y, WIDE, HIGH)
    g.strokeStyle = '#000000'
    g.lineWidth = 2
    g.strokeText(text, ...at)
    g.fillStyle = WHITE
    g.fillText(text, ...at)
  })
}

/** The page's fuel panel: `draw` it as this frame's rows have the rocket, `close` it with the page. */
export const fuelPanel = () => overlay('fuel', (g, p, R) => drawFuel(g, p.fuel, full(R.rockets[p.type])))
