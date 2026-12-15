// A web woven between two crates over the floor (`web.ts`): the same twice; its free zone empty of all but spokes;
// deeper below its hub than above; its scaffold there while it is built and gone when it is done; the spider at the
// end of every thread as it is laid; and too little round it to hang from throws, naming the web.
import { expect, test } from 'vitest'
import { lineBox } from '#plugins/shapes3d/shapes3d.sim.ts'
import { at, threadsAt, weave, type Meets, type V, type WebEntry } from './web.ts'

const orb: WebEntry = {
  holds: { count: 12, reach: 1.2, frame: 0.8 },
  radii: 32,
  hub: { radius: 0.025, loops: 3 },
  free: 0.06,
  scaffold: 0.05,
  capture: { edge: 0.01, apart: 0.009, wide: 1.5, drop: 0.3 },
  pace: { lay: 0.4, walk: 0.8 },
  catch: { thick: 0.05 },
  look: { silk: '#ffffff', opacity: 1, spider: { walk: 'spider_walk', still: 'spider_still' } },
}
const crate = (x: number) => ({ pos: [x, 0, 0], size: [0.4, 0.6, 0.4], yaw: 0 })
const meets: Meets[] = [crate(-0.5), crate(0.5)].map(b => (from, dir, far) => lineBox(b, from, dir, far, 0))
const HUB: V = [0, 0.3, 0]
const woven = () => weave('orb', orb, HUB, 0, 0, meets)
const far = (p: V) => Math.hypot(p[0] - HUB[0], p[1] - HUB[1], p[2] - HUB[2])

test('the same web twice, point for point', () => {
  expect(woven()).toEqual(woven())
})

test('the finished web: nothing in its free zone but spokes, and more spiral below the hub than above', () => {
  const w = woven()
  const { lines, spider } = threadsAt(w, w.total)
  expect(spider).toEqual(HUB)
  // every end of a thread is in the hub's loops or out past the free zone
  for (const p of lines) expect(far(p) <= orb.hub.radius + 1e-9 || far(p) >= orb.free - 1e-9).toBe(true)
  // crossings of the spoke straight up and of the one straight down, short of where each meets the frame
  const on = (sign: number) => {
    const ps = lines.filter(p => Math.abs(p[0] - HUB[0]) < 1e-9 && Math.sign(p[1] - HUB[1]) === sign && far(p) > orb.free - 1e-9)
    const end = Math.max(...ps.map(far))
    return ps.filter(p => far(p) < end - 1e-6)
  }
  expect(on(1).length).toBeGreaterThan(0)
  expect(on(-1).length).toBeGreaterThan(on(1).length)
})

test('the scaffold is there while the web is built and gone when it is done', () => {
  const w = woven()
  const scaffold = w.threads.filter(t => t.gone !== Infinity)
  expect(scaffold.length).toBeGreaterThan(0)
  for (const t of scaffold) {
    expect(t.gone).toBeLessThanOrEqual(w.total)
    expect(t.gone).toBeGreaterThan(t.laid)
  }
  expect(threadsAt(w, scaffold[0].laid).lines.length).toBeGreaterThan(0)
  expect(threadsAt(w, w.total).lines.length / 2).toBe(w.threads.length - scaffold.length)
})

test('while a thread is laid, it runs from where it was fixed to the spider', () => {
  const w = woven()
  for (const g of w.legs.filter(l => l.thread >= 0).filter((_, i) => i % 37 === 0)) {
    const t = (g.t0 + g.t1) / 2
    const { spider } = at(w, t)
    const mid: V = [(g.from[0] + g.to[0]) / 2, (g.from[1] + g.to[1]) / 2, (g.from[2] + g.to[2]) / 2]
    spider.forEach((v, i) => expect(v).toBeCloseTo(mid[i], 9))
    const { lines } = threadsAt(w, t)
    const th = w.threads[g.thread]
    expect(lines.some((p, i) => i % 2 === 0 && p === th.a && lines[i + 1].every((v, k) => Math.abs(v - spider[k]) < 1e-9))).toBe(true)
  }
})

test('a web with too little round it to hang from throws, naming the web', () => {
  expect(() => weave('orb', orb, [0, 3, 0], 0, 0, [])).toThrow('bugs3d: the web orb at [0, 3, 0] finds 0 holds within 1.2 metres, and it hangs from three or more')
})
