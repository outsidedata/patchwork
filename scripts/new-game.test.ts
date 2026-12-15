// new-game on a root of its own, holding a plugin and an addon and no games: a game made there boots
// its scene through the scenemanager, and a seat joining it gets a body on its start; and a name
// new-game must refuse is refused with nothing written.
import { afterAll, expect, test, vi } from 'vitest'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene, type Sim } from '#engine/engine.ts'
import { connection, load, manager } from '#addons/scenemanager/scenemanager.addon.ts'
import { createHash } from 'node:crypto'
import { disk, gameFiles, make, newGame, OPTIONS, parse, usage } from './new-game.ts'

const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'new-game-')))
for (const f of ['plugins/glow/glow.plugin.ts', 'addons/vault/vault.addon.ts']) {
  mkdirSync(path.dirname(path.join(root, f)), { recursive: true })
  writeFileSync(path.join(root, f), 'export {}\n')
}
afterAll(() => rmSync(root, { recursive: true, force: true }))

test('a game made where there are none boots its scene, and a seat joining it gets a body on its start', async () => {
  const made = await newGame('fresh', root)
  expect(made.port).toBe(9001)
  expect(readdirSync(path.join(root, 'games'))).toEqual(['fresh'])
  const at = (f: string) => path.join(root, 'games/fresh', f)
  const { sim } = await import(pathToFileURL(at('fresh.sim.ts')).href) as { sim: Sim }
  const { default: file } = await import(pathToFileURL(at('fresh.scene.json')).href, { with: { type: 'json' } }) as { default: Scene }
  // The loader reads a catalogue's url from the working directory, as the server's process does.
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  const truth = boot(file, sim)
  const room = (await load(truth, pathToFileURL(at('fresh.scene.json')).href)).get('main')!
  connection(manager(truth), () => {})
  for (let i = 0; i < 3; i++) truth.step(file.prefabs.engine.dt)
  vi.restoreAllMocks()
  const start = room.rows.find(r => r.kind === 'start')!
  expect(start.data).toEqual({ slot: 0, pos: [480, 270] })
  expect(room.rows.find(r => r.kind === 'body')!.data.pos).toEqual(start.data.pos)
})

test('a name that is no lower-case name, a kind\'s of the game, a plugin\'s, an addon\'s or a game\'s there is refused, with nothing written', async () => {
  await expect(newGame('Other', root)).rejects.toThrow('a lower-case letter and then lower-case letters, digits and underscores')
  await expect(newGame('body', root)).rejects.toThrow('a game cannot be named body: body.sim.ts is the rule of its body kind')
  await expect(newGame('glow', root)).rejects.toThrow('a game cannot be named glow: plugins/glow is a plugin of that name')
  await expect(newGame('vault', root)).rejects.toThrow('a game cannot be named vault: addons/vault is an addon of that name')
  await expect(newGame('fresh', root)).rejects.toThrow('there is a game fresh already')
  expect(readdirSync(path.join(root, 'games'))).toEqual(['fresh'])
})

// Boots a game made under the root, joins `joins` seats, runs a few steps and answers the scene's room.
async function play(game: string, scene: string, joins: number) {
  const at = (f: string) => path.join(root, 'games', game, f)
  const { sim } = await import(pathToFileURL(at(`${game}.sim.ts`)).href) as { sim: Sim }
  const { default: file } = await import(pathToFileURL(at(`${game}.scene.json`)).href, { with: { type: 'json' } }) as { default: Scene }
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  const truth = boot(file, sim)
  const room = (await load(truth, pathToFileURL(at(`${game}.scene.json`)).href)).get(scene)!
  const heard: any[][] = []
  const seats: ReturnType<typeof connection>[] = []
  for (let i = 0; i < joins; i++) { const h: any[] = []; heard.push(h); seats.push(connection(manager(truth), d => h.push(d))) }
  for (let i = 0; i < 3; i++) truth.step(file.prefabs.engine.dt)
  vi.restoreAllMocks()
  return { truth, room, heard, seats, dt: file.prefabs.engine.dt as number }
}
const read = (f: string) => JSON.parse(readFileSync(path.join(root, f), 'utf8'))

test('a game made with only a name is the same, file for file, as before the options', () => {
  const hash = (v: string) => createHash('sha256').update(v).digest('hex').slice(0, 16)
  const made = Object.fromEntries(Object.entries(gameFiles('zz', 'main', 960, 540, 9001)).map(([k, v]) => [k, hash(v)]))
  expect(made).toEqual({
    'games/zz/zz.scene.json': 'ea634e683a8c4c64',
    'games/zz/zz.sim.ts': '6272a4639801a75a',
    'games/zz/main.scene.json': 'e3231d400cfb3633',
    'games/zz/main.sim.ts': '3574e0518b340b75',
    'games/zz/start.sim.ts': '591dea142204e390',
    'games/zz/player.sim.ts': '017eb11d7cd2a8e0',
    'games/zz/player.client.ts': 'bf29d4bbc3a18030',
    'games/zz/body.sim.ts': '06938000a7ed64dd',
    'games/zz/body.client.ts': 'd10c7bcf8fa12010',
    'games/zz/assets/zz.json': '992c24840b38464a',
    'games/zz/index.html': 'c9a3d4af0fccfa38',
    'games/zz/client.html': '422f715408d96fff',
    'games/zz/zz.server.ts': '48645d17d41324d8',
    'games/zz/zz.sim.test.ts': '1ded0eecad14f401',
  })
})

test('scene, size, seats and port given on the command line are the game\'s, and every seat gets a start', async () => {
  const { body } = parse(['kart', '--scene', 'track', '--width', '1280', '--height', '720', '--seats', '3', '--port', '9400'])
  const made = await make(body, disk(root))
  expect(made.port).toBe(9400)
  const manager = read('games/kart/kart.scene.json')
  expect(manager.seats).toBe(3)
  expect(manager.prefabs.scenemanager.entry).toBe('track')
  const scene = read('games/kart/track.scene.json')
  expect(scene.seats).toBe(3)
  expect(scene.prefabs.engine).toMatchObject({ width: 1280, height: 720 })
  expect(scene.actors.filter((a: any) => a.is === 'start')).toEqual([
    { is: 'start', slot: 0, pos: [320, 360] },
    { is: 'start', slot: 1, pos: [640, 360] },
    { is: 'start', slot: 2, pos: [960, 360] },
  ])
  const { room } = await play('kart', 'track', 2)
  const bodies = room.rows.filter(r => r.kind === 'body').map(r => r.data.pos)
  expect(bodies).toEqual([[320, 360], [640, 360]])
})

test('a 3d game on render3d boots; two seats stand on their starts on the ground and move runs one along x', async () => {
  const made = await make(parse(['hills', '--look', '3d', '--seats', '2']).body, disk(root))
  expect(made.files).toContain('games/hills/ground.client.ts')
  const scene = read('games/hills/main.scene.json')
  expect(scene.plugins).toContain('render3d')
  expect(scene.plugins).not.toContain('render2d')
  expect(scene.prefabs.render3d.camera).toBeDefined()
  const { truth, room, heard, seats, dt } = await play('hills', 'main', 2)
  const starts = room.rows.filter(r => r.kind === 'start').map(r => r.data.pos)
  expect(starts).toEqual([[-1, 0, 0], [1, 0, 0]])
  expect(room.rows.filter(r => r.kind === 'body').map(b => b.data.pos)).toEqual(starts)
  const last = heard[0][heard[0].length - 1]
  const me = last.packet.rows.find((r: any) => r.kind === 'player')
  const mine = room.rows.find(r => r.id === me.data.body)!
  const before = [...mine.data.pos]
  const speed = read('games/hills/assets/hills.json').body.speed
  seats[0].take({ scene: last.scene, seat: last.seat, msg: { seq: 1, n: last.packet.n, id: me.id, action: 'move', args: [1, 0] } })
  for (let i = 0; i < 30; i++) truth.step(dt)
  expect(mine.data.pos[0]).toBeCloseTo(before[0] + speed * dt * 30)
  expect(mine.data.pos[2]).toBe(before[2])
})

test('a bad seats, port, look or size, a taken port, a repeated or unknown option is refused with nothing written', async () => {
  const before = readdirSync(path.join(root, 'games')).sort()
  const refuse = (argv: string[], msg: string) => expect((async () => make(parse(argv).body, disk(root)))()).rejects.toThrow(msg)
  await refuse(['aa', '--seats', '0'], 'a whole number from 1 to 16')
  await refuse(['aa', '--seats', '17'], 'a whole number from 1 to 16')
  await refuse(['aa', '--port', '80'], 'from 1024 to 65535')
  await refuse(['aa', '--port', '9400'], 'another game serves on 9400')
  await refuse(['aa', '--look', '4d'], 'one of 2d, 3d')
  await refuse(['aa', '--width', 'wide'], 'a whole number of pixels from 1 to 8192')
  await refuse(['aa', '--height', '9000'], 'a whole number of pixels from 1 to 8192')
  await refuse(['ground', '--look', '3d'], 'a game cannot be named ground')
  expect(() => parse(['aa', '--width', '2', '--width', '3'])).toThrow('--width is given twice')
  expect(() => parse(['aa', '--bogus'])).toThrow()
  expect(() => parse(['aa', '--scene'])).toThrow()
  expect(() => parse(['aa', 'bb'])).toThrow('a game has one name')
  expect(readdirSync(path.join(root, 'games')).sort()).toEqual(before)
})

test('a dry run lists what a real run writes and writes nothing', async () => {
  const dry = await make({ name: 'drygame', look: '3d' }, disk(root), { dry: true })
  expect(readdirSync(path.join(root, 'games'))).not.toContain('drygame')
  const real = await make({ name: 'drygame', look: '3d' }, disk(root))
  expect(real).toEqual(dry)
})

test('help names every option the command reads and no other', () => {
  const named = [...usage().matchAll(/--([a-z-]+)/g)].map(m => m[1])
  expect(named).toEqual(Object.keys(OPTIONS))
  expect(parse(['--help']).help).toBe(true)
})
