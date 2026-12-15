// The plants tool of a bake (`bake.ts`, `Tools.plants`): the library's generated pictures of the plants a scene grows,
// packed into the pages the plants3d plugin draws every card from (`plugins/plants3d/plants3d.plugin.ts`). Every
// picture is where the library's `make.mjs` makes it, in the cache every worktree of the library shares
// (`PATCHWORK_CACHE`, else `~/patchwork-cache`): `generated/<file>_<letter>.png`; one that is not there throws, naming it.
//
// `plants(spec, with)`. `spec` is
//   sheet    the game's plant sheet (`Sheet`, `plugins/plants3d/plants3d.sim.ts`)
//   plants   the names of the plants to bake; a name the sheet has not got throws
//   page     the pixels square of every page
//   gutter   the pixels left clear round every picture, so a smaller copy of a page never blends one into the next
//   out      the folder the pages are written into
//   name     what the files are called: `<out>/<name>.atlas.json` and `<out>/<name>.pages.ktx2`
//
// Every picture is laid on the pages at its set's `pixels` on its long side and its own shape, tallest first, in rows
// across a page, a new page begun when it fits on none so far. Each page's colour is stored times its alpha, so a
// smaller copy blends no colour in from round a leaf; the shader divides it out again. The pages are one KTX2 array,
// sRGB, a layer a page; basisu writes one picture alone as a plain texture, so a single page is written twice, its
// second layer never sampled.
//
// `<name>.atlas.json` is `Atlas`: `{ page, pages, file, plants }`, each plant's sets, each set's pictures in the order of
// its letters, `{ page, rect, aspect, extent, fill }`: the layer, `[x0, y0, x1, y1]` on it as shares of the page from
// its top left, the picture's width over its height, how tall the thing in it is as a share of its height (its box of
// alpha over half), and the share of the picture the thing fills.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Atlas, Sheet } from '#plugins/plants3d/plants3d.sim.ts'

export type PlantsSpec = { sheet: string; plants: string[]; page: number; gutter: number; out: string; name: string }
export type PlantsWith = {
  scratch: (name: string) => string
  magick: (args: string[]) => Promise<string>
  ktx2: (srcs: string[], out: string, size: number, space?: 'linear' | 'srgb') => Promise<string>
}

type Placed = { plant: string; set: string; which: number; png: string; w: number; h: number; page: number; x: number; y: number; extent: number; fill: number }

// Every box laid in rows across pages of `page` pixels, tallest first.
export function pack(items: { w: number; h: number }[], page: number, gutter: number): { page: number; x: number; y: number }[] {
  type Shelf = { y: number; h: number; x: number }
  const pages: { shelves: Shelf[]; top: number }[] = []
  const out: { page: number; x: number; y: number }[] = new Array(items.length)
  const order = items.map((_, i) => i).sort((a, b) => items[b].h - items[a].h || a - b)
  for (const i of order) {
    const w = items[i].w + 2 * gutter, h = items[i].h + 2 * gutter
    if (w > page || h > page) throw new Error(`plants: a picture of ${items[i].w}×${items[i].h} does not fit a page of ${page}`)
    let put: { page: number; x: number; y: number } | undefined
    for (const [p, pg] of pages.entries()) {
      const shelf = pg.shelves.find(s => s.h >= h && s.x + w <= page)
      if (shelf) { put = { page: p, x: shelf.x + gutter, y: shelf.y + gutter }; shelf.x += w; break }
      if (pg.top + h <= page) { pg.shelves.push({ y: pg.top, h, x: w }); put = { page: p, x: gutter, y: pg.top + gutter }; pg.top += h; break }
    }
    if (!put) { pages.push({ shelves: [{ y: 0, h, x: w }], top: h }); put = { page: pages.length - 1, x: gutter, y: gutter } }
    out[i] = put
  }
  return out
}

export async function plants(spec: PlantsSpec, t: PlantsWith): Promise<Atlas> {
  const sheet = JSON.parse(fs.readFileSync(spec.sheet, 'utf8')) as Sheet
  const placed: Placed[] = []
  for (const plant of spec.plants) {
    const p = sheet.plants[plant]
    if (!p) throw new Error(`plants: ${spec.sheet} has no plant ${plant}`)
    for (const [set, pictures] of Object.entries(p.pictures)) {
      for (const [which, letter] of [...pictures.letters].entries()) {
        const png = path.join(process.env.PATCHWORK_CACHE || path.join(os.homedir(), 'patchwork-cache'), 'generated', `${pictures.file}_${letter}.png`)
        if (!fs.existsSync(png)) throw new Error(`plants: ${plant}'s ${set} names ${png}, which has not been made`)
        const [pw, ph] = (await t.magick(['identify', '-format', '%w %h', png])).trim().split(' ').map(Number)
        const long = pictures.pixels
        const [w, h] = pw >= ph ? [long, Math.max(1, Math.round(long * ph / pw))] : [Math.max(1, Math.round(long * pw / ph)), long]
        const [fill, , bh] = (await t.magick([png, '-alpha', 'extract', '-threshold', '50%', '-format', '%[fx:mean] %@', 'info:'])).trim().split(/[ x+]/).map(Number)
        placed.push({ plant, set, which, png, w, h, page: 0, x: 0, y: 0, extent: bh / ph, fill })
      }
    }
  }
  const at = pack(placed, spec.page, spec.gutter)
  placed.forEach((l, i) => Object.assign(l, at[i]))
  const count = placed.reduce((n, l) => Math.max(n, l.page + 1), 0)

  const pages: string[] = []
  for (let page = 0; page < count; page++) {
    const raw = t.scratch(`${spec.name}.page${page}.png`)
    const args = ['-size', `${spec.page}x${spec.page}`, 'xc:none']
    for (const l of placed.filter(l => l.page === page)) args.push('(', l.png, '-resize', `${l.w}x${l.h}!`, ')', '-geometry', `+${l.x}+${l.y}`, '-composite')
    fs.mkdirSync(path.dirname(raw), { recursive: true })
    await t.magick([...args, `PNG32:${raw}`])
    const times = t.scratch(`${spec.name}.page${page}.times.png`)
    await t.magick([raw, '(', '+clone', '-alpha', 'extract', ')', '-channel', 'RGB', '-compose', 'multiply', '-composite', '+channel', `PNG32:${times}`])
    pages.push(times)
  }
  fs.mkdirSync(spec.out, { recursive: true })
  const file = `${spec.name}.pages.ktx2`
  if (pages.length) await t.ktx2(pages.length === 1 ? [pages[0], pages[0]] : pages, path.join(spec.out, file), spec.page, 'srgb')

  const atlas: Atlas = { page: spec.page, pages: count, file, plants: {} }
  for (const l of placed) {
    const list = ((atlas.plants[l.plant] ??= {})[l.set] ??= [])
    list[l.which] = {
      page: l.page,
      rect: [l.x / spec.page, l.y / spec.page, (l.x + l.w) / spec.page, (l.y + l.h) / spec.page],
      aspect: l.w / l.h,
      extent: l.extent,
      fill: l.fill,
    }
  }
  fs.writeFileSync(path.join(spec.out, `${spec.name}.atlas.json`), JSON.stringify(atlas, null, 1) + '\n')
  return atlas
}
