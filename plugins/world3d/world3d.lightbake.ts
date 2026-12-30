// world3d's light bake, run on node by `bakePlace` (`world3d.bake.ts`) or a game's bake file, never loaded by a page:
// each room of a place lit by the lamps standing in it, with their shadows and the room's ambient occlusion, baked into
// a light map of its own, which the page draws while the camera is in that room (`world3d.lightmap.ts`).
//
//   bakeLight({ assets, folder, name, settings })
//       the place `name` in `assets/folder` (its glb, effects file and rooms file, already baked), lit by `settings`, its
//       world file's `lightmap` (The settings), written beside it as (The files):
//         `<name>.lightmap.json`             the index: version 3, `width` and `height` (the largest room's picture),
//                                            the meshes, each room's picture and file, the parts
//         `<name>.lightmap.bin`              the side file: each mesh's `xref` and `index` (32-bit), `uv` (16-bit,
//                                            normalised) and `room` (8-bit), zstd-compressed whole
//         `<name>.lightmap.<n>.bin`          room n's picture: `width` × `height` texels of the index's, four half floats
//                                            each, its light in rgb and its ambient occlusion in a (1 open), the room's
//                                            own texels in its corner and nought past them, zstd; every room with
//                                            triangles, one with no lamps with no light
//       A place in pieces (`pieces`, `world3d.areas.ts`) is lit whole, every glb's meshes together, so a wall of one
//       shadows a lamp of another; the index and the side file name each mesh `<its glb's number>.<mesh>`.
//       The bake names the first two in the scene's catalogue (`<name>.lightmap`, `<name>.lightmapbin`,
//       `world3d.bake.ts`).
//
// What it does. On node: the glb is unpacked. Each triangle belongs to the room (`roomAt`) its middle stands in once
// moved `facing` metres along its normal, so a wall's face belongs to the room it looks into; a triangle in no room is
// not baked, and the outside is lit by the scene's sky. Each lamp of the effects file belongs to the room its spawn's
// point stands in; a lamp in no room is not baked. A lamp is lit as the page lights it: nothing nearer it than its `near`
// stops its light (`NEAR` where it gives none), and one that flickers is at the middle of its flicker. Each room's triangles are unwrapped by xatlas into one picture of
// `texels` texels a metre (a mesh `meshes` names at its own); the glb's vertices stay as they are and the triangles of rooms are moved onto new vertices
// xatlas made, each a vertex of the glb's (`xref`) at its picture coordinate (`uv`) in its room (`room`). A BVH is
// built over every triangle (`world3d.bvh.ts`), so a room's walls shadow its lamps. Then core's Vite serves the bake
// page (`world3d.lightbake.html`) to a headless Chrome on the GPU, which lights each room by its own lamps
// (`world3d.lightbake.page.ts`) and posts each result back. Each picture is dilated over its empty texels, so a
// texel read across a chart's edge reads light.
//
// The light is light alone: no material's colour is in it. The page multiplies it by each pixel's own colour, as three
// does a lamp's. It is written as half floats, which hold up to 65,504. Every room's picture is the size of the
// largest's, so the page holds the rooms it draws as the layers of one texture (`world3d.lightmap.ts`).
//
// The settings, the world file's `lightmap` (`Lightmap`, `world3d.sim.ts`):
//   texels                     a picture's texels a metre
//   meshes { <mesh>: { texels } }  a mesh's own texels a metre ({} names none): its positions are handed to xatlas
//                              scaled by its texels over `texels`
//   padding                    texels between charts (and dilated)
//   charts { maxCost }         xatlas's chart growing: a chart stops growing past this cost; higher, fewer charts
//   pack { bruteForce }        xatlas's packing: every place tried for each chart, tighter and slower
//   zstd                       the level every file is compressed at
//   facing                     metres a triangle's middle is moved along its normal to find its room
//   bias                       metres a ray starts off its surface
//   lamp { radius, rays }      a lamp's shadow rays a texel, aimed at points of a ball of `radius` round it
//   ao { rays, reach }         occlusion rays a texel, and how near a surface must be to occlude
import { warn } from '#addons/warnings/warnings.addon.ts'
import fs from 'node:fs'
import zlib from 'node:zlib'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import createXAtlas from 'xatlas-wasm'
import { DataUtils } from 'three'
import { flatten, NEAR } from '#plugins/particle3d/particle3d.plugin.ts'
import { unpack } from '#plugins/supershader3d/supershader3d.glb.ts'
import { build, NODE } from './world3d.bvh.ts'
import { pieces as piecesOf } from './world3d.areas.ts'
import { meshKey, unbaked } from './world3d.lightmap.ts'
import { roomAt, rooms as roomsOf, type Room } from './world3d.rooms.ts'
import type { Lightmap } from './world3d.sim.ts'

const root = path.join(import.meta.dirname, '..', '..')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

export type Lamp = { at: number[]; colour: number[]; distance: number; decay: number; near: number; room: number }
type Effects = { effects: Record<string, Record<string, any>[]>; spawns: { effect: string; at: number[] }[] }

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

// every lamp of every spawn, those of the effects its effect is made of among them (particle3d's `flatten`), at its point
// and in its light, and the number of the room its spawn's point stands in (-1 in none). A spawn of an effect the effects
// file has not, and one with a lamp the bake does not light (`unbaked`), are warnings (`addons/warnings`), and none of
// that spawn's lamps is baked: the page lights a spawn's lamps by the map or live, all of them one way.
export function lampsOf(file: Effects, rooms: Room[]): Lamp[] {
  const out: Lamp[] = []
  for (const s of file.spawns) {
    if (!file.effects[s.effect]) {
      warn({ from: 'world3d', what: `world3d's light bake: a spawn plays the effect ${s.effect}, which the effects file has not, so it lights nothing`, fix: 'give the effects file the effect, or take the spawn out' })
      continue
    }
    // its lamps, those of the effects it is made of among them
    const lamps = flatten(file.effects as Effects['effects'] & Record<string, never[]>, s.effect).flatMap(l => ('lamp' in l ? [l.lamp as Record<string, any>] : []))
    const unread = lamps.map(unbaked).find(Boolean)
    if (unread) {
      warn({ from: 'world3d', what: `world3d's light bake: the effect ${s.effect} has ${unread}, so that lamp is not baked`, fix: `give the effect ${s.effect} a point lamp with numbers` })
      continue
    }
    for (const lamp of lamps) {
      const tint: number = lamp.tint ?? 0xffffff
      const rgb = [(tint >> 16) & 255, (tint >> 8) & 255, tint & 255].map(c => linear(c / 255) * lamp.intensity * (1 - (lamp.flicker ?? 0) / 2))
      const off: number[] = lamp.at ?? [0, 0, 0]
      const room = roomAt(rooms, s.at)
      out.push({ at: s.at.map((x, k) => x + off[k]), colour: rgb, distance: lamp.distance, decay: lamp.decay, near: lamp.near ?? NEAR, room: room ? rooms.indexOf(room) : -1 })
    }
  }
  return out
}

// `steps` times, every empty sample next to a full one made the mean of its full neighbours, and full
export function dilate(values: Float32Array, full: Uint8Array, w: number, h: number, channels: number, steps: number) {
  for (let s = 0; s < steps; s++) {
    const next = full.slice()
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (full[i]) continue
      const sum = new Array(channels).fill(0)
      let n = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy
        if (X < 0 || Y < 0 || X >= w || Y >= h || !full[Y * w + X]) continue
        for (let c = 0; c < channels; c++) sum[c] += values[(Y * w + X) * channels + c]
        n++
      }
      if (!n) continue
      for (let c = 0; c < channels; c++) values[i * channels + c] = sum[c] / n
      next[i] = 1
    }
    full.set(next)
  }
}

// A room's picture, `values` (`w` × `h` texels of light rgb and occlusion a) laid in the corner of `width` × `height`
// half floats four a texel, nought past it: the light clamped to [0, 65,504], the occlusion to [0, 1].
const HALF_MAX = 65504
export function picture(values: Float32Array, w: number, h: number, width: number, height: number) {
  if (w > width || h > height) throw new Error(`world3d's light bake: a room's picture of ${w}x${h} is larger than ${width}x${height}`)
  const out = new Uint16Array(width * height * 4)
  const light = (x: number) => DataUtils.toHalfFloat(x > 0 ? Math.min(x, HALF_MAX) : 0)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = (y * width + x) * 4
    out[o] = light(values[i]); out[o + 1] = light(values[i + 1]); out[o + 2] = light(values[i + 2])
    out[o + 3] = DataUtils.toHalfFloat(Math.min(Math.max(values[i + 3], 0), 1))
  }
  return out
}

// a file's bytes compressed with zstd at `level`
const zstd = (bytes: ArrayBufferView, level: number) =>
  zlib.zstdCompressSync(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), { params: { [zlib.constants.ZSTD_c_compressionLevel]: level } })

// rows of `width` texels of `per` RGBA floats each, padded out to whole rows
const rows = (data: Float32Array, texels: number, width: number) => {
  const height = Math.max(1, Math.ceil(texels / width))
  const out = new Float32Array(width * height * 4)
  out.set(data.subarray(0, Math.min(data.length, out.length)))
  return { width, height, data: out }
}

// the number of the room each triangle looks into (-1 in none): the room its middle stands in once moved `facing`
// metres along its normal, the mean of its vertices' normals
export function roomsOfTriangles(position: Float32Array, normal: Float32Array, index: Uint32Array, rooms: Room[], facing: number) {
  const out = new Int32Array(index.length / 3)
  for (let t = 0; t < out.length; t++) {
    const v = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]]
    const n = [0, 1, 2].map(k => normal[v[0] * 3 + k] + normal[v[1] * 3 + k] + normal[v[2] * 3 + k])
    const l = Math.hypot(n[0], n[1], n[2]) || 1
    const p = [0, 1, 2].map(k => (position[v[0] * 3 + k] + position[v[1] * 3 + k] + position[v[2] * 3 + k]) / 3 + (n[k] / l) * facing)
    const r = roomAt(rooms, p)
    out[t] = r ? rooms.indexOf(r) : -1
  }
  return out
}

export async function bakeLight({ assets, folder, name, settings: s }: { assets: string; folder: string; name: string; settings: Lightmap }) {
  const into = path.join(assets, folder)
  const started = Date.now()
  const say = (...a: unknown[]) => console.log(`light bake ${((Date.now() - started) / 1000).toFixed(1)}s:`, ...a)

  // every mesh of the place's glb, or of each of its pieces, by its name in the index (`meshKey`), `mesh` its own
  const areasFile = path.join(into, `${name}.areas.json`)
  const pieces = fs.existsSync(areasFile) ? piecesOf(JSON.parse(fs.readFileSync(areasFile, 'utf8'))) : []
  const town: { meshes: (Awaited<ReturnType<typeof unpack>>['meshes'][number] & { mesh: string })[] } = { meshes: [] }
  for (const n of pieces.length ? pieces : [undefined]) {
    const glb = await unpack(new Uint8Array(fs.readFileSync(path.join(into, `${name}${n === undefined ? '' : `.${n}`}.glb`))))
    for (const m of glb.meshes) town.meshes.push({ ...m, name: meshKey(m.name, n), mesh: m.name })
  }
  const rooms = roomsOf(JSON.parse(fs.readFileSync(path.join(into, `${name}.rooms.json`), 'utf8')))
  // the lamps, room by room, the lamps in no room left out
  const lamps = lampsOf(JSON.parse(fs.readFileSync(path.join(into, `${name}.effects.json`), 'utf8')), rooms).filter(l => l.room >= 0).sort((a, b) => a.room - b.room)
  for (const k of ['meshes', 'charts', 'pack', 'zstd'] as const) if (s[k] === undefined) throw new Error(`world3d's light bake: the world file's lightmap gives no ${k}`)
  for (const m of Object.keys(s.meshes)) if (!town.meshes.some(x => x.mesh === m)) warn({ from: 'world3d', what: `world3d's light bake: the world file's lightmap gives the mesh ${m} its own texels, and the glb has no mesh ${m}, so they are not used`, fix: `take ${m} out of the lightmap's meshes` })
  // each mesh's scale into xatlas: its own texels a metre over the picture's
  const scale = (mesh: string) => (s.meshes[mesh]?.texels ?? s.texels) / s.texels

  // each mesh's triangles by the room they look into
  const roomed = town.meshes.map(m => roomsOfTriangles(m.inputs.position, m.inputs.normal, m.index, rooms, s.facing))
  // each mesh's new vertices (each a glb vertex `xref`, at `uv` in the picture of its `room`) and its triangles: those in
  // no room on the glb's vertices, then each room's on its new ones
  const made = town.meshes.map(m => ({ xref: [] as number[], uv: [] as number[], room: [] as number[], index: [] as number[], m }))
  town.meshes.forEach((m, i) => { for (let t = 0; t < roomed[i].length; t++) if (roomed[i][t] < 0) made[i].index.push(m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]) })
  const xa = await createXAtlas()
  // each room's picture and its triangles as the page rasters them: (uv, position, normal) a corner
  const pictures: { name: string; width: number; height: number; lamps: [number, number]; raster: Float32Array; used: number; charts: number; covers: Record<string, number> }[] = []
  for (let r = 0; r < rooms.length; r++) {
    const atlas = xa.createAtlas()
    // of each mesh, this room's triangles' vertices numbered afresh for xatlas
    const subs: { i: number; sub: number[]; triangles: number }[] = []
    town.meshes.forEach((m, i) => {
      const sub: number[] = [], local = new Map<number, number>(), subIndex: number[] = []
      for (let t = 0; t < roomed[i].length; t++) if (roomed[i][t] === r) for (let k = 0; k < 3; k++) {
        const v = m.index[t * 3 + k]
        if (!local.has(v)) { local.set(v, sub.length); sub.push(v) }
        subIndex.push(local.get(v)!)
      }
      if (!subIndex.length) return
      const gather = (from: Float32Array, by: number) => { const out = new Float32Array(sub.length * 3); sub.forEach((v, j) => { for (let k = 0; k < 3; k++) out[j * 3 + k] = from[v * 3 + k] * by }); return out }
      const e = atlas.addMesh({ positions: gather(m.inputs.position, scale(m.mesh)), normals: gather(m.inputs.normal, 1), indices: Uint32Array.from(subIndex) })
      if (e !== xa.AddMeshError.Success) throw new Error(`world3d's light bake: xatlas would not take ${rooms[r].name}'s triangles of the mesh ${m.name}: ${xa.addMeshErrorString(e)}`)
      subs.push({ i, sub, triangles: subIndex.length / 3 })
    })
    const first = lamps.findIndex(l => l.room === r), count = lamps.filter(l => l.room === r).length
    if (!subs.length) { atlas.destroy(); pictures.push({ name: rooms[r].name, width: 0, height: 0, lamps: [Math.max(first, 0), count], raster: new Float32Array(0), used: 0, charts: 0, covers: {} }); continue }
    atlas.generate({ maxCost: s.charts.maxCost }, { texelsPerUnit: s.texels, padding: s.padding, bilinear: true, resolution: 0, bruteForce: s.pack.bruteForce })
    if (atlas.atlasCount !== 1) throw new Error(`world3d's light bake: xatlas made ${atlas.atlasCount} pictures of ${rooms[r].name}, and a room has one`)
    const W = atlas.width, H = atlas.height
    // a picture coordinate is written in 16 bits, which hold half a texel of a picture up to 32,768 a side
    if (W > 32768 || H > 32768) throw new Error(`world3d's light bake: ${rooms[r].name}'s picture is ${W}x${H}, and a picture is at most 32768 a side; lower its texels`)
    const used = atlas.getUtilization(0), charts = atlas.chartCount
    // the texels each mesh's triangles cover in the picture
    const covers: Record<string, number> = {}
    const raster: number[] = []
    subs.forEach(({ i, sub }, k) => {
      const m = town.meshes[i], q = made[i]
      const got = atlas.getMesh(k)
      const base = m.count + q.xref.length
      got.vertices.forEach(v => { q.xref.push(sub[v.xref]); q.uv.push(v.uv[0] / W, v.uv[1] / H); q.room.push(r) })
      let area = 0
      for (let t = 0; t < got.indices.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map(k => got.vertices[got.indices[t + k]].uv)
        area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
      }
      covers[m.name] = area
      for (const v of got.indices) {
        q.index.push(base + v)
        const g = sub[got.vertices[v].xref], P = m.inputs.position, N = m.inputs.normal
        raster.push(got.vertices[v].uv[0] / W, got.vertices[v].uv[1] / H, P[g * 3], P[g * 3 + 1], P[g * 3 + 2], N[g * 3], N[g * 3 + 1], N[g * 3 + 2])
      }
    })
    atlas.destroy()
    pictures.push({ name: rooms[r].name, width: W, height: H, lamps: [Math.max(first, 0), count], raster: Float32Array.from(raster), used, charts, covers })
    say(`${rooms[r].name}: ${W}x${H}, ${count} lamps, ${charts} charts, ${subs.map(q => `${town.meshes[q.i].name} ${q.triangles}`).join(', ')} triangles`)
  }

  // every triangle of the place in one BVH, so every wall shadows every lamp
  let total = 0
  for (const m of town.meshes) total += m.index.length
  const position: number[] = []
  const indices = new Uint32Array(total)
  {
    let base = 0, at = 0
    for (const m of town.meshes) {
      for (let k = 0; k < m.count * 3; k++) position.push(m.inputs.position[k])
      for (let k = 0; k < m.index.length; k++) indices[at++] = base + m.index[k]
      base += m.count
    }
  }
  const positions = Float32Array.from(position)
  const bvh = build(positions, indices)
  say(`BVH of ${indices.length / 3} triangles, ${bvh.nodes.length / NODE} nodes`)
  const count = indices.length / 3
  const tris = new Float32Array(count * 12)
  for (let i = 0; i < count; i++) {
    const t = bvh.order[i]
    for (let v = 0; v < 3; v++) {
      const at = indices[t * 3 + v]
      tris.set([positions[at * 3], positions[at * 3 + 1], positions[at * 3 + 2], 0], i * 12 + v * 4)
    }
  }

  const lampData = new Float32Array(Math.max(lamps.length, 1) * 12)
  lamps.forEach((l, i) => lampData.set([...l.at, l.distance, ...l.colour, l.decay, 0, l.near, 0, 0], i * 12))
  const TW = 3 * 1024, NW = 2 * 2048
  const parts: Record<string, { width: number; height: number; data: Float32Array }> = {
    nodes: rows(bvh.nodes, bvh.nodes.length / 4, NW),
    tris: rows(tris, count * 3, TW),
    lamps: { width: lamps.length * 3 || 3, height: 1, data: lampData },
  }
  const input = {
    settings: s,
    rooms: pictures.map(p => ({ width: p.width, height: p.height, raster: p.raster.length / 8, lamps: p.lamps })),
    parts: Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, [p.width, p.height]])),
  }
  const inBin = Buffer.concat([...Object.values(parts).map(p => Buffer.from(p.data.buffer, p.data.byteOffset, p.data.byteLength)), ...pictures.map(p => Buffer.from(p.raster.buffer))])

  // the page, run in a headless Chrome on the GPU, served by core's Vite
  const out = await run(input, inBin, say)
  const f = (k: string) => { if (!out[k]) throw new Error(`world3d's light bake: the page posted no ${k}`); return new Float32Array(out[k].buffer, out[k].byteOffset, out[k].byteLength / 4) }

  // the files: an earlier bake's pictures gone first
  const earlier = new RegExp(`^${name.replace(/[.]/g, '\\.')}\\.lightmap\\.\\d+(\\.(light|occlusion))?\\.bin$`)
  for (const file of fs.readdirSync(into)) if (earlier.test(file)) fs.rmSync(path.join(into, file))
  const write = (file: string, bytes: ArrayBufferView) => { const z = zstd(bytes, s.zstd); fs.writeFileSync(path.join(into, file), z); return z.byteLength }
  const MB = (n: number) => `${(n / 1e6).toFixed(2)} MB`
  let pictured = 0
  const index: { name: string; width: number; height: number; lamps: number; picture?: string }[] = []
  // every picture the size of the largest room's
  const width = Math.max(1, ...pictures.map(p => p.width)), height = Math.max(1, ...pictures.map(p => p.height))
  pictures.forEach((p, r) => {
    if (!p.width) { index.push({ name: p.name, width: 0, height: 0, lamps: p.lamps[1] }); return }
    const W = p.width, H = p.height, lit = p.lamps[1] > 0
    // each texel its light (rgb) and its ambient occlusion, where a triangle covers it, dilated over the rest
    const direct = f(`room.${r}.direct`), ao = f(`room.${r}.ao`), cover = f(`room.${r}.cover`)
    const values = new Float32Array(W * H * 4), full = new Uint8Array(W * H)
    for (let i = 0; i < W * H; i++) {
      if (cover[i * 4 + 3] <= 0) continue
      full[i] = 1
      values.set([direct[i * 4], direct[i * 4 + 1], direct[i * 4 + 2], ao[i * 4 + 3]], i * 4)
    }
    dilate(values, full, W, H, 4, s.padding + 2)
    const entry: (typeof index)[number] = { name: p.name, width: W, height: H, lamps: p.lamps[1], picture: `${name}.lightmap.${r}.bin` }
    const bytes = write(entry.picture!, picture(values, W, H, width, height))
    pictured += bytes
    index.push(entry)
    const shares = Object.entries(p.covers).map(([m, a]) => `${m} ${((a / (W * H)) * 100).toFixed(0)}%`).join(', ')
    say(`${p.name}: ${W}x${H} (${((W * H) / 1e6).toFixed(2)} M texels), ${(p.used * 100).toFixed(1)}% used, ${p.charts} charts; the triangles cover ${shares}; ${lit ? '' : 'no lamps, '}${MB(bytes)}`)
  })
  const bin: Buffer[] = []
  const at: Record<string, [number, number]> = {}
  let offset = 0
  const put = (key: string, a: ArrayBufferView) => {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength)
    const pad = (4 - (offset % 4)) % 4
    if (pad) { bin.push(Buffer.alloc(pad)); offset += pad }
    at[key] = [offset, b.byteLength]
    bin.push(b)
    offset += b.byteLength
  }
  for (const q of made) {
    put(`${q.m.name}.xref`, Uint32Array.from(q.xref)); put(`${q.m.name}.index`, Uint32Array.from(q.index))
    put(`${q.m.name}.uv`, Uint16Array.from(q.uv, u => Math.round(u * 65535))); put(`${q.m.name}.room`, Uint8Array.from(q.room))
  }
  if (rooms.length > 255) throw new Error(`world3d's light bake: the place has ${rooms.length} rooms, and a vertex's room is a byte`)
  const json = { version: 3, width, height, meshes: made.map(q => ({ name: q.m.name, count: q.m.count + q.xref.length })), rooms: index, parts: at }
  fs.writeFileSync(path.join(into, `${name}.lightmap.json`), JSON.stringify(json))
  const side = write(`${name}.lightmap.bin`, Buffer.concat(bin))
  say(`wrote ${name}.lightmap.json, the side file ${MB(side)} and ${index.filter(p => p.picture).length} rooms' pictures ${MB(pictured)}, ${MB(side + pictured)} in all`)
}

// The bake page in a headless Chrome on the GPU: it is handed the input at `/__lightbake/in.json` and `.bin`, posts
// each result to `/__lightbake/out/<part>`, its progress to `/__lightbake/log` and a throw to `/__lightbake/error`, and
// `/__lightbake/done` once all is posted.
async function run(input: unknown, inBin: Buffer, say: (...a: unknown[]) => void): Promise<Record<string, Buffer>> {
  const { createServer } = await import('vite')
  const config = (await import(path.join(root, 'vite.config.ts'))).default
  const out: Record<string, Buffer> = {}
  let finish!: () => void, fail!: (e: Error) => void
  const done = new Promise<void>((a, b) => { finish = a; fail = b })
  const body = (req: IncomingMessage) => new Promise<Buffer>(a => { const c: Buffer[] = []; req.on('data', d => c.push(d)); req.on('end', () => a(Buffer.concat(c))) })
  const vite = await createServer({
    ...config, configFile: false, root, logLevel: 'error',
    server: { port: 0, strictPort: false, hmr: false },
    plugins: [...(config.plugins ?? []), {
      name: 'lightbake',
      configureServer(server: { middlewares: { use: (f: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void } }) {
        server.middlewares.use(async (req, res, next) => {
          const url = req.url ?? ''
          if (!url.startsWith('/__lightbake/')) return next()
          const what = url.slice('/__lightbake/'.length)
          if (what === 'in.json') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(input)) }
          if (what === 'in.bin') { res.setHeader('content-type', 'application/octet-stream'); return res.end(inBin) }
          const got = await body(req)
          if (what.startsWith('out/')) out[decodeURIComponent(what.slice(4))] = got
          else if (what === 'log') say(got.toString())
          else if (what === 'error') fail(new Error(`world3d's light bake page: ${got.toString()}`))
          else if (what === 'done') finish()
          res.end('ok')
        })
      },
    }],
  })
  await vite.listen()
  const port = (vite.httpServer!.address() as AddressInfo).port
  const chrome = spawn(CHROME, [
    '--headless=new', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'lightbake-chrome-'))}`,
    '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-watchdog',
    '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
    `http://localhost:${port}/plugins/world3d/world3d.lightbake.html`,
  ], { stdio: 'ignore' })
  const kill = () => chrome.kill()
  process.on('exit', kill)
  try { await done }
  finally { kill(); await vite.close() }
  return out
}
