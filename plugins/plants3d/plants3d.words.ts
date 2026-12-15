// plants3d's words. A plant in the sheet is its pictures and its words, each word with plain numbers; nothing else is
// written for it (`plants3d.sim.ts` says the sheet). There are two kinds of word:
//
//   a growth word   one way a plant grows (`words/canes.ts`, `words/crown.ts`, ...): the code that makes what that way
//                   of growing makes of its numbers, `Growth`: its part of the plant's seed, step, year (its days) and
//                   states (its seasons, `seasons`), its rules (`plants3d.rules.ts`) and draw entries
//                   (`plants3d.turtle.ts`), the stump a cut leaves, and what each of its growing tips becomes when
//                   pinched. Its header lists the states it answers to, with `state(n)`
//   a job word      one thing that can be done to a plant's parts (`words/cut.ts`, `words/pluck.ts`, ...), `Job`: the
//                   kind of part it is given at, a stem or a card, as the plant draws it, and what it does there
//
// A plant is put together from its words (`plantOf`): each growth word its entry lists is handed its numbers, and the
// plant's rules are their rules in the order the entry lists them, its draw entries, tips, seed, step, year and stump
// theirs. Its states are its words' and its entry's own, an entry's taking the place of a word's of the same name; its
// weaknesses are the sheet's `weaknesses` its entry names. Every job word the sheet's `jobs` lists is the plant's, with
// the numbers the sheet gives it, and is given at every part of the kind it takes.
//
// How a plant's counts move each step is `reckon` (`plants3d.rules.ts`, States): plants3d's, below, or a words mod's,
// which takes its place.
//
// The words are plants3d's (`words()`, below) and every words mod's the scene names, `world.plants3d.mods.words`
// (`addons/scenemanager`'s mods): a `<plugin>.plants3d.ts` exporting `words()`, `{ url, grows, jobs, reckon? }`, its own
// module's url, which plants3d's workers load to take the same words, its growth and job words and its reckoning. A
// mod's word takes the place of plants3d's of the same name, and a later mod's of an earlier one's.
import type { Counts, Module, Rule, Str, Time, Trigger, Weakness } from './plants3d.rules.ts'
import type { Draw } from './plants3d.turtle.ts'
import type { Pictures, Sheet } from './plants3d.sim.ts'
import { canes } from './words/canes.ts'
import { bulb } from './words/bulb.ts'
import { clump } from './words/clump.ts'
import { forks } from './words/forks.ts'
import { crown } from './words/crown.ts'
import { runners } from './words/runners.ts'
import { shuttlecock } from './words/shuttlecock.ts'
import { stalk } from './words/stalk.ts'
import { pips } from './words/pips.ts'
import { branches } from './words/branches.ts'
import { whorls } from './words/whorls.ts'
import { twiner } from './words/twiner.ts'
import { rings } from './words/rings.ts'
import { cut } from './words/cut.ts'
import { pluck } from './words/pluck.ts'
import { pinch } from './words/pinch.ts'
import { tie } from './words/tie.ts'
import { shoot } from './words/shoot.ts'
import { pods } from './words/pods.ts'

// A word's numbers, as the sheet gives them: plain numbers, colours and picture sets' names.
export type Numbers = Record<string, any>

export type States = Record<string, Trigger | Trigger[]>
export type Growth = { seed?: string; step?: number; year?: number; states?: States; rules: Rule[]; draw: Draw; stump?: string; tips?: Record<string, string> }
export type Grows = (n: Numbers) => Growth

// A job: the kind of part it is given at; `on`, the index of the module it works on when given at the module at `at`,
// or −1 when there is none (`next`, each module's next on its axis, `plants3d.rules.ts` `along`); `does`, the string as
// it leaves it; `piece`, for a job that takes a piece away, that piece; `stem`, for a job that changes how a stem piece
// is drawn, the stem entry as it draws the module `m` (`plants3d.turtle.ts`).
export type Job = {
  at: 'stem' | 'card'
  on: (str: Str, at: number, next: number[], plant: Plant) => number
  does: (str: Str, at: number, on: number, next: number[], plant: Plant, n: Numbers, ids: { n: number }, t: Time) => Str
  piece?: (str: Str, on: number) => Str
  stem?: (m: Module, stem: Record<string, any>, n: Numbers) => Record<string, any>
}

// One step of a plant's counts: the counts as the last step left them, its weaknesses and the step's conditions in;
// the counts out.
export type Reckon = (counts: Counts, weaknesses: Record<string, Weakness>, got: Record<string, number>) => Counts

export type Words = { grows: Record<string, Grows>; jobs: Record<string, Job>; reckon: Reckon }
// What a words mod's `words()` hands: its module's url, its words and its reckoning.
export type Delivered = { url: string; grows: Record<string, Grows>; jobs: Record<string, Job>; reckon?: Reckon }

// A plant as its words make it.
export type Plant = {
  pictures: Record<string, Pictures>
  seed: string
  step: number
  year: number
  states: States
  weaknesses: Record<string, Weakness>
  reckon: Reckon
  rules: Rule[]
  draw: Draw
  stump: string
  tips: Record<string, string>
  jobs: Record<string, { job: Job; n: Numbers }>
}

// plants3d's reckoning: each weakness's count up by `below` or `above` while its condition is given and outside its
// range, down by `recover` to no lower than 0 while it is inside or not given; the total theirs added.
export const reckon: Reckon = (counts, weaknesses, got) => {
  const out: Counts = { total: 0 }
  for (const [name, w] of Object.entries(weaknesses)) {
    const v = got[w.got]
    const rise = v === undefined ? undefined : w.from !== undefined && v < w.from ? w.below : w.to !== undefined && v >= w.to ? w.above : undefined
    out[name] = rise === undefined ? Math.max(0, counts[name] - w.recover) : counts[name] + rise
    out.total += out[name]
  }
  return out
}

export const words = (): Words => ({
  grows: { canes, bulb, clump, forks, crown, runners, shuttlecock, stalk, pips, branches, whorls, twiner, rings, shoot, pods },
  jobs: { cut, pluck, pinch, tie },
  reckon,
})

// A word's seasons as states of the day of the year: each `[name, from]` from its day to the next one's, the last to
// the year's end.
export const seasons = (days: number, list: [string, number][]): States =>
  Object.fromEntries(list.map(([name, from], i) => [name, { day: [from, i + 1 < list.length ? list[i + 1][1] : days] as [number, number] }]))

// A number that goes by a count, for a growth word's expressions: `table('lv', [a, b, c])` is
// `lv == 0 ? a : lv == 1 ? b : c`, the last for that count and every one above it.
export const table = (by: string, values: (number | string)[]): string =>
  values.slice(0, -1).map((v, i) => `${by} == ${i} ? ${v} : `).join('') + String(values[values.length - 1])

// plants3d's words with each mod's after them.
export const joined = (mods: Omit<Delivered, 'url'>[]): Words => ({
  grows: Object.assign({}, words().grows, ...mods.map(m => m.grows)),
  jobs: Object.assign({}, words().jobs, ...mods.map(m => m.jobs)),
  reckon: mods.reduce<Reckon>((r, m) => m.reckon ?? r, reckon),
})

// The plant `name` of the sheet, put together from its words.
export function plantOf(sheet: Sheet, sheetName: string, name: string, w: Words): Plant {
  const e = sheet.plants[name]
  if (!e) throw new Error(`plants3d: there is no plant ${name} in the sheet ${sheetName}`)
  const made = Object.entries(e.words).map(([word, n]) => {
    const grows = w.grows[word]
    if (!grows) throw new Error(`plants3d: ${name} grows as ${word}, and there is no growth word ${word}`)
    return grows(n)
  })
  const jobs = Object.fromEntries(Object.entries(sheet.jobs).map(([job, n]) => {
    if (!w.jobs[job]) throw new Error(`plants3d: the sheet ${sheetName} has the job ${job}, and there is no job word ${job}`)
    return [job, { job: w.jobs[job], n }]
  }))
  const weaknesses = Object.fromEntries(e.weaknesses.map(n => {
    if (!sheet.weaknesses[n]) throw new Error(`plants3d: ${name} is weak as ${n}, and the sheet ${sheetName} has no weakness ${n}`)
    return [n, sheet.weaknesses[n]]
  }))
  const one = <K extends 'seed' | 'step' | 'year' | 'stump'>(k: K) => made.reduce<Growth[K]>((v, g) => g[k] ?? v, undefined) as Plant[K]
  return {
    pictures: e.pictures,
    seed: one('seed'),
    step: one('step'),
    year: one('year'),
    states: Object.assign({}, ...made.map(g => g.states ?? {}), e.states),
    weaknesses,
    reckon: w.reckon,
    stump: one('stump'),
    rules: made.flatMap(g => g.rules),
    draw: Object.assign({}, ...made.map(g => g.draw)),
    tips: Object.assign({}, ...made.map(g => g.tips ?? {})),
    jobs,
  }
}
