// The bake half of supershader3d, run on node by a game's bake file (`games/<game>/assets/<game>.bake.ts`, core's
// `yarn bake <game>`) and never loaded by a page or named in a scene: it makes the looks file a game ships out of the
// one pro-ng's build wrote. The game's bake names where pro-ng's build wrote it and where it goes; supershader3d does
// the rest. The `looks` tool of `scripts/bake.ts` is the other route, for materials a game chooses itself.
//
//   bakeLooks(tools, { from, name, into })
//       the looks file `<from>/<name>.looks.json` as pro-ng's build wrote it (its settings uniforms), made
//       supershader3d's (`packLooks`, `scripts/pack-looks.ts`) and written as `<into>/<name>.looks.json`. Every
//       picture it lists is copied from `<from>/looks/` into `<into>/looks/`, the folder made again first so no
//       picture of an earlier bake is left, and made one KTX2 array, `<name>.pictures.ktx2`, in that folder (the
//       bake's `stack` tool), the file written with its `stack`. Logs each file it wrote and hands the file back.
//   listStack(assets, url, looks)
//       the scene's catalogue `assets` with the entries under `url` (the folder the pictures were written into, as the
//       catalogue names it, ending in `/`) taken out, the pictures of an earlier bake, and the stack of `looks`
//       put in, the one entry supershader3d binds. Hands back the count of pictures the stack holds.
//
// A game's bake calls these where it used to write the pack, the copies, the stack and the catalogue lines itself.
import fs from 'node:fs'
import path from 'node:path'
import type { Tools } from '#scripts/bake.ts'
import { packLooks } from '#scripts/pack-looks.ts'
import { section } from '#scripts/section.ts'
import type { Looks } from './supershader3d.plugin.ts'

const root = path.join(import.meta.dirname, '..', '..')

export type LooksBake = { from: string; name: string; into: string }

// the looks' bake a section of the bake (`scripts/section.ts`), the copy of its pictures one inside it and its stack,
// a tool, another
export const bakeLooks = (tools: Pick<Tools, 'stack'>, spec: LooksBake): Promise<Looks> =>
  section(`looks ${spec.name}`, () => looked(tools, spec))

async function looked({ stack }: Pick<Tools, 'stack'>, { from, name, into }: LooksBake): Promise<Looks> {
  const file = path.join(into, `${name}.looks.json`)
  const looks: Looks = packLooks(JSON.parse(fs.readFileSync(path.join(from, `${name}.looks.json`), 'utf8')))
  fs.rmSync(path.join(into, 'looks'), { recursive: true, force: true })
  fs.mkdirSync(path.join(into, 'looks'), { recursive: true })
  await section('copy pictures', () => {
    for (const p of looks.pictures) {
      fs.copyFileSync(path.join(from, 'looks', p.file), path.join(into, 'looks', p.file))
      console.log('wrote', path.relative(root, path.join(into, 'looks', p.file)))
    }
  })
  const stacked: Looks = await stack(looks, path.join(into, 'looks'), file)
  fs.writeFileSync(file, JSON.stringify(stacked, null, 1) + '\n')
  console.log('wrote', path.relative(root, file))
  if (stacked.stack) console.log('wrote', path.relative(root, path.join(into, 'looks', stacked.stack.file)))
  return stacked
}

export function listStack(assets: Record<string, { url: string }>, url: string, looks: Looks): number {
  for (const [asset, a] of Object.entries(assets)) if (a.url.startsWith(url)) delete assets[asset]
  if (looks.stack) assets[looks.stack.asset] = { type: 'texture', url: `${url}${looks.stack.file}`, preload: true } as { url: string }
  return looks.pictures.length
}
