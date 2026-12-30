// The nav ball drawn by a pen that keeps what it is told: where each number is written says how the ball is turned. Then
// the page's, from the one line a scene gives, on a page with no ui.
import { afterEach, expect, test, vi } from 'vitest'
import { fromAttitude, rotate, spinBy, type Quat } from './flight3d.sim.ts'
import { drawBall, navball, R } from './flight3d.navball.ts'

const DEG = 180 / Math.PI
function pen() {
  const texts: { text: string; x: number; y: number; turn: number }[] = [], fills: { colour: string; path: number[][] }[] = []
  let at = { x: 0, y: 0, turn: 0 }, path: number[][] = []
  const kept: (typeof at)[] = []
  const told: Record<string, unknown> = {
    save: () => kept.push({ ...at }), restore: () => { at = kept.pop()! },
    translate: (x: number, y: number) => { at.x += x; at.y += y }, rotate: (a: number) => { at.turn += a },
    beginPath: () => { path = [] }, lineTo: (x: number, y: number) => path.push([x, y]),
    fill: () => fills.push({ colour: g.fillStyle, path }), fillText: (text: string) => texts.push({ text, ...at }),
  }
  const g: any = new Proxy(told, { get: (t, k: string) => t[k] ?? (() => {}) })
  return { g, texts, fills }
}
const ball = (rot: Quat, speed = 0, altitude = 0) => { const p = pen(); drawBall(p.g, rot, speed, altitude); return p }

test('held anywhere, every heading lies on the ball where the aircraft\'s attitude puts it', () => {
  let read = 0
  for (let heading = 0; heading < 360; heading += 30) for (let pitch = -90; pitch <= 90; pitch += 15) for (let bank = -180; bank < 180; bank += 30) {
    const rot = spinBy(fromAttitude(heading / DEG, pitch / DEG), [0, 0, -bank / DEG], 1)
    const [right, up] = [[1, 0, 0], [0, 1, 0]].map(v => rotate(rot, v as [number, number, number]))
    for (const t of ball(rot).texts) {
      if (!/^\d{3}$/.test(t.text)) continue
      const h = Number(t.text) / DEG, way = [Math.sin(h), 0, -Math.cos(h)]
      expect(t.x / R).toBeCloseTo(right[0] * way[0] + right[2] * way[2], 6)
      expect(-t.y / R).toBeCloseTo(up[0] * way[0] + up[2] * way[2], 6)
      read++
    }
  }
  expect(read).toBeGreaterThan(1000)
})

test('the sky fills the part of the ball over the horizon, all of it straight up and none straight down', () => {
  for (const [pitch, share] of [[0, 0.5], [30, 0.75], [-30, 0.25], [90, 1], [-90, 0]]) {
    const { path } = ball(fromAttitude(1, pitch / DEG)).fills.find(f => f.colour === '#3c7dc4')!
    const area = path.reduce((a, [x, y], i) => { const [u, v] = path[(i + 1) % path.length]; return a + x * v - u * y }, 0) / 2
    expect(Math.abs(area) / (Math.PI * R ** 2)).toBeCloseTo(share, 2)
  }
})

afterEach(() => { vi.unstubAllGlobals() })
test('one line in the scene draws it, with the speed and the altitude still and upright; without the line there is none', () => {
  let p = pen()
  const canvas = { style: {}, getContext: () => p.g, remove: vi.fn() }, after = vi.fn()
  vi.stubGlobal('document', { createElement: () => canvas })
  vi.stubGlobal('devicePixelRatio', 2)
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('removeEventListener', () => {})
  const data = { mine: true, type: 'jet', pos: [0, 1450.4, 0], rot: [0, 0, 0, 1] as Quat, vel: [0, 0, -122.6], crashed: false }
  const flight3d = { navball: true, air: { density: 1.225, scaleHeight: 8500, calm: 0.5 }, planes: { jet: {} } }
  const plugins: any = {
    render3d: { canvas: { after }, claimed: () => undefined },
    wire: { rows: [{ id: 1, kind: 'player', data }], scene: { world: { flight3d }, plugins: ['flight3d', 'render3d'], prefabs: { engine: { width: 1280, height: 720 } } } },
  }
  const me = navball()
  for (const [pitch, bank] of [[0, 0], [70, 0], [-40, 120]]) {
    data.rot = spinBy(fromAttitude(0, pitch / DEG), [0, 0, -bank / DEG], 1)
    p = pen()
    me.draw(plugins)
    expect(p.texts.slice(-2)).toEqual([{ text: '123 M/S', x: -30, y: 90, turn: 0 }, { text: '1450 M', x: 30, y: 90, turn: 0 }])
  }
  expect(after).toHaveBeenCalledTimes(1)
  data.crashed = true
  p = pen()
  me.draw(plugins)
  expect(p.texts).toEqual([])
  flight3d.navball = false
  me.draw(plugins)
  expect(canvas.remove).toHaveBeenCalledTimes(1)
})

test('S, A and H are at the ball\'s top left, a click on each sends its act, and one with a goal looks on', () => {
  let p = pen(), click = (_: object) => {}
  const canvas = { style: {}, getContext: () => p.g, getBoundingClientRect: () => ({ left: 0, bottom: 720, height: 720 }) }, send = vi.fn()
  vi.stubGlobal('document', { createElement: () => canvas })
  vi.stubGlobal('devicePixelRatio', 1)
  vi.stubGlobal('addEventListener', (_: string, heard: typeof click) => { click = heard })
  const data = { mine: true, type: 'jet', pos: [0, 1450, 0], rot: [0, 0, 0, 1], vel: [0, 0, -120], crashed: false, autopilot: {} }
  const flight3d = { navball: true, air: { density: 1.225, scaleHeight: 8500, calm: 0.5 }, planes: { jet: { autopilot: { pitch: 50, roll: 30, throttle: 100, g: 4 } } } }
  const plugins: any = {
    render3d: { canvas: { after() {} }, claimed: () => undefined },
    wire: { send, rows: [{ id: 7, kind: 'player', data }], scene: { world: { flight3d }, plugins: ['flight3d', 'render3d'], prefabs: { engine: { width: 1280, height: 720 } } } },
  }
  const me = navball()
  me.draw(plugins)
  const buttons = p.texts.slice(-3), off = p.fills.slice(-3).map(f => f.colour)
  expect(buttons.map(b => b.text)).toEqual(['S', 'A', 'H'])
  for (const { x, y } of buttons) {
    expect(Math.max(x, y)).toBeLessThan(0)
    click({ clientX: 112 + x, clientY: 720 - 112 + y })
  }
  expect(send.mock.calls).toEqual([[7, 'speed'], [7, 'altitude'], [7, 'heading']])
  data.autopilot = { altitude: 1450 }
  p = pen()
  me.draw(plugins)
  expect(p.fills.slice(-3).map((f, i) => f.colour !== off[i])).toEqual([false, true, false])
})
