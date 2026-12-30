import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { RectAreaLight } from 'three'
import { lightLines, lightMarks, UNLIMITED } from './world3d.panel.ts'

const near = (a: number[] | null, b: number[]) => a!.forEach((n, i) => expect(n).toBeCloseTo(b[i]))

describe('world3d god view light marks', () => {
  it('a spot: its kind, place, way, cone, inner cone, reach and shadow', () => {
    const s = new T.SpotLight(0xff8000, 2, 6, Math.PI / 6, 0.5)
    s.position.set(1, 4, 0); s.target.position.set(1, 0, 0); s.castShadow = true
    const m = lightMarks(s, T)
    expect(m.kind).toBe('spot')
    near(m.at, [1, 4, 0]); near(m.way, [0, -1, 0]); near(m.colour, [1, s.color.g / s.color.r, 0])
    expect(m.reach).toBe(6); expect(m.angle).toBeCloseTo(Math.PI / 6); expect(m.inner).toBeCloseTo(Math.PI / 12)
    expect(m.shadow).toBe(true); expect(m.on).toBe(true)
    // the cone's lines reach no further than its reach
    const far = Math.max(...lightLines(m, T).map(p => Math.hypot(p[0] - 1, p[1] - 4, p[2])))
    expect(far).toBeCloseTo(6)
  })
  it('a point with no distance is drawn to UNLIMITED; off when its intensity is 0; no way', () => {
    const m = lightMarks(new T.PointLight(0xffffff, 0, 0), T)
    expect(m.kind).toBe('point'); expect(m.way).toBeNull(); expect(m.reach).toBe(UNLIMITED); expect(m.on).toBe(false)
  })
  it('a rectangle: its size and the way its lit face looks', () => {
    const r = new RectAreaLight(0xffffff, 1, 2, 1)
    r.position.set(0, 2, 0); r.lookAt(0, 2, 5)
    const m = lightMarks(r, T)
    expect(m.kind).toBe('rect'); expect(m.size).toEqual([2, 1]); near(m.way, [0, 0, 1])
  })
  it('a directional light points from it to its target; a hemisphere light is another kind', () => {
    const d = new T.DirectionalLight(); d.position.set(0, 10, 0)
    near(lightMarks(d, T).way, [0, -1, 0])
    expect(lightMarks(new T.HemisphereLight(), T).kind).toBe('other')
  })
})
