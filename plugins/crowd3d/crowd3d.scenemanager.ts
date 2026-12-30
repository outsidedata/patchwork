// crowd3d's scene mod: every scene that lists crowd3d is handed here as scenemanager settles it (`scenemanager.json`'s
// `scene`, `addons/scenemanager`), after loader's has opened its rigs (`plugins/loader/loader.scenemanager.ts`) and before world3d's, so the bodies world3d lays from a place's world file sit under the rig's.
//
// `world.crowd3d.rig` names a `rig` entry of the scene's catalogue. Its bodies are crowd3d's: `world.crowd3d.bodies`
// becomes `{ <word>: <word> }` for every body the rig file names, each the loader `model` entry loader made of it. A
// scene gives `rig` or `bodies`, never both. A `rig` the catalogue has no rig of stops the scene, naming it.
import { fileAt } from '#plugins/loader/loader.sim.ts'

type Scene = { world?: Record<string, any> }

export async function scene(given: Scene): Promise<Scene> {
  const c3 = given.world?.crowd3d
  if (typeof c3?.rig !== 'string') return given
  if (c3.bodies) throw new Error(`crowd3d: the scene gives world.crowd3d.rig and world.crowd3d.bodies; give the rig alone`)
  const e = given.world?.loader?.assets?.[c3.rig] as { url: string } | undefined
  if (!e) throw new Error(`crowd3d: world.crowd3d.rig is ${c3.rig}, which the loader catalogue has no rig of`)
  const rig = JSON.parse(new TextDecoder().decode(await fileAt(e.url))) as { bodies?: Record<string, string> }
  const { rig: _, ...rest } = c3
  const bodies = Object.fromEntries(Object.keys(rig.bodies ?? {}).map(w => [w, w]))
  return { ...given, world: { ...given.world, crowd3d: { ...rest, bodies } } }
}
