import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { scene } from './loader.scenemanager.ts'
import { scene as crowd } from '#plugins/crowd3d/crowd3d.scenemanager.ts'

// a rig file of its own, at a path the loader reads from the working directory, as a game's is
const RIG = '/plugins/loader/test-crowd.rig.json'
const WORDS = ['man', 'woman']
const file = path.join(process.cwd(), RIG)
beforeAll(() => fs.writeFileSync(file, JSON.stringify({ bodies: { man: '/lib/man.fbx', woman: '/lib/woman.fbx' }, clips: {} })))
afterAll(() => fs.rmSync(file, { force: true }))
const of = (assets: Record<string, any>, more: Record<string, any> = {}) => ({ world: { loader: { assets }, ...more } })

describe('loader opens a rig entry', () => {
  it('gives the rig as json and each body as its glb beside the rig', async () => {
    const s = await scene(of({ crowd: { type: 'rig', url: RIG, preload: true } }))
    const a = s.world!.loader.assets
    expect(a.crowd).toEqual({ type: 'json', url: RIG, preload: true })
    expect(Object.keys(a).sort()).toEqual(['crowd', ...WORDS].sort())
    expect(a.woman).toEqual({ type: 'model', url: '/plugins/loader/woman.glb', preload: true })
  })

  it('stops a scene that also lists a body by hand', async () => {
    await expect(scene(of({ crowd: { type: 'rig', url: RIG }, man: { type: 'model', url: '/x.glb' } })))
      .rejects.toThrow(/man is given by the scene and by the rig crowd/)
  })

  it('stops a rig file that cannot be read', async () => {
    await expect(scene(of({ crowd: { type: 'rig', url: '/plugins/loader/none.rig.json' } }))).rejects.toThrow(/could not be read/)
  })
})

describe('crowd3d takes its bodies from a rig', () => {
  it('makes bodies of every word of the rig', async () => {
    const s = await crowd(of({ crowd: { type: 'json', url: RIG } }, { crowd3d: { rig: 'crowd', clips: ['idle'] } }))
    expect(s.world!.crowd3d).toEqual({ clips: ['idle'], bodies: { man: 'man', woman: 'woman' } })
  })
})
