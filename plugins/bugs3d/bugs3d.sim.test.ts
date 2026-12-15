// bugs3d's swarms on the server: a species of the sheet is checked against the words the scene has and the states its
// move puts a member in, each mistake thrown naming the species, the word and the field. A swarm's row led by `lead` is proven in a game that has one
// (demo_bugs3d).
import { expect, test } from 'vitest'
import { speciesWords, wordsOf } from './words.ts'
import { checkFlies, species, type Sheet } from './bugs3d.sim.ts'

// Two species as a sheet gives them: a flock of bees and a trail of ants.
const sheet = { bugs: {}, swarms: { honeybee: {"flight": {"speed": 0.35, "turn": 2.5, "near": 0.25, "range": 1.4, "height": [0.4, 1.1], "every": [8, 14], "bob": 0.05, "bobs": 0.8, "toward": {"guides": {}}}, "perch": {"speed": 0.35, "turn": 6, "reach": 0.03, "flat": 0.7, "tries": 8, "stay": [5, 9]}, "scare": {"reach": 0.6}, "move": {"flock": {"speed": 0.9, "turn": 7, "see": 0.12, "apart": 0.035, "keep": 1.6, "with": 0.5, "toward": 0.35, "home": 2, "height": [0.15, 1.4], "clear": 0.006, "pull": 0.9, "settle": 1.2}}, "items": {"fly": "honeybee_fly", "settle": "honeybee_settle", "rest": "honeybee_rest"}}, army_ant: {"move": {"trail": {"speed": 0.06, "turn": 5, "stand": 0.0012, "wander": 2.5, "from": 0.25, "gravity": 9.8, "follow": {"scent": {"drop": 1, "fade": 0.06, "spread": 0.3, "smell": 0.03, "angle": 40, "cell": 0.02, "tall": 0.8}, "path": {"pull": 2.5, "reach": 0.25, "ahead": 0.05}}}}, "items": {"walk": "army_ant_walk", "fall": "army_ant_fall"}} } } as unknown as Sheet
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const table = wordsOf({ bugs3d: {} })
const check = (sp: any) => () => speciesWords(table, sp, 'the swarm bee')

test('every species of the sheet is whole', () => {
  for (const [name, sp] of Object.entries(sheet.swarms!)) expect(() => speciesWords(table, sp, name)).not.toThrow()
})

test('a species missing a number, or with a move of two words, or a word nothing delivers, or with no items or an item for a state its move never puts a member in, throws naming it', () => {
  const bee = sheet.swarms!.honeybee

  const missing = copy(bee) as any
  delete missing.move.flock.apart
  expect(check(missing)).toThrow('the swarm bee.move.flock has no apart')

  const two = copy(bee) as any
  two.move.trail = copy(sheet.swarms!.army_ant.move.trail)
  expect(check(two)).toThrow('the swarm bee.move holds flock, trail, and it holds one word')

  const unknown = copy(bee) as any
  unknown.move = { swim: {} }
  expect(check(unknown)).toThrow('bugs3d has no behavior for the swarm bee, of the word swim: no plugin world.bugs3d.mods.behaviors names delivers it')

  const unnamed = copy(bee) as any
  delete unnamed.items
  expect(check(unnamed)).toThrow('the swarm bee has no items, the item it is drawn as in each state ({} for none)')

  const wrongState = copy(bee) as any
  wrongState.items.walk = 'honeybee_walk'
  expect(check(wrongState)).toThrow('the swarm bee.items names walk, and its move puts a member in fly, settle, rest')

  const notName = copy(bee) as any
  notName.items.fly = 3
  expect(check(notName)).toThrow('the swarm bee.items.fly is 3, and it is an item\'s name')
})

test('a swarm naming no species of the sheet throws, naming it', () => {
  expect(() => species(sheet, 'bugs', 'hornet')).toThrow('bugs3d: the sheet bugs has no swarm species hornet')
})

test('a bug whose flight or perch misses a field, or lands again by a word bugs3d does not have, throws naming it', () => {
  const bug = { items: {}, flight: copy(sheet.swarms!.honeybee.flight), perch: copy(sheet.swarms!.honeybee.perch), scare: { reach: 1 } } as any
  bug.flight.hover = [0.4, 1.6]
  bug.perch.again = { same: {} }
  const of = (b: any) => () => checkFlies({ bugs: { darner: b } } as unknown as Sheet, 'bugs')
  expect(of(bug)).not.toThrow()

  const noHover = copy(bug)
  delete noHover.flight.hover
  expect(of(noHover)).toThrow("the sheet bugs's bug darner.flight has no hover")

  const noAgain = copy(bug)
  delete noAgain.perch.again
  expect(of(noAgain)).toThrow("the sheet bugs's bug darner.perch has no again")

  const nest = copy(bug)
  nest.perch.again = { nest: {} }
  expect(of(nest)).toThrow("the sheet bugs's bug darner.perch.again is nest, and bugs3d lands again on any or same")
})
