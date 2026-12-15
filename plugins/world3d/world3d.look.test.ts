import { expect, test } from 'vitest'
import * as THREE from 'three'
import { looked } from './world3d.look.ts'
import type { Look } from './world3d.rooms.ts'

const OUTSIDE: Look = { exposure: 1, ambient: { color: '#000000', intensity: 0 }, sky: 1, fog: { color: '#8899aa', density: 0.004 }, grade: { tint: '#ffffff', saturation: 1, contrast: 1 } }
const INSIDE: Look = { exposure: 2, ambient: { color: '#3a3328', intensity: 0.15 }, sky: 0, fog: { color: '#2a241c', density: 0.02 }, grade: { tint: '#ffd9a8', saturation: 0.9, contrast: 1.05 } }

// a scene lit by a sun and a sky, the frame's exposure 1.5, and the passes handed to render3d
function frame(fog?: THREE.FogExp2) {
  const scene = new THREE.Scene()
  const sun = new THREE.DirectionalLight(0xffffff, 3)
  const sky = new THREE.HemisphereLight(0xffffff, 0x444444, 1)
  scene.add(sun, sky)
  scene.environmentIntensity = 1
  if (fog) scene.fog = fog
  const renderer = { toneMappingExposure: 1.5 } as THREE.WebGLRenderer
  const passes = new Map<string, unknown>()
  const look = looked(THREE, scene, (key, effect) => passes.set(key, effect))
  return { scene, sun, sky, renderer, passes, look }
}

test("each look laid takes the frame its way: a room's shuts the sky out, the outdoor one lets it back in", () => {
  const { scene, sun, sky, renderer, passes, look } = frame()
  look.lay(renderer, INSIDE)
  expect(renderer.toneMappingExposure).toBe(3)
  expect(sun.intensity).toBe(0)
  expect(sky.intensity).toBe(0)
  expect(scene.environmentIntensity).toBe(0)
  const ambient = scene.getObjectByName('world3d ambient') as THREE.AmbientLight
  expect(ambient.intensity).toBe(0.15)
  expect((scene.fog as THREE.FogExp2).density).toBe(0.02)
  const grade = passes.get('world3d grade') as { uniforms: Record<string, { value: any }> }
  expect(grade.uniforms.saturation.value).toBe(0.9)
  expect(grade.uniforms.contrast.value).toBe(1.05)
  look.lay(renderer, OUTSIDE)
  expect(renderer.toneMappingExposure).toBe(1.5)
  expect(sun.intensity).toBe(3)
  expect(sky.intensity).toBe(1)
  expect(scene.environmentIntensity).toBe(1)
  expect(ambient.intensity).toBe(0)
  expect((scene.fog as THREE.FogExp2).density).toBe(0.004)
  expect(grade.uniforms.saturation.value).toBe(1)
  expect(grade.uniforms.contrast.value).toBe(1)
})

test('a value the scene sets again each frame is taken again, and one left alone is not compounded', () => {
  const { sun, renderer, look } = frame()
  look.lay(renderer, INSIDE)
  look.lay(renderer, INSIDE)
  expect(renderer.toneMappingExposure).toBe(3)
  // the sky sets its exposure and its sun again for the next frame
  renderer.toneMappingExposure = 1.2
  sun.intensity = 2
  look.lay(renderer, { ...INSIDE, sky: 0.5 })
  expect(renderer.toneMappingExposure).toBe(2.4)
  expect(sun.intensity).toBe(1)
})

test("the scene's own fog takes each look's colour and density", () => {
  const fog = new THREE.FogExp2(0x112233, 0.5)
  const { scene, renderer, look } = frame(fog)
  look.lay(renderer, INSIDE)
  expect(scene.fog).toBe(fog)
  expect(fog.density).toBe(0.02)
  expect(fog.color.getHexString()).toBe(new THREE.Color('#2a241c').getHexString())
  look.lay(renderer, OUTSIDE)
  expect(scene.fog).toBe(fog)
  expect(fog.density).toBe(0.004)
  expect(fog.color.getHexString()).toBe(new THREE.Color('#8899aa').getHexString())
})
