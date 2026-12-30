// A game's decals table, `<game>.decals.json` beside its other tables: `{ "<word>": "<file under the table's folder>" }`.
// A kit item names the picture it hangs by a word (`Picture: "foo"`, pro-ng's `kit.tools.pictures`); the library holds
// no picture and reads none. The bake maps each word through the game's table to a file of the game's own, which the
// scene's catalogue names `picture-<word>` (`pictureOf`), a `texture`, for decal3d. Used by world3d's bake
// (`Game.decals`, `plugins/world3d/world3d.bake.ts`) and the items tool (`items.ts`).
//
//   lookOf(word, size)       a picture's look in decal3d's looks file, one for each word and size it hangs at
//   pictureOf(word)          its catalogue entry
//   PRESS                    every picture look's fields but `map` and `size`: white so it shows as it is, never fading
//   look(word, size)         the look, `{ map, size, ...PRESS }`
//   mapped(table, words, at) each word by its absolute file; throws naming `at`, the word and the table for a word the
//                            table does not map or a file that is not there, and for words with no table
import fs from 'node:fs'
import path from 'node:path'
import type { Look } from '#plugins/decal3d/decal3d.plugin.ts'

export const lookOf = (word: string, size: number[]) => `${word} ${size[0]}x${size[1]}`
export const pictureOf = (word: string) => `picture-${word}`
export const PRESS = { deep: 0.01, angle: 60, spin: 0, colour: '#ffffff', roughness: 0.6, life: 0, fade: 0, lift: 0.0003 }
export const look = (word: string, size: number[]): Look => ({ map: pictureOf(word), size, ...PRESS }) as Look

export function mapped(table: string | undefined, words: string[], at: string): Record<string, string> {
  const wanted = [...new Set(words)]
  if (!wanted.length) return {}
  if (!table) throw new Error(`${at} hangs the pictures ${wanted.join(', ')}, and the game names no decals table (its <game>.decals.json) to map them to files`)
  const rows = JSON.parse(fs.readFileSync(table, 'utf8')) as Record<string, string>
  const out: Record<string, string> = {}
  for (const word of wanted) {
    if (typeof rows[word] !== 'string') throw new Error(`${at} hangs the picture ${word}, which the decals table ${table} does not map; it maps ${Object.keys(rows).join(', ') || 'nothing'}`)
    const file = path.join(path.dirname(table), rows[word])
    if (!fs.existsSync(file)) throw new Error(`${at} hangs the picture ${word}, mapped by ${table} to ${rows[word]}, which is not there`)
    out[word] = file
  }
  return out
}
