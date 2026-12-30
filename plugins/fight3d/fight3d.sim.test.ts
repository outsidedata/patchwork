// fight3d on a scene the test writes: a striker, whose model's one clip `cut` turns its hips from a quarter right to
// a quarter left, its sword held out ahead of its hand, sweeping an arc in front of it; and a body of the same model a
// metre ahead, facing it. Both are anim's; melee3d sweeps the swing (`melee3d.fight3d.ts`), particle3d throws the
// blood (`particle3d.fight3d.ts`), and the body reacts with a clip of its rig (`anim.fight3d.ts`), or is jolted, its
// hips bent by the blow over the clip it stands in as anim poses it (`fight3d.anim.ts`, anim's `bends`) and springing
// back. The striker's rule strikes each step as its cut plays; the body's `hit` is fight3d's `wound`.
import { beforeAll, expect, test, vi } from 'vitest'
import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { loader, written } from '#plugins/loader/loader.sim.ts'
import { particle3d } from '#plugins/particle3d/particle3d.sim.ts'
import { posed, type Measure, type Numbers, type Rig } from '#plugins/anim/anim.sim.ts'
import type { Blow } from '#plugins/melee3d/melee3d.sim.ts'
import { freeze, settle, strike, wound } from './fight3d.sim.ts'
import { Vector3 } from 'three'

// Three's exporter reads its blobs back with a FileReader, which node does not have.
class Reader {
  result: ArrayBuffer | undefined
  onloadend = () => {}
  readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then(r => { this.result = r; this.onloadend() }) }
}

const FRAMES = 30
const STILL = ['idle', 'front', 'back', 'left', 'right', 'legs']
// The clips a knockdown plays: the body lies in `back` and gets up in `right`, as the test's rig stands for them.
const DOWN = { front: 'back', back: 'back', left: 'back', right: 'back' }
const UP = { front: 'right', back: 'right', left: 'right', right: 'right' }
// The model: hips a metre up, the head 0.7 m over them and the hand 0.3 m over and 0.2 m ahead of them, skinning a
// small box; the clip `cut` turns the hips from −90° to +90° about +y over a second, and each of `STILL` holds them.
async function model(): Promise<Uint8Array> {
  const root = new THREE.Group()
  const bone = (name: string, at: number[], parent?: THREE.Bone) => {
    const b = new THREE.Bone()
    b.name = name
    b.position.fromArray(at)
    parent?.add(b)
    return b
  }
  const hips = bone('Hips', [0, 1, 0])
  const head = bone('Head', [0, 0.7, 0], hips)
  const hand = bone('Hand', [0, 0.3, 0.2], hips)
  const g = new THREE.BoxGeometry(0.1, 0.1, 0.1)
  const n = g.getAttribute('position').count
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4))
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial())
  root.add(mesh, hips)
  mesh.bind(new THREE.Skeleton([hips, head, hand]))
  const turn = (u: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 + Math.PI * u).toArray()
  const cut = new THREE.AnimationClip('cut', -1, [new THREE.QuaternionKeyframeTrack('Hips.quaternion',
    Array.from({ length: FRAMES + 1 }, (_, i) => i / FRAMES), Array.from({ length: FRAMES + 1 }, (_, i) => turn(i / FRAMES)).flat())])
  const still = STILL.map(name => new THREE.AnimationClip(name, -1, [new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 1 / 30], [0, 0, 0, 1, 0, 0, 0, 1])]))
  vi.stubGlobal('FileReader', Reader)
  try {
    return new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true, animations: [cut, ...still] }) as ArrayBuffer)
  } finally {
    vi.unstubAllGlobals()
  }
}
let GLB: Uint8Array
beforeAll(async () => { GLB = await model() })

const measure = (dur: number): Measure => ({ dur, forward: 0, left: 0, yaw: 0, travel: [[0, 0, 0, 0], [dur, 0, 0, 0]] })
const RIG: Rig = {
  clips: { cut: { markers: { hit: 0.5 } }, idle: { loop: true }, front: {}, back: {}, left: {}, right: {}, legs: {} },
  roles: { still: 'idle' },
  table: { cut: measure(1), idle: measure(1 / 30), front: measure(0.5), back: measure(0.5), left: measure(0.5), right: measure(0.5), legs: measure(0.5) },
  // The sword held straight ahead of the hand.
  holds: { sword: { bone: 'Hand', way: [0, 0, 1] } },
}
const READS = { pos: 'pos', yaw: 'yaw', vel: 'vel', grounded: 'grounded', limp: 'limp' }
const ANIM: Numbers = {
  still: 0.05, shift: 0.75, leap: 0.5, landFall: 7.5, moves: 0.05, turns: 30,
  kinds: { striker: { rig: 'rig', model: 'model', glb: 'glb', fade: 0.2, reads: READS }, body: { rig: 'rig', model: 'model', glb: 'glb', fade: 0.2, reads: READS } },
}
const MELEE = {
  sheet: 'weapons', kinds: { striker: { anim: {} }, body: { anim: {} } }, limbs: { torso: { from: 'Hips', to: 'Head', radius: 0.15 } }, spacing: 0.04, edge: 2.5, clash: 0.04,
  mods: { behaviors: ['anim'] },
}
const FIGHT = {
  kinds: {
    striker: { stop: 0.1, strikes: { cut: { damage: 30, knock: 0, stop: 0.12 } } },
    body: {
      stop: 0.1, pace: 0.05, drag: 8, large: 25, low: [], blood: 'blood', home: 0.1,
      anim: { react: { small: { front: 'front', back: 'back', left: 'left', right: 'right' }, large: { front: 'front', back: 'back', left: 'left', right: 'right' }, low: 'legs' } },
    },
  },
  mods: { swing: 'melee3d', blood: 'particle3d', behaviors: ['anim'] },
}
const EFFECTS = { cap: 100, effects: { blood: [{ n: [4, 4], life: [0.5, 0.5], size: [0.02, 0.02], speed: [1, 1] }] } }
const DT = 1 / 60

// The striker and the body booted on a scene of `fight` as `world.fight3d`, the scene's mods loaded as a manager loads
// them. The striker's cut's playhead moves on a step at a time, held while its hitstop lasts, and it strikes each
// step; the body's clips are frozen (`freeze`) and its jolt settled each step, and its `hit` is `wound`.
async function fought(fight: unknown) {
  written('test/fight3d/rig.json', JSON.stringify(RIG))
  written('test/fight3d/weapons.json', JSON.stringify({ weapons: { sword: { length: 1 } } }))
  written('test/fight3d/model.glb', GLB)
  written('test/fight3d/effects.json', JSON.stringify(EFFECTS))
  const hits: Blow[] = []
  const s: Scene = {
    world: {
      anim: { ...structuredClone(ANIM), mods: { bends: ['fight3d'] } }, melee3d: MELEE, fight3d: fight, particle3d: { effects: 'effects', hold: 0.3 },
      loader: { assets: {
        weapons: { type: 'json', url: 'test/fight3d/weapons.json', preload: true },
        rig: { type: 'json', url: 'test/fight3d/rig.json', preload: true },
        glb: { type: 'binary', url: 'test/fight3d/model.glb', preload: true },
        effects: { type: 'json', url: 'test/fight3d/effects.json', preload: true },
      } },
    },
    prefabs: {
      loader: {},
      particle3d: { next: 1, live: [] },
      // The striker at the origin facing +z, playing its cut; the body a metre along +z, facing it.
      striker: { pos: [0, 0, 0], yaw: 0, limp: false, state: 'act', clip: 'cut', clipT: 0, melee: { name: 'sword' }, edges: {}, swing: null, struck: [], stop: 0 },
      body: { pos: [0, 0, 1], yaw: Math.PI, limp: false, clip: 'idle', clipT: 0, stop: 0, shove: [0, 0], hits: 0, since: 0, down: 0, fell: '', jolt: {}, at: [0, 1] },
    },
    actors: [{ is: 'loader' }, { is: 'particle3d' }, { is: 'striker' }, { is: 'body' }],
  }
  await prepare({}, [], s.world!)
  let w!: W
  const t = boot(s, {
    loader, particle3d,
    striker: { tick(me, dt, got) { w = got; me.data.clipT += dt * (me.data.stop > 0 ? 0 : 1); me.data.stop = Math.max(0, me.data.stop - dt); strike(got, me, dt) } },
    body: { tick(me, dt, got) { settle(got, me, dt * freeze(got, me, dt)) }, acts: { hit(me, got, seat, blow: Blow) { if (seat !== -1) return; hits.push(blow); wound(got, me, blow) } } },
  })
  const striker = t.rows.find(r => r.kind === 'striker') as Row
  const body = t.rows.find(r => r.kind === 'body') as Row
  const blood = t.rows.find(r => r.kind === 'particle3d') as Row
  const until = (done: () => boolean, most: number) => { for (let k = 0; k < most && !done(); k++) t.step(DT) }
  return { t, w: () => w, striker, body, blood, hits, until }
}

test('a strike that sweeps through a body lands one blow on it: both frozen, blood thrown, the body reacting to the side it was struck from', async () => {
  const { t, striker, body, blood, hits, until } = await fought(FIGHT)
  until(() => hits.length > 0, 60)
  expect(hits.map(b => [b.part, b.damage, b.knock, b.by])).toEqual([['torso', 30, 0, striker.id]])
  // The striker frozen for the strike's own hitstop, the body for its kind's (one step of it already run, as the
  // body ticks after the striker), its blow counted.
  expect(striker.data.stop).toBeCloseTo(0.12)
  expect(body.data.stop).toBeCloseTo(0.1 - DT)
  expect(body.data.hits).toBe(1)
  expect(blood.data.live.length).toBe(1)
  // The blade crosses ahead moving +x, so it came from −x: the body, facing −z, is struck on its left.
  expect(body.data.clip).toBe('left')
  // The rest of the cut lands no second blow.
  for (let k = 0; k < 60; k++) t.step(DT)
  expect(hits.length).toBe(1)
})

test('a body that jolts is bent at the hips by the blow over the clip it stands in, plays no clip, and springs back upright', async () => {
  const { body, hits, until, w } = await fought({
    ...FIGHT,
    kinds: {
      striker: { stop: 0.1, strikes: { cut: { damage: 30, knock: 4, stop: 0.12 } } },
      body: { ...FIGHT.kinds.body, anim: {}, jolt: { stiffness: 120, damping: 12, gain: 0.4, most: 0.7, limbs: { torso: { Hips: 1 } } } },
    },
  })
  const head = () => new Vector3().setFromMatrixPosition(posed(w(), body).get('Head')!)
  until(() => hits.length > 0, 60)
  const upright = new Vector3(0, 1.7, 0)
  expect(Object.keys(body.data.jolt)).toEqual(['Hips'])
  // The head, over the bent hips, is carried off where it stands upright, and the body still stands in its clip.
  expect(head().distanceTo(upright)).toBeGreaterThan(0.05)
  expect(body.data.clip).toBe('idle')
  until(() => Object.keys(body.data.jolt).length === 0, 60 * 4)
  expect(body.data.jolt).toEqual({})
  expect(head().distanceTo(upright)).toBeLessThan(0.001)
})

// A fight whose striker's cut lands `knock` and `damage` on a body that jolts by `jolt`, plays `anim`, and is knocked
// down by `knockdown` where it gives one.
const hurt = (jolt: object, knockdown?: object, anim: object = {}) => ({
  ...FIGHT,
  kinds: {
    striker: { stop: 0.1, strikes: { cut: { damage: 30, knock: 4, stop: 0.12 } } },
    body: { ...FIGHT.kinds.body, anim, jolt: { stiffness: 120, damping: 12, gain: 0.4, most: 0.7, ...jolt }, ...(knockdown ? { knockdown } : {}) },
  },
})

test('a joint the kind\'s body names is turned by the blow about the body\'s feet, whatever limb it landed on, and a joint the limb names keeps the limb\'s give', async () => {
  const lean = await fought(hurt({ limbs: {}, body: { Hips: 0.3, Head: 0.3 } }))
  lean.until(() => lean.hits.length > 0, 60)
  // the blow met the torso, which names no joint: only the body's two are turned
  expect(Object.keys(lean.body.data.jolt).sort()).toEqual(['Head', 'Hips'])
  // about the feet, at the body's own place, the head and the hips, the same blow and give, are turned the same
  const turn = (v: number[]) => Math.hypot(v[0], v[1], v[2])
  expect(turn(lean.body.data.jolt.Hips)).toBeGreaterThan(0.05)
  expect(turn(lean.body.data.jolt.Hips)).toBeCloseTo(turn(lean.body.data.jolt.Head), 6)
  // a joint both name takes the limb's give, turned about the joint, not the feet
  const both = await fought(hurt({ limbs: { torso: { Hips: 1 } }, body: { Hips: 5 } }))
  const only = await fought(hurt({ limbs: { torso: { Hips: 1 } } }))
  both.until(() => both.hits.length > 0, 60)
  only.until(() => only.hits.length > 0, 60)
  expect(both.body.data.jolt.Hips).toEqual(only.body.data.jolt.Hips)
})

test('a blow of a knockdown\'s damage throws the body, lays it down held in its clip, and after it has lain gets it up before it walks home', async () => {
  const { body, hits, until, w } = await fought(hurt({ limbs: { torso: { Hips: 1 } } }, { from: 25, knock: 6, drag: 3, lie: 0.5, stop: 0.2 }, { down: DOWN, up: UP }))
  until(() => hits.length > 0, 60)
  // thrown at the knockdown's launch, in place of the blow's, frozen for its hitstop, down in the clip that holds
  expect(Math.hypot(body.data.shove[0], body.data.shove[1])).toBeCloseTo(6)
  expect(body.data.stop).toBeCloseTo(0.2 - DT)
  expect([body.data.clip, body.data.holds, body.data.state]).toEqual(['back', true, 'act'])
  expect(body.data.down).toBeGreaterThan(0.4)
  // no jolt: the clip is the whole of its reaction
  expect(body.data.jolt).toEqual({})
  // a blow on a body that lies is counted, and the clip lies on
  wound(w(), body, hits[0])
  expect(body.data.hits).toBe(2)
  expect([body.data.clip, body.data.holds, body.data.jolt]).toEqual(['back', true, {}])
  until(() => body.data.down === 0, 60 * 4)
  expect([body.data.clip, body.data.holds, body.data.state]).toEqual(['right', false, 'act'])
})

test('a blow under the knockdown\'s damage is the body\'s jolt as it was, and a knockdown with no clip to lie in throws', async () => {
  const spared = await fought(hurt({ limbs: { torso: { Hips: 1 } } }, { from: 99, knock: 6, drag: 3, lie: 0.5 }, { down: DOWN, up: UP }))
  spared.until(() => spared.hits.length > 0, 60)
  expect(Object.keys(spared.body.data.jolt)).toEqual(['Hips'])
  expect([spared.body.data.clip, spared.body.data.down]).toEqual(['idle', 0])
  expect(Math.hypot(spared.body.data.shove[0], spared.body.data.shove[1])).toBeCloseTo(4)
  const bare = await fought(hurt({ limbs: { torso: { Hips: 1 } } }, { from: 25, knock: 6, drag: 3, lie: 0.5 }, { down: { front: 'back' }, up: UP }))
  expect(() => bare.until(() => bare.hits.length > 0, 60)).toThrow("fight3d kinds.body's anim gives no down clip for left")
})
