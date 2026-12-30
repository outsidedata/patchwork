// archer3d's browser half, handed a page made by hand: a wire of one archer's row, a scene and a loader of three.js
// objects, and a bow in its hands, with the mods it asks for from a game folder the test writes. What it draws is read
// off `arrows()` and off the bow.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { loader as assets, written } from '#plugins/loader/loader.sim.ts'
import { archer3d, type Round } from './archer3d.plugin.ts'
import type { Now, State } from './archer3d.sim.ts'

const DT = 1 / 60, LONG = 0.8
const root = mkdtempSync(join(tmpdir(), 'archer3d-page-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
mkdirSync(join(root, 'plugins/stand'), { recursive: true })
writeFileSync(join(root, 'plugins/stand/stand.archer3d.ts'), `
export const rounds = plugins => plugins.stand.rounds
export const carried = plugins => plugins.stand.bow
`)
const url = '/archer3d-page-test/archery.json'
const yew = {
  item: 'bow', grip: { at: [0, 0, 0.4], turn: [0, 0, 0] }, string: { relaxed: [0, -0.1, 0.4], full: [0, -0.6, 0.4], hand: { at: [0, 0, 0], turn: [0, 0, 0] } },
  motions: { equip: 'e', ready: 'r', draw: 'd', drawn: 'h', loose: 'l', disarm: 'a' }, keys: { out: 'o', draw: 'd', loose: 'l', drop: 'p', away: 'a' },
  drops: [], draws: [{ t: 0, flight: 'f', damage: 1 }], nock: [0, 1.5, 0], range: 50,
  arrow: { model: 'arrow', sink: 0.1, stand: 2, from: 0.1 }, bend: { clip: 'bow_draw', seconds: 1.2, from: 0.2, over: 0.4 },
}
written(url, JSON.stringify({ bows: {
  yew, bough: { ...yew, item: 'bough' }, stiff: { ...yew, bend: { ...yew.bend, clip: 'bow_bend' } }, empty: { ...yew, arrow: { ...yew.arrow, model: 'arow' } },
} }))

async function page(plugins = ['item3d', 'shipped', 'archer3d', 'render3d']) {
  const world: Record<string, any> = {
    scenemanager: { home: pathToFileURL(root + '/').href }, shipped: { plugins: ['stand'] },
    loader: { assets: { archery: { type: 'json', url, preload: true } } },
    archer3d: { sheet: 'archery', mods: { rounds: 'stand', carried: 'stand' } },
  }
  await prepare({ loader: assets }, [{ id: 1, kind: 'loader', data: {} }], world)
  const bow = new THREE.Object3D(), string = new THREE.Object3D()
  string.name = 'string'
  bow.add(string)
  const posed: number[] = []
  const row = { id: 7, kind: 'archer', data: { bow: undefined as Now | undefined } }
  const made = archer3d()
  const all = {
    wire: { rows: [row], n: 0, scene: { world, plugins, prefabs: { engine: { dt: DT } } } },
    stand: { rounds: [] as Round[], bow },
    item3d: { ready: (item: string) => { if (item !== 'bow') throw new Error('no such item'); return true }, sidecar: () => ({ clips: { things: [{ thing: 'bow', clips: { bow_draw: {} } }] } }), pose: (_o: unknown, [{ t }]: { t: number }[]) => posed.push(t) },
    loader: { ready: () => true, catalogued: (name: string) => (name === 'arrow' ? {} : undefined), model: () => {
      const scene = new THREE.Object3D(), tip = new THREE.Object3D()
      tip.name = 'tip'
      tip.position.z = -LONG
      scene.add(tip)
      return { scene }
    } },
    render3d: { THREE, scene: new THREE.Scene(), dress: (m: unknown) => m },
  }
  // A frame with the bow `t` seconds into `state`.
  const frame = (state: State, t: number, steps = 1, name = 'yew') => {
    row.data.bow = { name, state, t, held: false, shots: 1 }
    all.wire.n += steps
    made.afterTick(all as unknown as Plugins)
    return made.arrows()
  }
  return { ...all, frame, bow, string, posed, made }
}
const tipOf = (o: THREE.Object3D) => { o.updateMatrixWorld(true); return o.getObjectByName('tip')!.getWorldPosition(new THREE.Vector3()) }

test('an arrow in the air lies along its way with its tip at the round, stands sunk where it hit, and goes', async () => {
  const { frame, stand, render3d } = await page()
  const way = new THREE.Vector3(1, -1, 2).normalize()
  stand.rounds = [{ from: 7, n: 1, pos: [0, 3, 1], way: way.toArray(), gone: 0, hit: false }]
  let { flying, standing } = frame('loose', 0)
  expect(flying).toHaveLength(1)
  expect(flying[0].position.distanceTo(new THREE.Vector3(0, 3, 1))).toBeLessThan(1e-6) // its tail on the string it leaves
  stand.rounds = [{ ...stand.rounds[0], pos: [1, 2, 3], gone: 2.4 }]
  ;({ flying, standing } = frame('loose', 0.02))
  expect(tipOf(flying[0]).distanceTo(new THREE.Vector3(1, 2, 3))).toBeLessThan(1e-6)
  expect(new THREE.Vector3(0, 0, -1).applyQuaternion(flying[0].quaternion).distanceTo(way)).toBeLessThan(1e-6)

  stand.rounds = [{ ...stand.rounds[0], pos: [2, 1, 5], hit: true }]
  ;({ flying, standing } = frame('ready', 0))
  expect(flying).toHaveLength(0)
  expect(tipOf(standing[0]).distanceTo(new THREE.Vector3(2, 1, 5).addScaledVector(way, 0.1))).toBeLessThan(1e-6)

  stand.rounds = []
  expect(frame('ready', 1, 100).standing).toHaveLength(1)
  expect(frame('ready', 2, 30).standing).toHaveLength(0)
  expect(render3d.scene.children).toHaveLength(0)
})

test('the bow bends with the draw and the arrow rides its string; loosed it is straight at once, dropped it is let down', async () => {
  const { frame, bow, string, posed } = await page()
  bow.position.set(0, 1.4, 0.5)
  expect(frame('draw', 0.05).nocked).toHaveLength(0)
  frame('draw', 0.4)
  expect(posed.at(-1)).toBeCloseTo(0.6) // half of its 1.2 s
  const { nocked } = frame('drawn', 0)
  expect(posed.at(-1)).toBeCloseTo(1.2)
  expect(string.position.toArray()).toEqual([0, 0.4, 0.6]) // the kit's y −0.6, behind the bow
  expect(nocked[0].position.distanceTo(new THREE.Vector3(0, 1.8, 1.1))).toBeLessThan(1e-6)

  expect(frame('loose', 0).nocked).toHaveLength(0)
  expect(posed.at(-1)).toBe(0)

  frame('ready', 0); frame('draw', 0.7); frame('drawn', 0.1)
  frame('ready', 0.1)
  expect(posed.at(-1)).toBeCloseTo(0.9) // a quarter of the way down
  frame('ready', 0.5)
  expect(posed.at(-1)).toBeCloseTo(0)
})

test('an item, a clip or an arrow that is not there throws, naming the bow and the field', async () => {
  const { frame } = await page()
  expect(() => frame('ready', 0, 1, 'bough')).toThrow(/bough's item names bough/)
  expect(() => frame('ready', 0, 1, 'stiff')).toThrow(/stiff's bend\.clip names bow_bend/)
  expect(() => frame('ready', 0, 1, 'empty')).toThrow(/empty's arrow\.model names arow/)
})

test('listed after render3d, it throws', async () => {
  const { frame } = await page(['item3d', 'shipped', 'render3d', 'archer3d'])
  expect(() => frame('ready', 0)).toThrow(/before render3d/)
})
