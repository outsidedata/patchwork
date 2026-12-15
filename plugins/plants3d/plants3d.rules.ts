// How a plant grows: a parametric L-system, which the words of the plant's sheet entry make (`plants3d.words.ts`) and
// which is run here. Nothing in it is random: the same entry and row grow the same plant every time, everywhere.
//
// A plant is a string of modules, each a symbol with numbers of its own (`I(l:0.1, r:0.004)`), the branches of it in
// `[` and `]`. Every module also has its `age`, the days since it was made, and an `id`. The plant begins as the
// entry's `seed`, a string, and grows in steps of `step` days: at each step every module ages by `step`, then is
// replaced, all at once, by what the first of its symbol's rules whose `if` holds makes of it (`to`, a string); a
// module no rule matches stays as it is. A branch left holding nothing, every module in it gone, is taken out with its
// brackets. A plant `age` days old is the seed grown `age / step` steps.
//
// A rule's `to` is written as the string is (`I(l:0, r:r) [ +(60) L ] B(y:year) A(n:n+1)`): each number is an
// expression of the module being replaced (its numbers, its `age`) and of the plant's time. The first module of `to`
// with the replaced module's symbol is that module grown on: it keeps its `id` and its `age`; every other module is
// new, aged 0, with the next `id`. A module given no value for one of its own numbers keeps the replaced module's,
// when it is that module grown on.
//
// The plant's time, in every expression: `day`, the day of the year (0 at the start of the plant's first year);
// `year`, the year of its life, 0 its first; `step`, the days a step is. And the functions:
//   state(n)      1 while the plant is in the state `n`, else 0 (States, below)
//   whole(s)      how many modules of symbol `s` the whole plant has
//   ahead(s, n)   1 when a module of symbol `s` is within `n` modules further along this module's own axis (branches
//                 skipped), else 0
//   last(s)       1 when no module of symbol `s` follows on this module's axis, else 0
//   count(s)      how many modules of symbol `s` follow on this module's axis
//   min, max, clamp(v, lo, hi), abs, floor
// And in a `draw` entry only (`plants3d.turtle.ts`), `carries(s)` and `oldest(s)`: what a part carries.
// The expressions are numbers and strings ('autumn'), `+ - * / %`, `< <= > >= == !=`, `&& || !` and `c ? a : b`.
//
// States. A plant is in every state whose trigger holds, any number at once, and its words answer to each by name
// with `state(n)`. A state's trigger (`Trigger`) is the day of the year in a range, `{ day: [from, to] }`; a condition
// the game gave the plant in a range, `{ got, from, to }`; or a count in a range, `{ count, from, to }`; or a list of
// them, any one of which puts the plant in it. `from` is the least and `to` the first past the range, either left out
// for no end. A condition is any name the game sets with a number (`give`, `plants3d.sim.ts`): plants3d knows none by
// name. At a step a condition is the last value given for it at or before that step's age, or not given. A count is
// one of the plant's weaknesses' (`Weakness`, the sheet's), by its name, or `total`, theirs added: before each step
// `reckon` (`plants3d.words.ts`) moves them by the conditions of that step, and the step's states are worked out from
// the step's day, conditions and counts. The seasons are states of the day of the year (`seasons`, `plants3d.words.ts`).
//
// The jobs are what the plant can be told to do: the sheet's `jobs`, each a job word (`plants3d.words.ts`), given at a
// part of a kind the plant draws (a stem or a card, `plants3d.turtle.ts`), so a job is only ever given at a part the
// plant grows. A tend, `{ job, id, age }`, is that job given at the module `id` when the plant was `age` days old: it
// is made on the plant as the last step at or before `age` left it, tends of one step in the order they were given.
// So what is cut away stays gone, and the plant grows on from there as the rules make it. A tend the plant as it stood
// cannot take throws, saying why (`refusal`).
//
// A plant grown already (`Grown`, a file `scripts/grow-plant.ts` writes): its string, the age it was grown to, the
// `id` its next new module takes and its counts. Grown on from it, the plant steps only from that age, and is the same plant, ids and
// all, as the one grown from its seed. A cut before that age cannot be made on it.
import * as math from '#plugins/math/math.sim.ts'
import type { Plant } from './plants3d.words.ts'

export type Module = { s: string; p: Record<string, number | string>; id: number }
// a string of modules; '[' and ']' are modules of those symbols, with no numbers
export type Str = Module[]

export type Rule = { of: string; if?: string; to: string }
export type Rules = { seed: string; step: number; rules: Rule[] }
// What puts a plant in a state (States, above).
export type Range = { from?: number; to?: number }
export type Trigger = { day: [number, number] } | ({ got: string } & Range) | ({ count: string } & Range)
// A weakness, the sheet's: the condition `got`, the range the plant is fine in, how much its count rises each step
// below it and above it (left out, not at all), and how much it falls each step back in it or with the condition not
// given, never below 0.
export type Weakness = { got: string; from?: number; to?: number; below?: number; above?: number; recover: number }
// Each weakness's count by its name, and `total`.
export type Counts = Record<string, number>
// A condition the game gave a plant: its name, the age from which it holds and its value.
export type Given = { name: string; age: number; value: number }
// One job given to the plant: the job's name in the sheet, the module it was given at, how old the plant was.
export type Tend = { job: string; id: number; age: number }

// ---- expressions ----------------------------------------------------------------------------------------------------

type Node =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'name'; v: string }
  | { k: 'un'; op: string; a: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'if'; c: Node; a: Node; b: Node }
  | { k: 'call'; f: string; args: Node[] }

const TOKEN = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|('[^']*')|([A-Za-z_][A-Za-z0-9_]*)|(&&|\|\||==|!=|<=|>=|[-+*/%<>!?:(),]))/y

function tokens(src: string): string[] {
  const out: string[] = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < src.length) {
    if (/^\s*$/.test(src.slice(TOKEN.lastIndex))) break
    const m = TOKEN.exec(src)
    if (!m) throw new Error(`plants3d: cannot read the expression "${src}" from "${src.slice(TOKEN.lastIndex)}"`)
    out.push(m[1] ?? m[2] ?? m[3] ?? m[4])
  }
  return out
}

const BINARY: Record<string, number> = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 }

export function parse(src: string): Node {
  const t = tokens(src)
  let i = 0
  const next = () => t[i++]
  const peek = () => t[i]
  const expect = (s: string) => { if (next() !== s) throw new Error(`plants3d: "${src}" wants ${s}`) }
  const primary = (): Node => {
    const x = next()
    if (x === undefined) throw new Error(`plants3d: "${src}" ends too soon`)
    if (x === '(') { const e = ternary(); expect(')'); return e }
    if (x === '-' || x === '!') return { k: 'un', op: x, a: primary() }
    if (/^[\d.]/.test(x)) return { k: 'num', v: Number(x) }
    if (x[0] === "'") return { k: 'str', v: x.slice(1, -1) }
    if (/^[A-Za-z_]/.test(x)) {
      if (peek() === '(') {
        next()
        const args: Node[] = []
        if (peek() !== ')') { args.push(ternary()); while (peek() === ',') { next(); args.push(ternary()) } }
        expect(')')
        return { k: 'call', f: x, args }
      }
      return { k: 'name', v: x }
    }
    throw new Error(`plants3d: "${src}" has ${x} where a value goes`)
  }
  const binary = (min: number): Node => {
    let a = primary()
    while (BINARY[peek()] !== undefined && BINARY[peek()] >= min) {
      const op = next()
      a = { k: 'bin', op, a, b: binary(BINARY[op] + 1) }
    }
    return a
  }
  const ternary = (): Node => {
    const c = binary(1)
    if (peek() !== '?') return c
    next()
    const a = ternary()
    expect(':')
    return { k: 'if', c, a, b: ternary() }
  }
  const e = ternary()
  if (i < t.length) throw new Error(`plants3d: "${src}" has more after ${t[i - 1]}`)
  return e
}

// What an expression is evaluated in: its names, and the functions that look round the module.
export type Scope = {
  names: (n: string) => number | string
  state?: (n: string) => number
  whole?: (s: string) => number
  ahead: (s: string, n: number) => number
  last: (s: string) => number
  count: (s: string) => number
  carries?: (s: string) => number
  oldest?: (s: string) => number
}

export function evaluate(e: Node, sc: Scope): number | string {
  switch (e.k) {
    case 'num': case 'str': return e.v
    case 'name': return sc.names(e.v)
    case 'un': { const a = evaluate(e.a, sc); return e.op === '-' ? -Number(a) : a ? 0 : 1 }
    case 'if': return truth(evaluate(e.c, sc)) ? evaluate(e.a, sc) : evaluate(e.b, sc)
    case 'bin': {
      if (e.op === '&&') return truth(evaluate(e.a, sc)) && truth(evaluate(e.b, sc)) ? 1 : 0
      if (e.op === '||') return truth(evaluate(e.a, sc)) || truth(evaluate(e.b, sc)) ? 1 : 0
      const a = evaluate(e.a, sc), b = evaluate(e.b, sc)
      switch (e.op) {
        case '==': return a === b ? 1 : 0
        case '!=': return a !== b ? 1 : 0
        case '<': return a < b ? 1 : 0
        case '<=': return a <= b ? 1 : 0
        case '>': return a > b ? 1 : 0
        case '>=': return a >= b ? 1 : 0
        case '+': return Number(a) + Number(b)
        case '-': return Number(a) - Number(b)
        case '*': return Number(a) * Number(b)
        case '/': return Number(a) / Number(b)
        case '%': return Number(a) % Number(b)
      }
      throw new Error(`plants3d: no operator ${e.op}`)
    }
    case 'call': {
      const v = e.args.map(a => evaluate(a, sc))
      const n = v.map(Number)
      switch (e.f) {
        case 'ahead': return sc.ahead(String(v[0]), n[1])
        case 'last': return sc.last(String(v[0]))
        case 'count': return sc.count(String(v[0]))
        case 'carries': case 'oldest': case 'state': case 'whole': {
          const f = sc[e.f]
          if (!f) throw new Error(`plants3d: ${e.f}() is not read here`)
          return f(String(v[0]))
        }
        case 'min': return Math.min(...n)
        case 'max': return Math.max(...n)
        case 'clamp': return Math.min(n[2], Math.max(n[1], n[0]))
        case 'abs': return Math.abs(n[0])
        case 'floor': return Math.floor(n[0])
        case 'pow': return math.pow(n[0], n[1])
      }
      throw new Error(`plants3d: no function ${e.f}`)
    }
  }
}

export const truth = (v: number | string) => (typeof v === 'number' ? v !== 0 && !Number.isNaN(v) : v !== '')

// ---- module strings -------------------------------------------------------------------------------------------------

// A module as a rule writes it: its symbol, and each of its numbers as an expression.
export type Written = { s: string; p: [string, Node][] }

// `I(l:0.1, r:r*2) [ +(a:60) L ] A` read into modules. A symbol is a name, or one of `+ - & ^ / \ |`; `[` and `]`
// are branches.
export function read(src: string): Written[] {
  const out: Written[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) { i++; continue }
    if (c === '[' || c === ']') { out.push({ s: c, p: [] }); i++; continue }
    let s: string
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))
    if (name) { s = name[0]; i += s.length } else if ('+-&^/\\|'.includes(c)) { s = c; i++ } else throw new Error(`plants3d: cannot read "${src}" at "${src.slice(i)}"`)
    const p: [string, Node][] = []
    if (src[i] === '(') {
      let depth = 0, j = i
      for (; j < src.length; j++) { if (src[j] === '(') depth++; else if (src[j] === ')' && --depth === 0) break }
      const inner = src.slice(i + 1, j)
      // split on commas at the top level
      const parts: string[] = []
      let d = 0, from = 0
      for (let q = 0; q < inner.length; q++) {
        if (inner[q] === '(') d++
        else if (inner[q] === ')') d--
        else if (inner[q] === ',' && d === 0) { parts.push(inner.slice(from, q)); from = q + 1 }
      }
      parts.push(inner.slice(from))
      for (const part of parts) {
        if (!part.trim()) continue
        const colon = part.indexOf(':')
        if (colon < 0) throw new Error(`plants3d: "${part}" in "${src}" wants a name, as name:value`)
        p.push([part.slice(0, colon).trim(), parse(part.slice(colon + 1))])
      }
      i = j + 1
    }
    out.push({ s, p })
  }
  return out
}

// ---- growing --------------------------------------------------------------------------------------------------------

export type Time = { day: number; year: number; step: number; states: Set<string> }

const inside = (v: number | undefined, r: Range) => v !== undefined && (r.from === undefined || v >= r.from) && (r.to === undefined || v < r.to)
const holds = (t: Trigger, day: number, got: Record<string, number>, counts: Counts): boolean =>
  'day' in t ? day >= t.day[0] && day < t.day[1] : 'got' in t ? inside(got[t.got], t) : inside(counts[t.count], t)

// Each condition at `age`: the last value given for it at or before then.
export function gotAt(given: Given[], age: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const g of given) if (g.age <= age + 1e-9) out[g.name] = g.value
  return out
}

// The plant's time `age` days old, with the conditions and counts it has then: its day, its year and its states.
export function timeOf(r: Plant, age: number, got: Record<string, number>, counts: Counts): Time {
  const year = Math.floor(age / r.year)
  const day = age - year * r.year
  const states = new Set<string>()
  for (const [name, t] of Object.entries(r.states)) if ((Array.isArray(t) ? t : [t]).some(x => holds(x, day, got, counts))) states.add(name)
  return { day, year, step: r.step, states }
}

// Every weakness's count at 0, and the total.
export const zero = (r: Plant): Counts => ({ ...Object.fromEntries(Object.keys(r.weaknesses).map(n => [n, 0])), total: 0 })

// How many modules of each symbol the whole string has, counted once for each string asked.
const wholes = new WeakMap<Str, Map<string, number>>()
export function whole(str: Str, s: string): number {
  let m = wholes.get(str)
  if (!m) {
    m = new Map()
    for (const x of str) m.set(x.s, (m.get(x.s) ?? 0) + 1)
    wholes.set(str, m)
  }
  return m.get(s) ?? 0
}

// Where each module's axis goes on: for every module, the index of the next module on its own axis (branches skipped),
// or −1 at the axis's end.
export function along(str: Str): number[] {
  const next = new Array(str.length).fill(-1)
  const open: number[] = [] // for each open axis, the last module seen on it
  let last = -1
  for (let i = 0; i < str.length; i++) {
    const m = str[i]
    if (m.s === '[') { open.push(last); last = -1; continue }
    if (m.s === ']') { last = open.pop() ?? -1; continue }
    if (last >= 0) next[last] = i
    last = i
  }
  return next
}

type Compiled = { of: string; if?: Node; to: Written[] }

export function compile(r: Rules): Compiled[] {
  return r.rules.map(x => ({ of: x.of, if: x.if ? parse(x.if) : undefined, to: read(x.to) }))
}

export function make(w: Written[], scope: Scope | undefined, was: Module | undefined, ids: { n: number }): Str {
  const out: Str = []
  let kept = false
  for (const x of w) {
    if (x.s === '[' || x.s === ']') { out.push({ s: x.s, p: {}, id: -1 }); continue }
    const grownOn = !kept && was !== undefined && x.s === was.s
    const p: Record<string, number | string> = grownOn ? { ...was.p } : { age: 0 }
    for (const [k, e] of x.p) p[k] = scope ? evaluate(e, scope) : evaluate(e, { names: n => { throw new Error(`plants3d: the seed names ${n}`) }, ahead: () => 0, last: () => 1, count: () => 0 })
    if (grownOn) kept = true
    out.push({ s: x.s, p, id: grownOn ? was.id : ids.n++ })
  }
  return out
}

// What an expression of the module `m`, at `i` in `str`, reads: its numbers, the plant's time, and what is round it.
export function scopeOf(str: Str, next: number[], i: number, m: Module, t: Time): Scope {
  return {
    names: n => {
      if (n in m.p) return m.p[n]
      if (n === 'day') return t.day
      if (n === 'year') return t.year
      if (n === 'step') return t.step
      throw new Error(`plants3d: ${m.s} has no ${n}`)
    },
    state: n => (t.states.has(n) ? 1 : 0),
    whole: s => whole(str, s),
    ahead: (s, n) => {
      let j = next[i]
      for (let k = 0; k < n && j >= 0; k++, j = next[j]) if (str[j].s === s) return 1
      return 0
    },
    last: s => {
      for (let j = next[i]; j >= 0; j = next[j]) if (str[j].s === s) return 0
      return 1
    },
    count: s => {
      let n = 0
      for (let j = next[i]; j >= 0; j = next[j]) if (str[j].s === s) n++
      return n
    },
  }
}

// One step: every module ages by the step and is replaced by its first rule that holds; a branch left empty is gone.
export function step(str: Str, rules: Compiled[], t: Time, ids: { n: number }): Str {
  const next = along(str)
  const out: Str = []
  for (let i = 0; i < str.length; i++) {
    const m = str[i]
    if (m.s === '[' || m.s === ']') { out.push(m); continue }
    const aged: Module = { ...m, p: { ...m.p, age: Number(m.p.age ?? 0) + t.step } }
    const scope = scopeOf(str, next, i, aged, t)
    const rule = rules.find(r => r.of === m.s && (!r.if || truth(evaluate(r.if, scope))))
    if (!rule) { out.push(aged); continue }
    out.push(...make(rule.to, scope, aged, ids))
  }
  return emptied(out)
}

// The string with every branch that holds nothing taken out, `[ ]` and `[ [ ] ]` alike: a branch whose modules all died
// draws nothing and moves nothing, and left in it would stay for the rest of the plant's life.
function emptied(str: Str): Str {
  const out: Str = []
  for (const m of str) {
    if (m.s === ']' && out[out.length - 1]?.s === '[') out.pop()
    else out.push(m)
  }
  return out
}

// ---- jobs -----------------------------------------------------------------------------------------------------------

// The kind of part the plant draws a symbol as, `stem`, `card`, or a turn's, or undefined for one it does not draw.
export const kindOf = (plant: Plant, s: string): string | undefined => {
  const e = plant.draw[s]
  return e && Object.keys(e)[0]
}

// Where the axis a module is on ends: the index of the `]` that closes it, or the string's end.
export function axisEnd(str: Str, from: number): number {
  let depth = 0, to = from
  for (; to < str.length; to++) {
    if (str[to].s === '[') depth++
    else if (str[to].s === ']') { if (depth === 0) break; depth-- }
  }
  return to
}

// Why the plant cannot take the job `name` at module `id`, or undefined when it can.
export function refusal(str: Str, plant: Plant, name: string, id: number): string | undefined {
  const j = plant.jobs[name]
  if (!j) return `there is no job ${name}`
  const at = str.findIndex(m => m.id === id)
  if (at < 0) return `there is no module ${id}`
  if (kindOf(plant, str[at].s) !== j.job.at) return `a ${name} is given at a ${j.job.at}, and module ${id} is ${str[at].s}`
  if (j.job.on(str, at, along(str), plant) < 0) return `there is nothing for a ${name} at module ${id}`
  return undefined
}

// Every job each module can take as the plant stands, by its id. Modules that take none are left out.
export function jobsOf(str: Str, plant: Plant): Record<number, string[]> {
  const next = along(str)
  const out: Record<number, string[]> = {}
  str.forEach((m, i) => {
    const kind = kindOf(plant, m.s)
    for (const [name, { job }] of Object.entries(plant.jobs)) if (kind === job.at && job.on(str, i, next, plant) >= 0) (out[m.id] ??= []).push(name)
  })
  return out
}

// What the job `name` given at module `id` takes away, modules, ids and all: the piece a cutting is. One the plant
// cannot take there throws.
export function piece(str: Str, plant: Plant, name: string, id: number): Str {
  const why = refusal(str, plant, name, id)
  if (why) throw new Error(`plants3d: the plant cannot take a ${name} at module ${id}: ${why}`)
  const { job } = plant.jobs[name]
  if (!job.piece) throw new Error(`plants3d: a ${name} takes no piece away`)
  const at = str.findIndex(m => m.id === id)
  return structuredClone(job.piece(str, job.on(str, at, along(str), plant)))
}

// The job `name` given at module `id` at the time `t`: the string as it leaves it. One the plant cannot take throws,
// saying why.
export function tend(str: Str, plant: Plant, name: string, id: number, ids: { n: number }, t: Time): Str {
  const why = refusal(str, plant, name, id)
  if (why) throw new Error(`plants3d: the plant cannot take a ${name} at module ${id}: ${why}`)
  const at = str.findIndex(m => m.id === id)
  const next = along(str)
  const { job, n } = plant.jobs[name]
  return job.does(str, at, job.on(str, at, next, plant), next, plant, n, ids, t)
}

// A plant grown already, as a file holds it: the plant's name in the sheet, the age it was grown to, the `id` its next
// new module takes, its string and its counts.
export type Grown = { plant: string; age: number; next: number; str: Str; counts: Counts }

// The plant `age` days old, with its tends and the conditions it was given. `sense`, when given, is handed the plant
// before each step with the time it stands at, and writes on its modules what they sense (`plants3d.turtle.ts`,
// `sense`), for that step's rules to read. `from`, when given, is the plant grown to `from.age` already: it is grown on
// from there instead of from the seed.
export function grow(r: Plant, age: number, tends: Tend[], given: Given[], sense?: (str: Str, t: Time) => void, from?: Grown): Str {
  return growing(r, age, tends, given, sense, from).str
}

// The same, with the `id` its next new module would take and its counts.
export function growing(r: Plant, age: number, tends: Tend[], given: Given[], sense?: (str: Str, t: Time) => void, from?: Grown): { str: Str; next: number; counts: Counts } {
  const rules = compile(r)
  const ids = { n: from ? from.next : 0 }
  let str = from ? structuredClone(from.str) : make(read(r.seed), undefined, undefined, ids)
  let counts = from ? { ...from.counts } : zero(r)
  const first = from ? Math.floor(from.age / r.step + 1e-9) : 0
  if (from && age < from.age) throw new Error(`plants3d: a plant grown to ${from.age} days cannot be ${age} days old`)
  const steps = Math.floor(age / r.step + 1e-9)
  const order = [...tends].sort((a, b) => a.age - b.age)
  for (const c of order) if (from && c.age < first * r.step - 1e-9) throw new Error(`plants3d: a ${c.job} at ${c.age} days is before the ${from.age} days the plant was grown to`)
  for (const c of order) if (c.age >= (steps + 1) * r.step - 1e-9) throw new Error(`plants3d: a ${c.job} at ${c.age} days is after the ${age} days the plant is`)
  let time = timeOf(r, first * r.step, gotAt(given, first * r.step), counts)
  for (let k = first; k <= steps; k++) {
    const now = k * r.step
    if (k > first) {
      sense?.(str, time)
      const got = gotAt(given, now)
      counts = r.reckon(counts, r.weaknesses, got)
      time = timeOf(r, now, got, counts)
      str = step(str, rules, time, ids)
    }
    // a tend given while the plant was this step's age, on the plant as this step left it
    for (const c of order) if (c.age >= now - 1e-9 && c.age < now + r.step - 1e-9) str = tend(str, r, c.job, c.id, ids, time)
  }
  return { str, next: ids.n, counts }
}
