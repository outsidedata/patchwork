// The bake half of anim, run on node by a game's bake file (`games/<game>/assets/<game>.bake.ts`, core's
// `yarn bake <game>`) and never loaded by a page or named in a scene: it bakes what anim plays and checks
// what a game says about it. The game's bake names the rig and where its glbs go; anim does the baking.
//
//   bakeRig(tools, { rig, into, merge })
//       every body of the rig file `rig` (an absolute path, a rig file's `bodies` naming each body's FBX
//       in the library) baked by `anim.export.py` in Blender with every clip of the rig, packed by
//       gltfpack, and written as `<body>.glb` in the folder `into`. `merge` says whether the table the
//       export measured (`table`, `ends`, `touches`, `poses`) is written back into the rig file,
//       in the rig's own layout (`.claude/skills/using-mixamo-assets/scripts/merge-table.mjs`): `true`
//       for a rig anim plays by (a walker's), `false` for a rig crowd3d only plays clips from, which
//       reads none of it, so the table is written to the bake's scratch folder and dropped. Logs each
//       file it wrote and hands the glbs' paths back. With `anim` in the bake's `--skip` (`tools.skip`) it runs
//       neither the export nor the merge: every glb and the rig are left as they are, and a glb `into` has not got
//       throws, naming it.
//   playable(rig, who, clips)
//       throws unless every one of `clips` is a clip of the rig file `rig`, naming `who` (the verb, the
//       person: whatever the game says plays them) and the clip.
//   drawable(rig, who, body)
//       throws unless `body` is a body of the rig file `rig`, naming `who` and the body.
//   fit(rig, plays)
//       throws unless every clip of every play `{ who, type, clips }` is played as the troupe collection records it
//       (`packs/mixamo-roots.json` of `PATCHWORK_CLIPS`, else `~/troupe-collection`, by the clip's `file` in the rig):
//       every clip loops, a `loiter` play's clips stay in place and a `transfer` play's move. One line for each clip
//       that does not, or that the troupe collection has no record of, all in the one throw.
//
// A game's bake calls these where it used to write the Blender line, the merge and the checks itself.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import type { Tools } from '#scripts/bake.ts'
import { section } from '#scripts/section.ts'

const root = path.join(import.meta.dirname, '..', '..')
const exporter = path.join(import.meta.dirname, 'anim.export.py')
const merge = path.join(root, '.claude', 'skills', 'using-mixamo-assets', 'scripts', 'merge-table.mjs')

const read = (rig: string): { bodies: Record<string, string>; clips: Record<string, { file: string }> } => JSON.parse(fs.readFileSync(rig, 'utf8'))

// `baked`, a file: the measured table merged in the scratch folder, and its `{ table, ends, touches }` written
// there, and its `poses` where the rig has some, the rig left as it is (a rig motion3d plays, whose table its own baked file holds). `poses`, a file: the
// poses the export read off the clips (`<table>.poses.json`) written there as `{ "poses": { <pose>: ... } }`.
export type RigBake = { rig: string; into: string; merge: boolean; baked?: string; poses?: string }

// the rig's bake a section of the bake (`scripts/section.ts`), its merge one inside it; every game bakes its rigs by it,
// so `--skip anim` reaches every one
type RigTools = Pick<Tools, 'blender' | 'scratch'> & Partial<Pick<Tools, 'skip'>>
export const bakeRig = (tools: RigTools, spec: RigBake): Promise<string[]> =>
  section(`rig ${path.relative(root, spec.rig)}`, () => rigged(tools, spec))

async function rigged({ blender, scratch, skip }: RigTools, { rig, into, merge: write, baked, poses }: RigBake): Promise<string[]> {
  const bodies = Object.keys(read(rig).bodies ?? {})
  if (!bodies.length) throw new Error(`anim's bake: ${path.basename(rig)} names no bodies`)
  const glbs = bodies.map(body => path.join(into, `${body}.glb`))
  if (skip?.has('anim')) {
    const lacks = glbs.find(glb => !fs.existsSync(glb))
    if (lacks) throw new Error(`anim's bake: ${path.basename(rig)} skips anim, and the game has not got ${path.relative(root, lacks)}; bake it once without that skip`)
    console.log(`skipping anim: ${path.basename(rig)}'s bodies and table left as they are`)
    return glbs
  }
  const table = scratch(`${path.basename(rig, '.json')}.table.json`)
  await blender(['--factory-startup', '--python-exit-code', '1', '--python', exporter, '--', rig, table, ...bodies.map((body, i) => `${body}=${glbs[i]}`)])
  for (const glb of glbs) console.log('wrote', path.relative(root, glb))
  if (write) await section('merge', () => {
    execFileSync(process.execPath, [merge, rig, table, rig], { stdio: 'inherit' })
    console.log('wrote', path.relative(root, rig), 'its table')
  })
  if (baked) await section('merge', () => {
    const merged = scratch(`${path.basename(rig, '.json')}.merged.json`)
    execFileSync(process.execPath, [merge, rig, table, merged], { stdio: 'inherit' })
    const { table: measured, ends, touches, poses: posed } = JSON.parse(fs.readFileSync(merged, 'utf8'))
    fs.writeFileSync(baked, JSON.stringify({ table: measured, ends, touches, poses: posed }) + '\n')
    console.log('wrote', path.relative(root, baked))
  })
  if (poses) {
    const read = JSON.parse(fs.readFileSync(table.replace(/\.json$/, '.poses.json'), 'utf8')) as Record<string, unknown>
    fs.writeFileSync(poses, `{\n  "poses": {\n${Object.entries(read).map(([n, p]) => `    ${JSON.stringify(n)}: ${JSON.stringify(p)}`).join(',\n')}\n  }\n}\n`)
    console.log('wrote', path.relative(root, poses), Object.keys(read).join(', '))
  }
  return glbs
}

export function playable(rig: string, who: string, clips: string[]) {
  const have = read(rig).clips
  for (const clip of clips) if (!(clip in have)) throw new Error(`anim's bake: ${who} plays ${clip}, which no clip of ${path.basename(rig)} is`)
}

export function drawable(rig: string, who: string, body: string) {
  if (!(body in read(rig).bodies)) throw new Error(`anim's bake: ${who} is drawn by ${body}, which no body of ${path.basename(rig)} is`)
}

// What the troupe collection records of each clip file: whether it loops and whether it stays in place.
type Recorded = { loop: boolean; inplace: boolean }
const troupe = () => (process.env.PATCHWORK_CLIPS ?? '~/troupe-collection').replace(/^~(?=$|\/)/, os.homedir())
export type Play = { who: string; type: 'loiter' | 'transfer'; clips: string[] }
export function fit(rig: string, plays: Play[]) {
  const roots = path.join(troupe(), 'packs', 'mixamo-roots.json')
  const records: Record<string, Recorded> = JSON.parse(fs.readFileSync(roots, 'utf8'))
  const have = read(rig).clips
  const wrong: string[] = []
  for (const { who, type, clips } of plays) for (const clip of clips) {
    const file = have[clip].file
    const r = records[file]
    if (!r) { wrong.push(`${who} (${type}) plays ${clip}, ${file}, which the troupe collection has no record of`); continue }
    const faults = [
      type === 'loiter' && !r.inplace ? 'moves' : '',
      type === 'transfer' && r.inplace ? 'stays in place' : '',
      !r.loop ? 'does not loop' : '',
    ].filter(Boolean)
    if (faults.length) wrong.push(`${who} (${type}) plays ${clip}, which ${file} in the troupe collection says ${faults.join(' and ')}`)
  }
  if (wrong.length) throw new Error(`anim's bake: clips of ${path.basename(rig)} played as the troupe collection says they are not:\n  ${wrong.join('\n  ')}`)
}
