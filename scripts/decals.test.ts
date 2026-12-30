// The decals table (`decals.ts`): each word mapped to the game's file, and the bake stopped on a word it cannot map.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from 'vitest'
import { look, mapped } from './decals.ts'

const game = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'decals-'))
  fs.mkdirSync(path.join(dir, 'decals'))
  fs.writeFileSync(path.join(dir, 'decals', 'foo.png'), '')
  fs.writeFileSync(path.join(dir, 'g.decals.json'), JSON.stringify({ foo: 'decals/foo.png', gone: 'decals/gone.png' }))
  return path.join(dir, 'g.decals.json')
}

test('a word is the game\'s file the table maps it to, and its look reads the catalogue entry picture-<word>', () => {
  const table = game()
  expect(mapped(table, ['foo', 'foo'], 'the place p')).toEqual({ foo: path.join(path.dirname(table), 'decals', 'foo.png') })
  expect(look('foo', [0.6, 0.9]).map).toBe('picture-foo')
})

test('a word the table does not map, a file that is not there, and pictures with no table each stop the bake', () => {
  const table = game()
  expect(() => mapped(table, ['baz'], 'the place p')).toThrow(/the place p hangs the picture baz, which the decals table .* does not map; it maps foo, gone/)
  expect(() => mapped(table, ['gone'], 'the place p')).toThrow(/mapped by .* to decals\/gone.png, which is not there/)
  expect(() => mapped(undefined, ['foo'], 'the place p')).toThrow(/names no decals table/)
  expect(mapped(undefined, [], 'the place p')).toEqual({})
})
