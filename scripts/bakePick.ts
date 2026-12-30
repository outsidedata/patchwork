// `yarn bake` with nothing after it, in a terminal: asks for the game, then the scene, then the skips, then runs the
// bake those choices name, `yarn bake <game> [<scene>] [--skip <word>,<word>]`, printing that command first.
//   games(root)          every game with a bake: `assets/<game>.bake.ts` or `assets/cc0-textures.json`, sorted
//   scenes(root, game)   the scenes the game's bake bakes alone: each place's `scene` and `scenes` of the `PLACES` its
//                        bake file exports (the names `bakePlaces` matches `argv[3]` against), `.scene.json` taken off;
//                        none when the bake file exports no `PLACES`, and the scene question is passed over
// The bake runs as its own node process: a game's bake file reads `process.argv[3]` as it loads, and this one has
// loaded it already to read its `PLACES`.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { pathToFileURL } from 'node:url'

export const games = (root: string): string[] =>
  fs.readdirSync(path.join(root, 'games'), { withFileTypes: true })
    .filter(d => d.isDirectory() && ['bake.ts', 'cc0'].some(k => fs.existsSync(path.join(root, 'games', d.name, 'assets', k === 'cc0' ? 'cc0-textures.json' : `${d.name}.bake.ts`))))
    .map(d => d.name).sort()

export const scenes = async (root: string, game: string): Promise<string[]> => {
  const file = path.join(root, 'games', game, 'assets', `${game}.bake.ts`)
  if (!fs.existsSync(file)) return []
  const { PLACES } = await import(pathToFileURL(file).href) as { PLACES?: { scene: string; scenes?: string[] }[] }
  return [...new Set((PLACES ?? []).flatMap(p => [p.scene, ...(p.scenes ?? [])]).map(s => s.replace(/\.scene\.json$/, '')))]
}

// One menu on the terminal: arrows move, Enter takes; with `tick`, Space ticks and Enter takes the ticked.
// Escape or Ctrl-C hands back null.
const menu = (title: string, items: string[], tick = false): Promise<number[] | null> => new Promise(done => {
  let at = 0
  const on = new Set<number>()
  const draw = (first = false) => {
    if (!first) process.stdout.write(`\x1b[${items.length + 1}A`)
    process.stdout.write(`\x1b[2K${title}${tick ? ' (space ticks, enter goes on)' : ''}\n`)
    items.forEach((it, i) => process.stdout.write(`\x1b[2K${i === at ? '\x1b[36m>' : ' '} ${tick ? (on.has(i) ? '[x] ' : '[ ] ') : ''}${it}\x1b[0m\n`))
  }
  readline.emitKeypressEvents(process.stdin)
  process.stdin.setRawMode(true)
  process.stdin.resume()
  const end = (r: number[] | null) => { process.stdin.off('keypress', key); process.stdin.setRawMode(false); process.stdin.pause(); done(r) }
  const key = (_: string, k: { name?: string; ctrl?: boolean }) => {
    if (k.name === 'escape' || (k.ctrl && k.name === 'c')) return end(null)
    if (k.name === 'up') at = (at + items.length - 1) % items.length
    else if (k.name === 'down') at = (at + 1) % items.length
    else if (k.name === 'space' && tick) on.has(at) ? on.delete(at) : on.add(at)
    else if (k.name === 'return') return end(tick ? [...on].sort((a, b) => a - b) : [at])
    draw()
  }
  process.stdin.on('keypress', key)
  draw(true)
})

// `skips` is bake.ts's SKIPS, handed in: bake.ts loads this file while it is itself still loading
export const pick = async (root: string, skips: readonly string[]): Promise<number> => {
  const all = games(root)
  const g = await menu('game', all)
  if (!g) return 130
  const game = all[g[0]]
  const named = await scenes(root, game)
  let scene: string | undefined
  if (named.length) {
    const s = await menu('scene', ['every scene', ...named])
    if (!s) return 130
    scene = s[0] ? named[s[0] - 1] : undefined
  }
  const k = await menu('skip', [...skips], true)
  if (!k) return 130
  const args = [game, ...(scene ? [scene] : []), ...(k.length ? ['--skip', k.map(i => skips[i]).join(',')] : [])]
  console.log(`yarn bake ${args.join(' ')}`)
  return new Promise(done => spawn(process.execPath, ['--experimental-strip-types', path.join(root, 'scripts', 'bake.ts'), ...args], { cwd: root, stdio: 'inherit' })
    .on('exit', code => done(code ?? 1)))
}
