// rocket3d drawn by a page of a wire, three's own objects and items with the kit's joints: a small rocket stood on the ground,
// its parts where its list has them, and its nozzle and flaps as the stick is pushed.
import * as THREE from 'three'
import { expect, test } from 'vitest'
import { rocket3d } from './rocket3d.plugin.ts'
import { derivedOf, nozzleOf, ready, rotate, type Flying, type Rockets } from './rocket3d.sim.ts'

const R: Rockets = {
  gravity: 9.81, throttleRate: 0.5, grip: 1, steer: { answer: 3, turn: 1, roll: 0.4 }, kinds: ['rocket'],
  rockets: { it: { parts: [
    { part: 'small_engine', at: [0, 0, 0] }, { part: 'small_tail_section', at: [0, 0, 0] }, { part: 'small_tank_long', at: [0, 1.2, 0] },
    { part: 'small_nose_cone', at: [0, 6.2, 0] }, { part: 'small_fin', at: [0, 0, -1] }, { part: 'small_fin', at: [-1, 0, 0], turn: 90 },
    { part: 'small_fin', at: [0, 0, 1], turn: 180 }, { part: 'small_fin', at: [1, 0, 0], turn: 270 },
  ] } },
}
const JOINTS: Record<string, { bone: string; joint: number; axis: number[] }[]> = {
  small_engine: [{ bone: 'ring', joint: 0, axis: [1, 0, 0] }, { bone: 'nozzle', joint: 1, axis: [0, 0, -1] }],
  small_fin: [{ bone: 'flap', joint: 0, axis: [0, 0, -1] }],
}
function page() {
  const made: Record<string, THREE.Object3D[]> = {}, scene = new THREE.Scene(), data = {} as Flying
  ready(data, R, 'it', [5, 7], 0, () => 2)
  const mesh = (part: string) => {
    const bones = (JOINTS[part] ?? []).map(() => new THREE.Bone()), o = Object.assign(new THREE.Object3D(), { skeleton: { bones } })
    bones.forEach((b, i) => (i ? bones[i - 1] : o).add(b))
    ;(made[part] ??= []).push(o)
    return o
  }
  const plugins: any = {
    render3d: { THREE, scene }, item3d: { ready: () => true, mesh, sidecar: (part: string) => ({ clips: { joints: JOINTS[part] } }) },
    wire: { n: 1, rows: [{ id: 3, kind: 'rocket', data }], scene: { world: { rocket3d: R } } },
  }
  const me = rocket3d()
  const draw = () => { plugins.wire.n++; me.afterTick(plugins); scene.updateMatrixWorld(true) }
  return { made, scene, data, plugins, me, draw }
}
const near = (a: THREE.Vector3, b: number[], digits = 5) => a.toArray().forEach((v, i) => expect(v).toBeCloseTo(b[i], digits))

test('a rocket on the ground has every part of its list where the list has it, and goes with its row', () => {
  const { made, scene, plugins, draw } = page()
  draw()
  const at = (part: string, i = 0) => made[part][i].getWorldPosition(new THREE.Vector3())
  near(at('small_engine'), [5, 4, 7]) // it stands on its bell, 2 m under the engine's zero
  near(at('small_nose_cone'), [5, 10.2, 7])
  const out = (i: number) => at('small_fin', i).sub(at('small_tail_section'))
  expect(out(0).length()).toBeCloseTo(1, 5)
  expect(out(0).dot(out(1))).toBeCloseTo(0, 5)
  plugins.wire.rows = []
  draw()
  expect(scene.children).toEqual([])
})

test('the stick tilts the nozzle the way its exhaust leaves it and turns the flaps, and let go they come back', () => {
  const { made, data, draw } = page(), nozzle = () => (made.small_engine[0] as any).skeleton.bones[1] as THREE.Bone
  const flaps = () => made.small_fin.map(o => ((o as any).skeleton.bones[0] as THREE.Bone).quaternion.angleTo(new THREE.Quaternion()))
  for (const steer of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    data.steer = steer
    draw()
    const way = rotate(data.rot, nozzleOf(derivedOf(R, 'it').engines[0], steer).dir)
    near(new THREE.Vector3(0, -1, 0).transformDirection(nozzle().matrixWorld), way, 2)
    expect(Math.max(...flaps())).toBeCloseTo((25 * Math.PI) / 180, 5)
  }
  data.steer = [0, 0, 0]
  draw()
  expect(Math.max(...flaps())).toBeCloseTo(0, 5)
  near(new THREE.Vector3(0, -1, 0).transformDirection(nozzle().matrixWorld), [0, -1, 0])
})
