import { describe, expect, it } from 'vitest'
import { boxOf, cut, type Surface } from './decal3d.cut.ts'

// A flat square floor of `n` × `n` cells, `size` metres across, at y = 0, facing up.
function floor(n: number, size: number): Surface {
  const at: number[] = [], normal: number[] = [], index: number[] = []
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    at.push(-size / 2 + (size * i) / n, 0, -size / 2 + (size * j) / n)
    normal.push(0, 1, 0)
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1
    index.push(a, c, b, b, c, d)
  }
  return { at, out: at, normal, index }
}

// The area of a cut's triangles.
function area(p: number[]) {
  let sum = 0
  for (let i = 0; i < p.length; i += 9) {
    const e1 = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]]
    const e2 = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    sum += Math.hypot(c[0], c[1], c[2]) / 2
  }
  return sum
}

describe('decal3d cut', () => {
  it('cuts a mark of its own size out of a floor of many cells, its picture spanning 0 to 1', () => {
    const box = boxOf([0.13, 0, -0.27], [0, -1, 0], [0.5, 0.3], 0.1, 0)
    const c = cut(floor(10, 4), box, 0.5, 0)
    expect(c.count % 3).toBe(0)
    expect(area(c.position)).toBeCloseTo(0.5 * 0.3, 6)
    const u = c.uv.filter((_, i) => i % 2 === 0), v = c.uv.filter((_, i) => i % 2 === 1)
    expect(Math.min(...u)).toBeCloseTo(0, 6)
    expect(Math.max(...u)).toBeCloseTo(1, 6)
    expect(Math.min(...v)).toBeCloseTo(0, 6)
    expect(Math.max(...v)).toBeCloseTo(1, 6)
  })

  it('lifts each corner off the surface along its normal', () => {
    const c = cut(floor(4, 4), boxOf([0, 0, 0], [0, -1, 0], [1, 1], 0.1, 0), 0.5, 0.01)
    for (let i = 1; i < c.position.length; i += 3) expect(c.position[i]).toBeCloseTo(0.01, 9)
  })

  it('wraps round the corner of a box, onto both faces it is pressed into', () => {
    // two faces of a box meeting at the edge x = 0, z = 0: one facing +z (x < 0), one facing +x (z < 0)
    const at = [
      -1, 0, 0, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 1, 0, -1, 1, 0,
      0, 0, 0, 0, 0, -1, 0, 1, -1, 0, 0, 0, 0, 1, -1, 0, 1, 0,
    ]
    const normal = [...Array(6)].flatMap(() => [0, 0, 1]).concat([...Array(6)].flatMap(() => [1, 0, 0]))
    const s: Surface = { at, out: at, normal, index: null }
    const press = [-Math.SQRT1_2, 0, -Math.SQRT1_2]
    const c = cut(s, boxOf([0, 0.5, 0], press, [0.4, 0.4], 0.5, 0), Math.cos((60 * Math.PI) / 180), 0)
    const onFront = c.normal.filter((_, i) => i % 3 === 2 && c.normal[i] > 0.5).length
    const onSide = c.normal.filter((_, i) => i % 3 === 0 && c.normal[i] > 0.5).length
    expect(onFront).toBeGreaterThan(0)
    expect(onSide).toBeGreaterThan(0)
    // each face takes half of a mark 0.4 across, pressed square into the edge: 0.2/cos(45°) of it each, 0.4 tall
    expect(area(c.position)).toBeCloseTo(2 * 0.4 * (0.2 / Math.SQRT1_2), 6)
  })

  it('leaves faces turned away from the press, and those steeper than its angle, unmarked', () => {
    // a thin plate: its top facing up, its bottom facing down, both inside the box
    const top = [-1, 0.01, -1, -1, 0.01, 1, 1, 0.01, -1]
    const bottom = [-1, -0.01, -1, 1, -0.01, -1, -1, -0.01, 1]
    const at = [...top, ...bottom]
    const normal = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]
    const c = cut({ at, out: at, normal, index: null }, boxOf([-0.5, 0, -0.5], [0, -1, 0], [0.2, 0.2], 0.1, 0), 0.5, 0)
    expect(c.count).toBeGreaterThan(0)
    for (let i = 1; i < c.normal.length; i += 3) expect(c.normal[i]).toBe(1)
    // a wall square to the floor's press takes none at a 60° angle
    const wall = [0, 0, -1, 0, 1, 1, 0, 0, 1]
    const none = cut({ at: wall, out: wall, normal: [1, 0, 0, 1, 0, 0, 1, 0, 0], index: null }, boxOf([0, 0.5, 0], [0, -1, 0], [1, 1], 1, 0), 0.5, 0)
    expect(none.count).toBe(0)
  })

  it('writes the corners in the frame it is handed, cut where they stand in the world', () => {
    // the floor stands 3 m up and 2 m along x in the world; its own frame has it at the origin
    const own = floor(2, 2)
    const at = Array.from(own.at, (v, i) => v + (i % 3 === 0 ? 2 : i % 3 === 1 ? 3 : 0))
    const c = cut({ ...own, at }, boxOf([2, 3, 0], [0, -1, 0], [0.5, 0.5], 0.1, 0), 0.5, 0)
    for (let i = 0; i < c.position.length; i += 3) {
      expect(Math.abs(c.position[i])).toBeLessThanOrEqual(0.25 + 1e-9)
      expect(c.position[i + 1]).toBe(0)
    }
  })

  it('carries the bones of a skin, blending them where it clips, four a corner adding to one', () => {
    // one triangle: its corners on bones 0, 1 and 2, whole
    const at = [-1, 0, -1, -1, 0, 1, 1, 0, -1]
    const s: Surface = {
      at, out: at, normal: [0, 1, 0, 0, 1, 0, 0, 1, 0], index: null,
      skin: { index: [0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0], weight: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] },
    }
    const c = cut(s, boxOf([-0.5, 0, -0.5], [0, -1, 0], [0.6, 0.6], 0.1, 0), 0.5, 0)
    expect(c.skinIndex!.length).toBe(c.count * 4)
    expect(c.skinWeight!.length).toBe(c.count * 4)
    let blended = 0
    for (let k = 0; k < c.count; k++) {
      const w = c.skinWeight!.slice(k * 4, k * 4 + 4)
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
      if (w.filter(x => x > 0).length > 1) blended++
    }
    // every corner of the mark lies inside the triangle, so each is a blend of the three bones
    expect(blended).toBe(c.count)
  })
})

describe('decal3d boxOf', () => {
  it('stands a mark on a wall upright and unmirrored, seen from in front of it', () => {
    // a wall facing +z, pressed along −z: right is +x and up is +y, as an eye in front of it sees
    const b = boxOf([0, 1, 0], [0, 0, -1], [1, 0.5], 0.1, 0)
    expect(b.right[0]).toBeCloseTo(1, 9)
    expect(b.up[1]).toBeCloseTo(1, 9)
    expect(b.half).toEqual([0.5, 0.25, 0.1])
  })

  it('turns a mark on a floor from the world\'s −z, and by its spin about the press', () => {
    const b = boxOf([0, 0, 0], [0, -1, 0], [1, 1], 0.1, 0)
    expect(b.up[2]).toBeCloseTo(-1, 9)
    const turned = boxOf([0, 0, 0], [0, -1, 0], [1, 1], 0.1, Math.PI / 2)
    expect(Math.abs(turned.up[0])).toBeCloseTo(1, 9)
  })

  it('throws on a press along no direction', () => {
    expect(() => boxOf([0, 0, 0], [0, 0, 0], [1, 1], 0.1, 0)).toThrow('pressed along no direction')
  })
})
