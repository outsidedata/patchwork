// guns3d's machine run on a holder, its words delivered by guns3d itself (`select`, `cycle`, `magazine`), hitscan3d
// (`hitscan`, `cone`) and chasecamera3d (`eye`). The test writes a manager and one child, `range`, which `load` boots as
// a game's would: a holder whose rule runs its gun each step, and a dummy walker ten metres down the line its eye looks
// along. The sheet and the moves are written into the loader as a game's files. Its `probe` hands the test the
// child's `w`, which the holder's own acts would be handed.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { carry, play, pull, reload, select } from './guns3d.sim.ts'

const DT = 1 / 60
const RPM = 600
const SIZE = 5
const RELOAD = { length: 1.5, done: 1.1 }
const EMPTY = { length: 1.8, done: 1.4 }
const SIGHT_IN = 0.1
const still = { left: [[0, { gun: 'grip' }, 'linear']] }
const act = (length: number, done: number) => ({ length, loop: false, done, fade: [0, 0], hands: still })
const moves: Record<string, object> = {
  ready: { length: 2, loop: true, done: 0, fade: [0.2, 0], hands: still },
  aim: { length: 2, loop: true, done: 0, fade: [0.1, 0], hands: still },
  shot: { length: 0.2, loop: false, done: 0, fade: [0, 0], gun: [[0, [0, 0, 0], [0, 0, 0], 'linear'], [0.05, [0, 0, 0.03], [3, 0, 0], 'out']] },
  'shot last': { length: 0.2, loop: false, done: 0, fade: [0, 0], clips: [[0, 'fire_last']] },
  reload: act(RELOAD.length, RELOAD.done),
  'reload empty': act(EMPTY.length, EMPTY.done),
  'select semi': act(0.3, 0.1),
  'select auto': act(0.3, 0.1),
  inspect: act(2, 2),
}
const sheet = {
  guns: {
    rifle: {
      item: 'rifle', damage: 7, carry: 'ready', stance: 'stand', rest: null,
      words: {
        aim: { eye: {} },
        trigger: { select: { modes: [{ name: 'semi', rounds: 1, move: 'select semi', clip: 'select_semi' }, { name: 'auto', rounds: null, move: 'select auto', clip: 'select_auto' }] } },
        action: { cycle: { rpm: RPM } },
        feed: { magazine: { size: SIZE, chamber: 1, fire: 'shot', last: 'shot last', reload: 'reload', empty: 'reload empty', count: 'count' } },
        spread: { cone: { base: 0, per: 0, most: 0, settle: 1 } },
        sights: { sight: { carry: 'aim', point: 'sight', fov: 40, in: SIGHT_IN } },
        flight: { hitscan: { speed: 900, range: 300 } },
      },
      look: {},
      points: { stock: { at: [0, 0, 0] }, grip: { at: [0, 0.2, 0] }, sight: { at: [0, 0.23, 0.27] } },
      moves: Object.fromEntries(Object.keys(moves).map(role => [role, `move ${role}`])),
    },
  },
  holders: {
    holder: { aim: 'aim', sight: { pivot: [0, 1.35, 0], at: [-0.05, 0.21, 0.22] }, hand: 'RightHand', poles: { left: [1, -1, 0], right: [-1, -1, 0] }, points: {} },
  },
  grips: {}, mounted: {},
}
const assets: Record<string, { type: string; url: string; preload: boolean }> = { guns: { type: 'json', url: '/guns3d-test/rifle.guns.json', preload: true } }
written(assets.guns.url, JSON.stringify(sheet))
for (const [role, move] of Object.entries(moves)) {
  const url = `/guns3d-test/${role}.move.json`
  written(url, JSON.stringify(move))
  assets[`move ${role}`] = { type: 'json', url, preload: true }
}

const top: Scene = {
  prefabs: { engine: { dt: DT }, scenemanager: { scenes: { range: { file: 'range.scene.json', suspend: false } }, dt: DT, entry: 'range', port: 0 } },
  actors: [{ is: 'scenemanager' }],
  plugins: ['scenemanager'],
  seats: 1,
}
const range = {
  world: {
    seed: 7,
    loader: { assets },
    walker: { kinds: { dummy: { radius: 0.3, height: 1.8 } } },
    hitscan3d: { kinds: { dummy: {} }, rewind: 0, mods: { bodies: 'walker' } },
    anim: { kinds: { holder: { reads: { pos: 'pos', yaw: 'yaw', vel: 'vel', grounded: 'grounded', limp: 'limp', aim: 'aim' } } } },
    guns3d: { sheet: 'guns', hold: 0.5, mods: { body: 'anim', behaviors: ['guns3d', 'hitscan3d', 'chasecamera3d'] } },
  },
  prefabs: {
    engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, probe: {},
    holder: { pos: [0, 0, 0], yaw: 0, aim: 0, lift: 1.5, look: { yaw: 0, pitch: 0, dist: 2 }, gun: { name: 'rifle' } },
    dummy: { pos: [0, 0, 10], hurt: 0 },
  },
  actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'probe' }, { is: 'holder' }, { is: 'dummy' }],
  plugins: ['scenemanager'],
}

const dir = mkdtempSync(join(tmpdir(), 'guns3d-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'range.scene.json'), JSON.stringify(range))
writeFileSync(join(dir, 'range.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { run } from ${path('./guns3d.sim.ts')}
import file from './range.scene.json' with { type: 'json' }
export const sim = {
  scenemanager, loader,
  probe: { before(_me, _dt, w) { globalThis.guns3dTest = w } },
  holder: { tick(me, dt, w) { run(me, w, dt) } },
  dummy: { acts: { hit(me, _w, _seat, struck) { me.data.hurt += struck.damage } } },
}
export const scene = file
`)
afterAll(() => rmSync(dir, { recursive: true }))

async function range_() {
  const child = (await load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)).get('range')!
  const steps = (n: number) => { for (let i = 0; i < n; i++) child.step(DT) }
  steps(1)
  const w = (globalThis as { guns3dTest?: W }).guns3dTest!
  const holder = () => child.rows.find((r: Row) => r.kind === 'holder')!
  const dummy = () => child.rows.find((r: Row) => r.kind === 'dummy')!
  return { steps, w, holder, dummy, g: () => holder().data.gun }
}

test('a holder fires a round a press on semi and at the gun rate on auto, empties the magazine into the dummy, and the empty reload fills it at its done', async () => {
  const { steps, w, holder, dummy, g } = await range_()

  // fresh in the hand: the first mode, the magazine full and a round chambered, carried as the sheet says
  expect(g().mode).toBe('semi')
  expect(g().rounds + g().chambered).toBe(SIZE + 1)
  expect(g().carry).toBe('ready')
  expect(g().bloom).toBe(0)

  // semi: the trigger held half a second lets one round go, along the eye's line into the dummy, on the shot move
  pull(holder(), true, null)
  steps(30)
  expect(g().shots).toBe(1)
  expect(g().fired.at(-1).move).toBe('shot')
  expect(g().fired.at(-1).what).toBe('body')
  expect(g().fired.at(-1).hit).toBe(dummy().id)
  expect(dummy().data.hurt).toBe(7)
  pull(holder(), false, null)
  steps(1)

  // auto: the select move plays, the mode turns, then rounds go 60 / rpm seconds apart while it is held, the last
  // on the shot last move, then nothing more
  select(holder(), w)
  expect(g().move).toBe('select auto')
  expect(g().mode).toBe('auto')
  expect(g().shown).toContain('select_semi')
  steps(Math.ceil(0.3 / DT) + 1)
  expect(g().act).toBe(false)
  expect(g().shown).toContain('select_auto')
  pull(holder(), true, null)
  const left = SIZE
  // the step the last is due on, and one more for the hair a sum of steps falls short of it by
  steps(Math.round(((left - 1) * 60) / RPM / DT) + 1)
  expect(g().shots).toBe(1 + left)
  expect(g().fired.at(-1).move).toBe('shot last')
  expect(g().rounds + g().chambered).toBe(0)
  expect(g().shown).toContain('count 0')
  steps(60)
  expect(g().shots).toBe(1 + left)
  expect(dummy().data.hurt).toBe(7 * (1 + left))
  pull(holder(), false, null)

  // the empty reload: no round may go while it plays; at its done the magazine is in and a round chambered, and the
  // act is over at its length
  reload(holder(), w)
  expect(g().move).toBe('reload empty')
  steps(Math.floor(EMPTY.done / DT) - 1)
  expect(g().rounds).toBe(0)
  steps(2)
  expect(g().rounds).toBe(SIZE - 1)
  expect(g().chambered).toBe(1)
  expect(g().act).toBe(true)
  pull(holder(), true, null)
  steps(Math.ceil((EMPTY.length - EMPTY.done) / DT) - 2)
  expect(g().shots).toBe(1 + left)
  steps(3)
  expect(g().act).toBe(false)
  expect(g().shots).toBe(2 + left)
}, 10000)

test('in the sights carry the holder goes down the sights over their in, a round leaves from its sight the way it aims, and an act or another carry takes it off them', async () => {
  const { steps, w, holder, g } = await range_()
  expect(g().sighted).toBe(0)
  carry(holder(), w, 'aim')
  steps(Math.ceil(SIGHT_IN / DT / 2))
  expect(g().sighted).toBeGreaterThan(0)
  expect(g().sighted).toBeLessThan(1)
  steps(Math.ceil(SIGHT_IN / DT))
  expect(g().sighted).toBe(1)

  // facing +x (yaw a quarter turn), level: the pivot and the sight turned with the body
  holder().data.yaw = Math.PI / 2
  pull(holder(), true, null)
  steps(1)
  pull(holder(), false, null)
  let f = g().fired.at(-1)
  ;[0.22, 1.56, 0.05].forEach((v, i) => expect(f.from[i]).toBeCloseTo(v, 9))
  ;[1, 0, 0].forEach((v, i) => expect(f.dir[i]).toBeCloseTo(v, 9))

  // facing +z, aimed straight up: the sight pitched about the pivot, the round going up
  steps(30)
  holder().data.yaw = 0
  holder().data.aim = Math.PI / 2
  pull(holder(), true, null)
  steps(1)
  pull(holder(), false, null)
  f = g().fired.at(-1)
  ;[-0.05, 1.57, -0.21].forEach((v, i) => expect(f.from[i]).toBeCloseTo(v, 9))
  ;[0, 1, 0].forEach((v, i) => expect(f.dir[i]).toBeCloseTo(v, 9))

  // an act takes it off the sights, and back down them once it is over
  steps(30)
  play(holder(), w, 'inspect')
  steps(Math.ceil(SIGHT_IN / DT) + 1)
  expect(g().sighted).toBe(0)
  steps(Math.ceil(2 / DT) + Math.ceil(SIGHT_IN / DT) + 2)
  expect(g().sighted).toBe(1)
  carry(holder(), w, 'ready')
  steps(Math.ceil(SIGHT_IN / DT) + 1)
  expect(g().sighted).toBe(0)
}, 10000)

test('a carry changes with the clock started again, an act plays as an act, and a carry asked as an act, an act as a carry, or a role the gun has not, throw', async () => {
  const { steps, w, holder, g } = await range_()
  steps(10)
  carry(holder(), w, 'aim')
  expect(g().carry).toBe('aim')
  expect(g().carried).toBe('ready')
  expect(g().carryT).toBe(0)
  steps(6)
  expect(g().carryT).toBeCloseTo(6 * DT, 9)
  carry(holder(), w, 'aim')
  expect(g().carryT).toBeCloseTo(6 * DT, 9)

  play(holder(), w, 'inspect')
  expect(g().move).toBe('inspect')
  // another act is refused while it plays
  reload(holder(), w)
  expect(g().move).toBe('inspect')

  expect(() => carry(holder(), w, 'reload')).toThrow('the gun rifle\'s move reload is an act (it does not loop), and it is held as a carry')
  steps(Math.ceil(2 / DT) + 1)
  expect(() => play(holder(), w, 'ready')).toThrow("the gun rifle's move ready is a carry (it loops), and it is played as an act")
  expect(() => play(holder(), w, 'wave')).toThrow('the gun rifle has no move wave: its moves are')
}, 10000)
