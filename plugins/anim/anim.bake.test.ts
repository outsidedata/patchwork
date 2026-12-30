import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bakeRig, drawable, fit, playable } from './anim.bake.ts'

let dir: string
let rig: string
let calls: string[][]

// The bake's tools as far as anim uses them: a Blender that writes the table the export would, and a scratch folder.
const tools = () => ({
  blender: async (args: string[]) => {
    calls.push(args)
    const [, table] = args.slice(args.indexOf('--') + 1)
    fs.writeFileSync(table, JSON.stringify({ idle: { length: 1 } }))
    fs.writeFileSync(table.replace(/\.json$/, '.poses.json'), JSON.stringify({ aim: { clip: 'idle', frame: 3 } }))
    return ''
  },
  scratch: (name: string) => path.join(dir, 'scratch', name),
})

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-bake-'))
  fs.mkdirSync(path.join(dir, 'scratch'))
  rig = path.join(dir, 'hero.rig.json')
  fs.writeFileSync(rig, JSON.stringify({ bodies: { man: '/lib/man.fbx', woman: '/lib/woman.fbx' }, clips: { idle: 'idle.fbx', walk: 'walk.fbx' } }))
  calls = []
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('bakeRig', () => {
  it('bakes every body of the rig into the folder, one export for all of them', async () => {
    const glbs = await bakeRig(tools(), { rig, into: path.join(dir, 'out'), merge: false })
    expect(glbs).toEqual([path.join(dir, 'out', 'man.glb'), path.join(dir, 'out', 'woman.glb')])
    expect(calls).toHaveLength(1)
    const [file, table, ...outs] = calls[0].slice(calls[0].indexOf('--') + 1)
    expect(file).toBe(rig)
    expect(table).toBe(path.join(dir, 'scratch', 'hero.rig.table.json'))
    expect(outs).toEqual([`man=${glbs[0]}`, `woman=${glbs[1]}`])
  })

  it('leaves the rig as it was when it does not merge', async () => {
    const before = fs.readFileSync(rig, 'utf8')
    await bakeRig(tools(), { rig, into: dir, merge: false })
    expect(fs.readFileSync(rig, 'utf8')).toBe(before)
  })

  it('writes the measured table back into the rig when it merges', async () => {
    await bakeRig(tools(), { rig, into: dir, merge: true })
    const made = JSON.parse(fs.readFileSync(rig, 'utf8'))
    expect(made.table).toEqual({ idle: { length: 1 } })
    expect(Object.keys(made.bodies)).toEqual(['man', 'woman'])
  })

  it('writes the measured table into baked, leaving the rig as it is', async () => {
    const before = fs.readFileSync(rig, 'utf8'), baked = path.join(dir, 'hero.rig.baked.json')
    await bakeRig(tools(), { rig, into: dir, merge: false, baked })
    expect(JSON.parse(fs.readFileSync(baked, 'utf8')).table).toEqual({ idle: { length: 1 } })
    expect(fs.readFileSync(rig, 'utf8')).toBe(before)
  })

  it('writes the poses the export read into poses', async () => {
    const poses = path.join(dir, 'poses.json')
    await bakeRig(tools(), { rig, into: dir, merge: false, poses })
    expect(JSON.parse(fs.readFileSync(poses, 'utf8'))).toEqual({ poses: { aim: { clip: 'idle', frame: 3 } } })
  })

  it('with anim skipped writes neither baked nor poses', async () => {
    for (const body of ['man', 'woman']) fs.writeFileSync(path.join(dir, `${body}.glb`), body)
    const baked = path.join(dir, 'hero.rig.baked.json'), poses = path.join(dir, 'poses.json')
    await bakeRig({ ...tools(), skip: new Set(['anim'] as const) }, { rig, into: dir, merge: false, baked, poses })
    expect(calls).toHaveLength(0)
    expect(fs.existsSync(baked) || fs.existsSync(poses)).toBe(false)
  })

  it('with anim skipped runs nothing and leaves the glbs and the rig as they are', async () => {
    for (const body of ['man', 'woman']) fs.writeFileSync(path.join(dir, `${body}.glb`), body)
    const before = fs.readFileSync(rig, 'utf8')
    const glbs = await bakeRig({ ...tools(), skip: new Set(['anim'] as const) }, { rig, into: dir, merge: true })
    expect(calls).toHaveLength(0)
    expect(glbs).toEqual([path.join(dir, 'man.glb'), path.join(dir, 'woman.glb')])
    expect(fs.readFileSync(rig, 'utf8')).toBe(before)
    expect(fs.readFileSync(path.join(dir, 'man.glb'), 'utf8')).toBe('man')
  })

  it('with anim skipped throws, naming the glb the folder has not got', async () => {
    fs.writeFileSync(path.join(dir, 'man.glb'), 'man')
    await expect(bakeRig({ ...tools(), skip: new Set(['anim'] as const) }, { rig, into: dir, merge: false })).rejects.toThrow('woman.glb; bake it once without that skip')
    expect(calls).toHaveLength(0)
  })

  it('throws, naming the rig, when it names no bodies', async () => {
    fs.writeFileSync(rig, JSON.stringify({ bodies: {}, clips: {} }))
    await expect(bakeRig(tools(), { rig, into: dir, merge: false })).rejects.toThrow('hero.rig.json names no bodies')
    expect(calls).toHaveLength(0)
  })
})

describe('playable and drawable', () => {
  it('pass clips and bodies the rig has', () => {
    playable(rig, 'the verb walk', ['idle', 'walk'])
    drawable(rig, 'the person smith', 'man')
  })

  it('throw naming who plays a clip no clip of the rig is', () => {
    expect(() => playable(rig, 'the verb dance', ['idle', 'dance'])).toThrow('the verb dance plays dance, which no clip of hero.rig.json is')
  })

  it('throw naming who is drawn by a body no body of the rig is', () => {
    expect(() => drawable(rig, 'the person smith', 'giant')).toThrow('the person smith is drawn by giant, which no body of hero.rig.json is')
  })
})

describe('fit', () => {
  // a rig of clips from a troupe collection of its own, each clip's file recorded as Mixamo's roots file has it
  let clips: string
  let was: string | undefined
  beforeEach(() => {
    clips = path.join(dir, 'troupe')
    fs.mkdirSync(path.join(clips, 'packs'), { recursive: true })
    fs.writeFileSync(path.join(clips, 'packs', 'mixamo-roots.json'), JSON.stringify({
      'packs/m/Sitting Talking.fbx': { loop: true, inplace: true },
      'packs/m/Walking.fbx': { loop: true, inplace: false },
      'packs/m/Sitting Drinking.fbx': { loop: false, inplace: false },
    }))
    fs.writeFileSync(rig, JSON.stringify({ bodies: { man: '/lib/man.fbx' }, clips: {
      talk: { file: 'packs/m/Sitting Talking.fbx' },
      walk: { file: 'packs/m/Walking.fbx' },
      drink: { file: 'packs/m/Sitting Drinking.fbx' },
      lost: { file: 'packs/m/Gone.fbx' },
    } }))
    was = process.env.PATCHWORK_CLIPS
    process.env.PATCHWORK_CLIPS = clips
  })
  afterEach(() => {
    if (was === undefined) delete process.env.PATCHWORK_CLIPS
    else process.env.PATCHWORK_CLIPS = was
  })

  it('passes a loiter on a loop in place and a transfer on a loop that moves', () => {
    fit(rig, [{ who: 'the verb talk_seated', type: 'loiter', clips: ['talk'] }, { who: 'the verb walk', type: 'transfer', clips: ['walk'] }])
  })

  it('names every clip played as the troupe collection says it is not, all in one throw', () => {
    let said = ''
    try {
      fit(rig, [
        { who: 'the verb drink_seated', type: 'loiter', clips: ['talk', 'drink'] },
        { who: 'the verb stroll', type: 'loiter', clips: ['walk'] },
        { who: 'the verb shuffle', type: 'transfer', clips: ['talk', 'drink'] },
        { who: 'the verb lost', type: 'loiter', clips: ['lost'] },
      ])
    } catch (e) { said = (e as Error).message }
    expect(said.split('\n').slice(1).map(l => l.trim())).toEqual([
      'the verb drink_seated (loiter) plays drink, which packs/m/Sitting Drinking.fbx in the troupe collection says moves and does not loop',
      'the verb stroll (loiter) plays walk, which packs/m/Walking.fbx in the troupe collection says moves',
      'the verb shuffle (transfer) plays talk, which packs/m/Sitting Talking.fbx in the troupe collection says stays in place',
      'the verb shuffle (transfer) plays drink, which packs/m/Sitting Drinking.fbx in the troupe collection says does not loop',
      'the verb lost (loiter) plays lost, packs/m/Gone.fbx, which the troupe collection has no record of',
    ])
  })
})
