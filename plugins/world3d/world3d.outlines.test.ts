import { describe, expect, it } from 'vitest'
import { edgesOf } from './world3d.outlines.ts'

const placed = (word: string, shape: any) => ({ id: -1, kind: 'k', k: {} as any, word, shape: { [word]: shape } })

describe('world3d outlines', () => {
  it('a box is its twelve edges, from its foot to its top', () => {
    const e = edgesOf(placed('box', { pos: [0, 1, 0], size: [2, 3, 4], yaw: 0 }))
    expect(e.length).toBe(24)
    expect(Math.min(...e.map(p => p[1]))).toBe(1)
    expect(Math.max(...e.map(p => p[1]))).toBe(4)
  })
  it('a plane rises by its slope along its length', () => {
    const e = edgesOf(placed('plane', { pos: [0, 0, 0], size: [2, 4], yaw: 0, slope: 0.5 }))
    expect(e.length).toBe(8)
    expect(Math.max(...e.map(p => p[1]))).toBe(1)
  })
  it('a cylinder is two rings and their uprights; triangles are three edges each', () => {
    expect(edgesOf(placed('cylinder', { pos: [0, 0, 0], radius: 1, height: 2 })).length).toBe(32 * 6)
    expect(edgesOf(placed('triangles', { triangles: [[[0, 0, 0], [1, 0, 0], [0, 0, 1]]] })).length).toBe(6)
  })
})
