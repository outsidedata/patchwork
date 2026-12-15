// guns3d's sheet check on a holder: the field of the row that pitches its body is named, and the bone the gun is held
// in by its grip.
import { expect, test } from 'vitest'
import { check } from './guns3d.sheet.ts'

const hold = (holder: Record<string, unknown>) => ({
  guns: {
    rifle: { item: 'rifle', damage: 1, carry: 'ready', stance: 'stand', rest: null, words: {}, look: {}, points: { grip: { at: [0, 0, 0] } }, moves: { ready: 'move-ready' } },
  },
  holders: { bot: holder },
  grips: {}, mounted: {},
})
const holder = { aim: 'aim', sight: { pivot: [0, 1.35, 0], at: [-0.05, 0.21, 0.22] }, hand: 'RightHand', poles: { left: [1, -1, 0], right: [-1, -1, 0] }, points: {} }

test('a holder that names the field that pitches its body is a holder', () => {
  expect(() => check(hold(holder))).not.toThrow()
  expect(() => check(hold({ ...holder, aim: 'look.pitch' }))).not.toThrow()
})

test('a holder that gives no aim is refused, naming the holder and the field', () => {
  const { aim: _, ...without } = holder
  expect(() => check(hold(without))).toThrow("guns3d's holder bot gives no aim")
})

test('a holder with no sight, or a sight that is not a pivot and a place, is refused', () => {
  const { sight: _, ...without } = holder
  expect(() => check(hold(without))).toThrow("guns3d's holder bot gives no sight")
  expect(() => check(hold({ ...holder, sight: { pivot: [0, 1.35, 0] } }))).toThrow("guns3d's holder bot's sight gives no at")
  expect(() => check(hold({ ...holder, sight: { pivot: [0, 1.35], at: [0, 0, 0] } }))).toThrow("guns3d's holder bot's sight pivots at [0,1.35]")
})

test('a holder that holds the gun in no bone, or a gun with no grip to hold it by, is refused', () => {
  const { hand: _, ...without } = holder
  expect(() => check(hold(without))).toThrow("guns3d's holder bot gives no hand")
  expect(() => check(hold({ ...holder, hand: '' }))).toThrow("guns3d's holder bot holds the gun in the bone \"\"")
  const sheet = hold(holder)
  sheet.guns.rifle.points = { stock: { at: [0, 0, 0] } } as never
  expect(() => check(sheet)).toThrow("guns3d's gun rifle has no grip point, where the holder's hand holds it")
})

test('a gun that rests on a point it has not, or on a body point a holder has not, is refused', () => {
  const sheet = hold(holder)
  sheet.guns.rifle.rest = { point: 'stock', on: 'shoulder' }
  expect(() => check(sheet)).toThrow("guns3d's gun rifle rests on its point \"stock\", and it is one of its points: grip")
  sheet.guns.rifle.points.stock = { at: [0, 0, 0] }
  expect(() => check(sheet)).toThrow("guns3d's gun rifle rests on shoulder, which the holder bot has no point of")
  sheet.holders.bot.points.shoulder = { bone: 'RightShoulder', at: [0, 0.2, 0], turn: [0, 0, 0] }
  expect(() => check(sheet)).not.toThrow()
})

test('a gun with no stance, or one that is not a name, is refused', () => {
  const sheet = hold(holder)
  delete (sheet.guns.rifle as { stance?: string }).stance
  expect(() => check(sheet)).toThrow("guns3d's gun rifle gives no stance")
  sheet.guns.rifle.stance = ''
  expect(() => check(sheet)).toThrow("guns3d's gun rifle is held in the stance \"\"")
  sheet.guns.rifle.stance = 'pistol'
  expect(() => check(sheet)).not.toThrow()
})

test('a holder whose aim is not a name is refused', () => {
  expect(() => check(hold({ ...holder, aim: '' }))).toThrow("guns3d's holder bot has the aim \"\"")
  expect(() => check(hold({ ...holder, aim: 3 }))).toThrow("guns3d's holder bot has the aim 3")
})
