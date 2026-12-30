// The rocket's nav ball drawn by a pen that keeps what it is told: where each heading is written says how the ball is turned.
// Then the page's, from the one line a scene gives, for a rocket on the pad and burning.
import { afterEach, expect, test, vi } from 'vitest'
import scene from '#games/flight/rockets.scene.json' with { type: 'json' }
import { drawBall, navball, R } from './rocket3d.navball.ts'
import { fromAttitude, launch, ready, rotate, spinBy, type Flying, type Quat, type Rockets } from './rocket3d.sim.ts'

const DEG = 180 / Math.PI
function pen() {
  const texts: { text: string; x: number; y: number }[] = []
  let at = { x: 0, y: 0 }
  const kept: (typeof at)[] = []
  const told: Record<string, unknown> = {
    save: () => kept.push({ ...at }), restore: () => { at = kept.pop()! }, translate: (x: number, y: number) => { at.x += x; at.y += y },
    fillText: (text: string) => texts.push({ text, ...at }),
  }
  return { g: new Proxy(told, { get: (t, k: string) => t[k] ?? (() => {}) }) as any, texts }
}

test('held any way up, every heading lies on the ball where the rocket\'s attitude puts it', () => {
  let read = 0
  for (const [heading, pitch, bank] of [[0, 90, 0], [30, 60, 0], [120, 0, 90], [200, -45, 170], [300, -90, 20]]) {
    const rot = spinBy(fromAttitude(heading / DEG, pitch / DEG), [0, 0, -bank / DEG], 1), p = pen()
    const [right, up] = [[1, 0, 0], [0, 1, 0]].map(v => rotate(rot, v))
    drawBall(p.g, rot as Quat, 0, 0)
    for (const t of p.texts.filter(t => /^\d{3}$/.test(t.text))) {
      const h = Number(t.text) / DEG, way = [Math.sin(h), 0, -Math.cos(h)]
      expect(t.x / R).toBeCloseTo(right[0] * way[0] + right[2] * way[2], 6)
      expect(-t.y / R).toBeCloseTo(up[0] * way[0] + up[2] * way[2], 6)
      read++
    }
  }
  expect(read).toBeGreaterThan(5)
})

afterEach(() => { vi.unstubAllGlobals() })
test('the scene\'s line draws it for the rocket the seat holds, with its speed, its altitude and its push over its weight', () => {
  let p = pen()
  vi.stubGlobal('document', { createElement: () => ({ style: {}, getContext: () => p.g }) })
  vi.stubGlobal('devicePixelRatio', 1)
  const R3 = scene.world.rocket3d as Rockets, data = {} as Flying
  ready(data, R3, 'MK1', [0, 0], 0, () => 0)
  const plugins: any = {
    render3d: { canvas: { after() {} } },
    wire: { rows: [{ id: 1, kind: 'player', data: { mine: true, held: { kind: 'rocket', id: 2 } } }, { id: 2, kind: 'rocket', data }], scene: { world: { rocket3d: R3 }, prefabs: { engine: { width: 1280, height: 720 } } } },
  }
  const me = navball(), plates = () => { p = pen(); me.draw(plugins); return p.texts.slice(-3).map(t => t.text) }
  expect(plates()[2]).toBe('T/W 0.0')
  launch(data)
  Object.assign(data, { throttle: 1, vel: [0, 122.6, 0], pos: [0, 1450.4, 0] })
  const [speed, altitude, push] = plates()
  expect([speed, altitude]).toEqual(['123 M/S', '1450 M'])
  expect(Number(push.slice(4))).toBeGreaterThan(1)
})
