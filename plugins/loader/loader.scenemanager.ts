// loader's scene mod: every scene that lists loader is handed here as scenemanager settles it, before the truth, the
// page or a copy run ahead boots it (`scenemanager.json`'s `scene`, `addons/scenemanager`), and handed back with each
// `rig` entry of its catalogue, `world.loader.assets`, opened up.
//
// A `rig` entry names a rig file, `{ "type": "rig", "url": ".../crowd.rig.json", "preload": true }`. The rig file is
// the one list of a game's characters: its `bodies` name each body's word and the FBX it is baked from. The bake
// (`plugins/anim/anim.bake.ts`) writes each body as `<word>.glb` in the rig file's own folder. So the entry becomes the
// rig file itself, a `json` entry of the same name, and one `model` entry per body, named by its word, at `<word>.glb`
// beside the rig, each preloaded as the rig entry is. A scene never names a body or its glb; it names the rig once.
//
// A body's word the scene's catalogue already gives, or another rig gives, stops the scene, naming both: a name has one
// file. A rig file that cannot be read, or that names no bodies, stops it too.
import { beside, fileAt } from './loader.sim.ts'

type Scene = { world?: Record<string, any> }
type Entry = { type: string; url: string; preload?: boolean }

export async function scene(given: Scene): Promise<Scene> {
  const assets = given.world?.loader?.assets as Record<string, Entry> | undefined
  if (!assets || !Object.values(assets).some(e => e?.type === 'rig')) return given
  const out: Record<string, Entry> = {}
  const from: Record<string, string> = {}
  const put = (name: string, e: Entry, by: string) => {
    if (out[name]) throw new Error(`loader: ${name} is given by ${from[name]} and by ${by}; a name has one file, so take it out of one`)
    out[name] = e
    from[name] = by
  }
  for (const [name, e] of Object.entries(assets)) if (e.type !== 'rig') put(name, e, 'the scene')
  for (const [name, e] of Object.entries(assets)) {
    if (e.type !== 'rig') continue
    let rig: { bodies?: Record<string, string> }
    try { rig = JSON.parse(new TextDecoder().decode(await fileAt(e.url))) }
    catch (err) { throw new Error(`loader: the rig ${name}, ${e.url}, could not be read (${(err as Error).message})`) }
    const words = Object.keys(rig.bodies ?? {})
    if (!words.length) throw new Error(`loader: the rig ${name}, ${e.url}, names no bodies`)
    const preload = e.preload !== false
    put(name, { type: 'json', url: e.url, preload }, `the rig ${name}`)
    for (const word of words) put(word, { type: 'model', url: beside(e.url, `${word}.glb`), preload }, `the rig ${name} (${e.url})`)
  }
  return { ...given, world: { ...given.world, loader: { ...given.world!.loader, assets: out } } }
}
