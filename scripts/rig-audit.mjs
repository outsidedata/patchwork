// The rig audit: every line of a game's scene files that lists a character a rig file already names.
//
//   node scripts/rig-audit.mjs <tree> [<tree> ...]        lists them, one line each, and exits 1 if there are any
//   node scripts/rig-audit.mjs --fix <tree> [<tree> ...]  rewrites those lines to name each rig once
//
// A tree is a clone of core: its games are `<tree>/games/<game>`, its rig files `<game>/assets/*.rig.json`. A scene
// names a rig once, as a loader entry `{ "type": "rig", "url": ... }` (`plugins/loader/loader.scenemanager.ts`), and the
// loader gives the rig's bodies, each `<word>.glb` beside it. What the audit reports:
//   - a rig file loaded as `json`: it becomes a `rig` entry, keeping its name
//   - a `model` entry named by a rig body's word, or a loader entry of an `.fbx`: taken out, the rig gives it
//   - `world.crowd3d.bodies` whose every body is a rig's, by its own word: it becomes `world.crowd3d.rig`
// A rig no entry of the scene loads, whose bodies the scene lists, gets a `rig` entry where its first body was, named
// `<rig>Rig` (`crowdRig`) when the rig's own name is taken. `--fix` edits the text in place: only those lines change,
// and every other line, its layout and order, stays as the file had it.
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const fix = args[0] === '--fix'
const trees = fix ? args.slice(1) : args
if (!trees.length) { console.error('usage: node scripts/rig-audit.mjs [--fix] <tree> ...'); process.exit(2) }

// where each value of a JSON text is: an object's members, each its key's start and its value's span
function spans(text) {
  let i = 0
  const ws = () => { while (/\s/.test(text[i])) i++ }
  const value = () => {
    ws()
    const start = i
    if (text[i] === '{') {
      i++; const members = []; ws()
      if (text[i] === '}') { i++; return { start, end: i, members } }
      for (;;) {
        ws(); const keyStart = i; const key = JSON.parse(str()); ws(); i++ // :
        const v = value(); members.push({ key, keyStart, v }); ws()
        if (text[i++] === '}') return { start, end: i, members }
      }
    }
    if (text[i] === '[') {
      i++; ws()
      if (text[i] === ']') { i++; return { start, end: i } }
      for (;;) { value(); ws(); if (text[i++] === ']') return { start, end: i } }
    }
    if (text[i] === '"') { str(); return { start, end: i } }
    while (i < text.length && !/[\s,\]}]/.test(text[i])) i++
    return { start, end: i }
  }
  const str = () => { const s = i++; while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1; i++; return text.slice(s, i) }
  return value()
}
const member = (o, key) => o?.members?.find(m => m.key === key)?.v

let found = 0
for (const tree of trees) {
  const games = path.join(tree, 'games')
  for (const g of fs.readdirSync(games).sort()) {
    const dir = path.join(games, g), assets = path.join(dir, 'assets')
    if (!fs.existsSync(assets) || !fs.statSync(dir).isDirectory()) continue
    const rigs = fs.readdirSync(assets).filter(f => f.endsWith('.rig.json')).map(f => {
      const url = `/games/${g}/assets/${f}`
      return { url, words: Object.keys(JSON.parse(fs.readFileSync(path.join(assets, f), 'utf8')).bodies ?? {}) }
    }).filter(r => r.words.length) // a rig of clips alone (an animal's, whose body is its own entry) is plain json
    const rigOf = word => rigs.find(r => r.words.includes(word))
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.scene.json')).sort()) {
      const file = path.join(dir, f)
      const text = fs.readFileSync(file, 'utf8')
      const s = JSON.parse(text)
      const a = s.world?.loader?.assets
      if (!a) continue
      const say = what => { found++; console.log(`${file}: ${what}`) }
      const edits = [] // [start, end, text]
      const named = {} // rig url -> the name of its entry
      const wanted = new Set()
      const gone = [] // asset members to take out
      const root = spans(text)
      const tree_ = member(member(member(root, 'world'), 'loader'), 'assets')
      for (const m of tree_.members) {
        const e = a[m.key]
        const r = rigs.find(r => r.url === e.url)
        if (r) {
          named[r.url] = m.key
          if (e.type !== 'rig') {
            say(`${m.key} loads ${path.basename(e.url)} as ${e.type}`); wanted.add(r.url)
            const t = member(m.v, 'type')
            edits.push([t.start, t.end, '"rig"'])
          }
          continue
        }
        if (e.type === 'model' && rigOf(m.key)) { say(`${m.key} is a body of ${path.basename(rigOf(m.key).url)}`); wanted.add(rigOf(m.key).url); gone.push({ m, rig: rigOf(m.key) }); continue }
        if (/\.fbx$/i.test(e.url ?? '')) { say(`${m.key} loads a source file, ${e.url}`); if (rigOf(m.key)) { wanted.add(rigOf(m.key).url); gone.push({ m, rig: rigOf(m.key) }) } }
      }
      let crowd
      const c3 = s.world?.crowd3d?.bodies
      if (c3) {
        const bodies = Object.keys(c3)
        const r = bodies.length && bodies.every(b => c3[b] === b) && rigs.find(r => bodies.every(b => r.words.includes(b)))
        if (r) { say(`world.crowd3d.bodies lists the bodies of ${path.basename(r.url)}`); wanted.add(r.url); crowd = r }
      }
      if (!fix || !wanted.size) continue
      // a rig no entry loads gets one, in place of its first body
      const taken = new Set(Object.keys(a))
      const nameOf = url => {
        if (named[url]) return named[url]
        const base = path.basename(url, '.rig.json')
        named[url] = taken.has(base) ? `${base}Rig` : base
        if (taken.has(named[url])) throw new Error(`${file}: no free name for ${url}`)
        taken.add(named[url])
        return named[url]
      }
      const replaced = new Set()
      const keep = []
      for (const { m, rig } of gone) {
        if (!named[rig.url] && !replaced.has(rig.url)) {
          replaced.add(rig.url)
          const name = nameOf(rig.url)
          const inner = text.slice(m.v.start, m.v.end)
          const pad = text.slice(text.lastIndexOf('\n', m.keyStart) + 1, m.keyStart)
          const body = inner.includes('\n')
            ? `{\n${pad}  "type": "rig",\n${pad}  "url": "${rig.url}",\n${pad}  "preload": true\n${pad}}`
            : `{ "type": "rig", "url": "${rig.url}", "preload": true }`
          edits.push([m.keyStart, m.v.end, `${JSON.stringify(name)}: ${body}`])
        } else keep.push(m)
      }
      // each member taken out with the comma and space that joined it to the one before (or, first, to the one after)
      const all = tree_.members
      for (const m of keep) {
        const k = all.indexOf(m)
        if (k > 0) edits.push([all[k - 1].v.end, m.v.end, ''])
        else edits.push([m.keyStart, all[k + 1].keyStart, ''])
      }
      if (crowd) {
        const c3m = member(member(root, 'world'), 'crowd3d').members.find(m => m.key === 'bodies')
        edits.push([c3m.keyStart, c3m.v.end, `"rig": ${JSON.stringify(nameOf(crowd.url))}`])
      }
      edits.sort((x, y) => y[0] - x[0])
      let out = text
      for (const [st, en, t] of edits) out = out.slice(0, st) + t + out.slice(en)
      JSON.parse(out)
      fs.writeFileSync(file, out)
      console.log(`  fixed ${file}`)
    }
  }
}
process.exit(found && !fix ? 1 : 0)
