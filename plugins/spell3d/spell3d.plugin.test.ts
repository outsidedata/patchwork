// spell3d's browser half, handed a page made by hand: a wire of a caster's row and a friend's, and a particle3d that writes down
// what it is asked to throw and runs it a step a frame, with the mods it asks for from a game folder the test writes.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Plugins } from '#engine/browser.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { loader as assets, written } from '#plugins/loader/loader.sim.ts'
import { spell3d, type Landed, type Worn } from './spell3d.plugin.ts'
import type { Now } from './spell3d.sim.ts'

const DT = 0.1
const root = mkdtempSync(join(tmpdir(), 'spell3d-page-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
mkdirSync(join(root, 'plugins/stand'), { recursive: true })
writeFileSync(join(root, 'plugins/stand/stand.spell3d.ts'), `
export const hand = (plugins, row, bone) => plugins.stand.bones[row.id][bone]
export const landed = plugins => plugins.stand.landed
export const worn = plugins => plugins.stand.worn
export const ground = plugins => ({ height: () => -2 })
`)
const cue = (effect: string, at: string, start = 0, end?: number) => ({ effect, at, start, end })
const beat = (seconds: number | 'worn', on: string, ...cues: object[]) => ({ seconds, on, cues })
const url = '/spell3d-page-test/spells.json'
written(url, JSON.stringify({ spells: {
  spark: { story: {
    cast: {
      quick: { gather: beat(0.9, 'caster', cue('left', 'LeftHand'), cue('right', 'RightHand', 0.2, 0.4), cue('both', 'BetweenHands')), release: beat(0.4, 'caster', cue('burst', 'RightHand'), cue('smoke', 'Feet', 0.2)) },
      slow: { gather: beat(2, 'caster', cue('hum', 'Feet')), release: beat(0, 'caster') },
    },
    arrive: beat(0.3, 'point', { effect: 'splash', start: 0 }),
  } },
  gift: { story: {
    cast: { quick: { gather: beat(0.5, 'caster'), release: beat(0, 'caster') } },
    travel: beat(0.4, 'path', { effect: 'flight', from: 'RightHand', to: 'Head', start: 0 }),
    arrive: beat(0.2, 'target', cue('wrap', 'Feet')), linger: beat('worn', 'target', cue('glow', 'Head')),
  } },
} }))

type Fx = { name: string; at: number[]; dir?: number[]; floor?: number; life: number; age: number }
const IDLE: Now = { name: null, motion: null, clip: null, t: 0, with: {}, gone: 0, last: null, sent: [], reached: [] }
async function page(spell: Partial<Now> = {}) {
  const world: Record<string, any> = {
    scenemanager: { home: pathToFileURL(root + '/').href }, shipped: { plugins: ['stand'] },
    loader: { assets: { spells: { type: 'json', url, preload: true } } },
    spell3d: { sheet: 'spells', mods: { hand: 'stand', landed: 'stand', ground: 'stand', worn: 'stand' } },
  }
  await prepare({ loader: assets }, [{ id: 1, kind: 'loader', data: {} }], world)
  const row = { id: 7, kind: 'caster', data: { pos: [1, 0, 2], yaw: 0, spell: { ...IDLE, ...spell } } }
  const buddy = { id: 8, kind: 'friend', data: { pos: [1, 0, 12], yaw: 0 } }
  const thrown: Fx[] = []
  const all = {
    wire: { rows: [row, buddy] as { id: number; kind: string; data: any }[], n: 0, scene: { world, prefabs: { engine: { dt: DT } } } },
    stand: {
      bones: { 7: { LeftHand: [0, 1, 2], RightHand: [2, 1, 2] }, 8: { Head: [2, 3, 12] } } as Record<number, Record<string, number[]>>,
      landed: [] as ReturnType<Landed>, worn: [] as ReturnType<Worn>,
    },
    particle3d: {
      ready: () => true, effects: [] as Fx[],
      emit: (name: string, at: number[], more: Partial<Fx>) => { const fx = { name, at, life: 0, age: 0, ...more }; thrown.push(fx); all.particle3d.effects.push(fx); return fx },
    },
  }
  const made = spell3d()
  const frame = (spell: Partial<Now> = {}) => {
    row.data.spell = { ...row.data.spell, ...spell }
    made.afterTick(all as unknown as Plugins)
    for (const fx of all.particle3d.effects) fx.age += DT
    all.particle3d.effects = all.particle3d.effects.filter(fx => fx.age < fx.life + 1)
  }
  const on = () => thrown.filter(f => f.age < f.life).map(f => f.name)
  return { all, thrown, frame, on, row, buddy }
}
const names = (list: Fx[]) => list.map(f => f.name)

test('each cue of the cast plays at its own second and its own place, moves with it, and stops at its end', async () => {
  const { all, thrown, frame, on } = await page()
  frame(); frame({ name: 'spark', clip: 'quick', t: 0 })
  expect(thrown).toMatchObject([{ name: 'left', at: [0, 1, 2] }, { name: 'both', at: [1, 1, 2] }])
  frame({ t: 0.1 }); expect(on()).toEqual(['left', 'both'])
  frame({ t: 0.2 }); expect(on()).toEqual(['left', 'both', 'right'])
  all.stand.bones[7].LeftHand = [0, 3, 2]; frame({ t: 0.3 })
  expect(thrown).toMatchObject([{ at: [0, 3, 2] }, { at: [1, 2, 2] }, { at: [2, 1, 2] }])
  frame({ t: 0.4 }); expect(on()).toEqual(['left', 'both'])
})

test('each clip plays its own timing', async () => {
  const { thrown, frame } = await page()
  frame(); frame({ name: 'spark', clip: 'slow', t: 0 })
  expect(names(thrown)).toEqual(['hum'])
})

test('going off ends the gathering and plays the release, each cue at its second from then; a cast dropped plays none', async () => {
  const { thrown, frame, on } = await page()
  frame(); frame({ name: 'spark', clip: 'quick', t: 0 }); frame({ name: null, clip: null })
  expect(on()).toEqual([])
  frame({ name: 'spark', clip: 'quick', t: 0 }); thrown.length = 0
  frame({ name: null, clip: null, gone: 1, last: { name: 'spark', clip: 'quick' } })
  expect(names(thrown)).toEqual(['burst'])
  frame(); expect(names(thrown)).toEqual(['burst'])
  frame(); frame(); expect(names(thrown)).toEqual(['burst', 'smoke'])
})

test('a spell for a friend flies from the caster to them, follows both, and stops as it gets there', async () => {
  const { all, thrown, frame, on } = await page()
  const sent = (left: number) => [{ n: 1, spell: 'gift', to: 8, left, struck: { damage: 0, by: 7 } }]
  frame(); frame({ gone: 1, last: { name: 'gift', clip: 'quick' }, sent: sent(0.4) })
  expect(thrown).toMatchObject([{ name: 'flight', at: [2, 1, 2] }])
  all.stand.bones[8].Head = [2, 5, 12]; frame({ sent: sent(0.2) })
  expect(thrown[0].at).toEqual([2, 3, 7])
  frame({ sent: [], reached: [{ n: 1, spell: 'gift', on: [8] }] })
  expect(on()).toEqual(['wrap'])
  expect(thrown[1]).toMatchObject({ name: 'wrap', at: [1, 0, 12] })
  all.stand.worn = [{ id: 8, spell: 'gift' }]
  frame(); expect(names(thrown)).toEqual(['flight', 'wrap'])
  frame(); frame(); expect(names(thrown)).toEqual(['flight', 'wrap', 'glow'])
})

test('what lingers on a friend is on them once, moves with them whatever the caster does, and stops when it is off', async () => {
  const { all, thrown, frame, on, buddy } = await page()
  frame(); all.stand.worn = [{ id: 8, spell: 'gift' }, { id: 8, spell: 'gift' }]
  frame(); frame(); expect(names(thrown)).toEqual(['glow'])
  all.stand.bones[8].Head = [9, 3, 9]; buddy.data.pos = [9, 0, 9]
  all.wire.rows = [buddy]; frame()
  expect(thrown).toMatchObject([{ name: 'glow', at: [9, 3, 9], life: Infinity }])
  all.stand.worn = []; frame()
  expect(on()).toEqual([])
})

test('a bolt arrives once where it met something, over the ground there', async () => {
  const { all, thrown, frame } = await page()
  frame()
  all.stand.landed = [{ key: '7 1', from: 7, spell: 'spark', at: [0, 1, 9], way: [0, 0, 1] }]
  frame(); frame()
  expect(thrown).toMatchObject([{ name: 'splash', at: [0, 1, 9], dir: [0, 0, 1], floor: -2 }])
})

test('a page opened on what is over throws nothing for it', async () => {
  const { all, thrown, frame } = await page({ gone: 4, last: { name: 'gift', clip: 'quick' }, reached: [{ n: 4, spell: 'gift', on: [8] }] })
  all.stand.landed = [{ key: '7 4', from: 7, spell: 'spark', at: [0, 1, 9], way: [0, 0, 1] }]
  frame(); frame()
  expect(thrown).toEqual([])
})
