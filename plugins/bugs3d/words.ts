// The words of bugs3d's swarms, and what they are checked by. A swarm species' `move` is one word of the move table
// (`moves.ts`): bugs3d's own, and over them each word a plugin `world.bugs3d.mods.behaviors` names delivers, a later
// one's taking the place of an earlier one's or of bugs3d's own. The same table holds the words of what a bug lands on
// (`spot`), which the swarms do not read.
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { moves, type Mover } from './moves.ts'

// A number written into GLSL as a float.
export const f = (x: number) => {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new Error(`bugs3d writes ${JSON.stringify(x)} into a shader, and it is no number`)
  const s = String(x)
  return /[.e]/.test(s) ? s : `${s}.0`
}

// A block's numbers: every one of `fields` there, and no other.
export function needs(data: any, what: string, fields: string[]) {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error(`${what} is ${JSON.stringify(data)}, and it is a block of numbers`)
  for (const k of fields) if (data[k] === undefined) throw new Error(`${what} has no ${k}`)
  for (const k of Object.keys(data)) if (!fields.includes(k)) throw new Error(`${what} has ${k}, which it does not read`)
}

// The one word of a block that holds exactly one, and its numbers.
export function oneWord(block: Record<string, any>, what: string): [string, any] {
  const words = Object.keys(block ?? {})
  if (words.length !== 1) throw new Error(`${what} holds ${words.length ? words.join(', ') : 'no word'}, and it holds one word`)
  return [words[0], block[words[0]]]
}

// Every word the scene has: bugs3d's own moves, and over them each mod's in the order they are named; made
// once per scene's `world`, whose mods never change.
const made = new WeakMap<object, Record<string, any>>()
export function wordsOf(world: Record<string, any>): Record<string, any> {
  let all = made.get(world)
  if (!all) {
    all = { ...moves }
    for (const m of modsOf<() => Record<string, any>>(world, 'bugs3d', 'behaviors')) Object.assign(all, m())
    made.set(world, all)
  }
  return all
}

export type Move = { word: string; data: any; mover: Mover }

// A species' move word and its numbers, checked: one word, one the table has, every number it reads.
export function moveOf(table: Record<string, any>, move: Record<string, any>, what: string): Move {
  const [word, data] = oneWord(move, `${what}.move`)
  const mover = table[word] as Mover | undefined
  if (!mover || typeof mover.step !== 'function') throw new Error(`bugs3d has no behavior for ${what}, of the word ${word}: no plugin world.bugs3d.mods.behaviors names delivers it`)
  needs(data, `${what}.move.${word}`, mover.need)
  mover.check?.(data, `${what}.move.${word}`)
  return { word, data, mover }
}

// A species' move and its items, checked: one word of the move table, and for each state an item, every state one
// its move puts a member in.
export function speciesWords(table: Record<string, any>, sp: { move: any; items: any }, what: string): { move: Move; items: Record<string, string> } {
  const move = moveOf(table, sp.move, what)
  const items = sp.items
  if (typeof items !== 'object' || items === null || Array.isArray(items)) throw new Error(`${what} has no items, the item it is drawn as in each state ({} for none)`)
  for (const [state, item] of Object.entries(items)) {
    if (!move.mover.states.includes(state)) throw new Error(`${what}.items names ${state}, and its move puts a member in ${move.mover.states.join(', ')}`)
    if (typeof item !== 'string') throw new Error(`${what}.items.${state} is ${JSON.stringify(item)}, and it is an item's name`)
  }
  return { move, items: items as Record<string, string> }
}
