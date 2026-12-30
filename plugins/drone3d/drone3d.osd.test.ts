// The OSD's line and numbers, for a drone turned as three.js turns it.
import { expect, test, vi } from 'vitest'
import * as THREE from 'three'
import { drawOsd, horizon, osd } from './drone3d.osd.ts'

const DEG = Math.PI / 180
// nose `pitch` degrees up and the right side `roll` degrees down, whichever way it heads
const turned = (pitch: number, roll: number) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * DEG, 1.1, -roll * DEG, 'YXZ')).toArray()

test('the line is flat for a level drone, tilts against its roll, and has its pitch', () => {
  for (const [pitch, roll] of [[0, 0], [0, 30], [-25, 0], [40, -70], [10, 170]]) {
    const seen = horizon(turned(pitch, roll))
    expect(seen.pitch).toBeCloseTo(pitch, 6)
    expect(seen.tilt / DEG).toBeCloseTo(-roll, 6)
  }
})

test('the crosshair is about the middle and stays there as the drone turns', () => {
  // Each line drawn, where it is on the screen: the horizon is drawn on a turned pen, and the crosshair on a straight one.
  const cross = (pitch: number, roll: number) => {
    const kept: number[] = [], lines: number[][] = []
    let turn = 0, from: number[] = []
    const at = (x: number, y: number) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]
    const pen: Record<string, any> = {
      save: () => kept.push(turn), restore: () => { turn = kept.pop()! }, rotate: (a: number) => { turn += a },
      moveTo: (x: number, y: number) => { from = at(x, y) }, lineTo: (x: number, y: number) => lines.push([...from, ...at(x, y)]),
    }
    drawOsd(new Proxy(pen, { get: (t, k: string) => t[k] ?? (() => {}) }) as never, { pos: [5, 42.4, 9], rot: turned(pitch, roll), vel: [6, 0, 8] })
    return lines.filter(l => l.every(v => Math.abs(v) < 30))
  }
  const level = cross(0, 0)
  expect(level.length).toBeGreaterThan(0)
  const [x, y] = [0, 1].map(i => level.reduce((sum, l) => sum + l[i] + l[i + 2], 0))
  expect(x).toBeCloseTo(0)
  expect(y).toBeCloseTo(0)
  expect(cross(-25, 40)).toEqual(level)
})

test('the speed is on the left in km/h and the height on the right in metres', () => {
  const texts: [string, number][] = []
  const pen = new Proxy({ fillText: (text: string, x: number) => texts.push([text, x]) } as Record<string, any>, { get: (t, k: string) => t[k] ?? (() => {}) })
  drawOsd(pen as never, { pos: [5, 42.4, 9], rot: turned(0, 0), vel: [6, 0, 8] })
  expect(texts.map(t => t[0])).toEqual(['36 KMH', '42 M'])
  expect(texts[0][1]).toBe(-texts[1][1])
})

test('with realistic modeling the battery is under them, and says when it is low', () => {
  const written = (low: boolean) => {
    const texts: string[] = []
    const pen = new Proxy({ fillText: (text: string) => texts.push(text) } as Record<string, any>, { get: (t, k: string) => t[k] ?? (() => {}) })
    drawOsd(pen as never, { pos: [5, 42.4, 9], rot: turned(0, 0), vel: [6, 0, 8], flight: { cell: 3.468, low, amps: 41.7, used: 0.8504 } })
    return texts
  }
  expect(written(true)).toEqual(['36 KMH', '42 M', '3.47V', 'LOW BATTERY', '42A 850MAH'])
  expect(written(false)).toEqual(['36 KMH', '42 M', '3.47V', '42A 850MAH'])
})

test('the OSD is in the picture render3d draws, before its effects, and not on the page over it', () => {
  const canvas = { getContext: () => new Proxy({}, { get: () => () => {} }) }
  vi.stubGlobal('document', { createElement: () => canvas })
  const page: unknown[] = [], overlay = { scene: new THREE.Scene() }
  const world = { drone3d: { osd: true } }
  const plugins = { wire: { scene: { world } }, render3d: { THREE, overlay, canvas: { width: 1280, height: 720, after: (c: unknown) => page.push(c) } } }
  const over = osd()
  over.draw(plugins as never)
  const [shown] = overlay.scene.children as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[]
  expect(shown.material.uniforms.osd.value.image).toBe(canvas)
  expect(page).toEqual([])
  world.drone3d.osd = false
  over.draw(plugins as never)
  expect(overlay.scene.children).toEqual([])
  vi.unstubAllGlobals()
})
