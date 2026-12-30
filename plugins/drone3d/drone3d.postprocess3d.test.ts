// The picture held for as long as the effect is told to hold one.
import { expect, test, vi } from 'vitest'
import * as THREE from 'three'
import { behaviors } from './drone3d.postprocess3d.ts'

test('while it is told to, a picture is held from half of `chop` to one and a half, and else every picture is let through', () => {
  const numbers = { loss: 0.5, snow: 0, tear: 0, bleed: 0, chop: 0.12 }
  const pass = behaviors().signal.make(numbers, { THREE, camera: new THREE.PerspectiveCamera() } as never)
  const live = new THREE.WebGLRenderTarget(4, 4), write = new THREE.WebGLRenderTarget(4, 4)
  let into: unknown
  const through: number[] = [], shown = { live: 0, held: 0 }
  const clock = vi.spyOn(performance, 'now')
  for (let frame = 0; frame < 360; frame++) {
    const t = frame / 60
    clock.mockReturnValue(t * 1000)
    numbers.chop = t < 3 ? 0.12 : 0
    const renderer = {
      setRenderTarget: (to: unknown) => { into = to },
      render: (quad: any) => {
        if (into !== write) through.push(t)
        else if (quad.material.uniforms.tColor.value === live.texture) { shown.live++; expect(t).toBeGreaterThanOrEqual(3) }
        else { shown.held++; expect(t).toBeLessThan(3) }
      },
    }
    pass.render(renderer as never, write, live, 0, false)
  }
  clock.mockRestore()
  expect(shown).toEqual({ live: 180, held: 180 })
  const waits = through.slice(1).map((t, i) => t - through[i])
  expect(Math.min(...waits)).toBeGreaterThanOrEqual(0.06 - 1e-6)
  expect(Math.max(...waits)).toBeLessThanOrEqual(0.18 + 1 / 60 + 1e-6)
})
