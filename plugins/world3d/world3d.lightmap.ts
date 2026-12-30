// A place's light maps on the page: what world3d's light bake wrote (`world3d.lightbake.ts`, The files: the index
// `<place>.lightmap.json`, the side file `<place>.lightmap.bin`, and each room n's picture `<place>.lightmap.<n>.bin`)
// read, and the rooms world3d draws drawn by their own light maps.
//
//   unpacker()               `unpack(bytes)`, a file the bake compressed (zstd) unpacked in a worker
//                            (`world3d.lightmap.worker.ts`), and `dispose()`
//   read(file, bytes)        the index and the unpacked side file as typed arrays, a part the index names and the side
//                            file has not throwing; an index of any version but 3 throwing, to bake the place again
//   versioned(file)          that throw alone, before the side file is unpacked
//   split(town, lightmap)     each mesh of the unpacked glb made as the bake split them: the glb's own vertices, then those
//                            xatlas made for the rooms, each a vertex of the glb's (`xref`), with that vertex's inputs,
//                            joints, weights and morph targets; its triangles the bake's. A
//                            mesh the glb has not, or one whose count is not the bake's, throws, naming it.
//                            `split(town, lightmap, piece)` and `attributes(…, piece)`, in a place in pieces: the glb of
//                            that number, whose meshes the index names `<piece>.<mesh>`.
//   attributes(T, town, lightmap)  every vertex's `lightmapUv` (its coordinate in its room's picture, scaled into the
//                            corner of the index's `width` × `height` its room's picture takes, 16 bits normalised) and
//                            `lightmapRoom` (its room's number, -1 for the glb's own vertices), in `assemble`'s order
//   lightmaps(T, kept, width, height)  the rooms' pictures held on the GPU, `kept` of them at once, each a layer of one
//                            texture of `width` × `height` (the index's):
//     surface                the splice of the place's own materials
//     want(rooms)            the rooms drawn this frame, the camera's first: each not held given a layer while one is
//                            free, or else the layer of the room held longest undrawn that is not wanted this frame; a
//                            room no layer is left for is not held. It hands back the rooms given a layer, whose pictures
//                            are to be fetched. A room held is never fetched again while it is held.
//     show(room, picture, w, h)  room `room`'s picture, unpacked, laid in its layer, its own texels `w` × `h`: from then
//                            on its surfaces are drawn by it. A room let go before its picture lands is passed over.
//     shown()                the rooms whose pictures are on the GPU
//     dispose()
//
// A pixel of a room whose picture is on the GPU takes no light of the room's own lamps (lights3d's `lights3dLightmap`,
// set to the room), adds the picture's light, less what the things that move stop of those lamps' (`lights3dStopped`), as
// a lamp's (`light × BRDF_Lambert(its colour)`) and has its light from
// round about darkened by the picture's ambient occlusion. A room not held, or whose picture has not landed, and
// everything that moves, draws as it does with no light map, the room's lamps lighting it. Nothing else in the scene
// reads any of it.
import type * as THREE from 'three'
import type { Unpacked } from '#plugins/supershader3d/supershader3d.glb.ts'
import type { Splice } from '#plugins/render3d/render3d.plugin.ts'

export type LightmapFile = {
  version: number
  // every room's picture's size, the largest room's
  width: number
  height: number
  meshes: { name: string; count: number }[]
  rooms: { name: string; width: number; height: number; lamps: number; picture?: string }[]
  parts: Record<string, [number, number]>
}

export function unpacker() {
  const worker = new Worker(new URL('./world3d.lightmap.worker.ts', import.meta.url), { type: 'module' })
  const asked = new Map<number, { done: (b: ArrayBuffer) => void; fail: (e: Error) => void }>()
  let next = 0
  worker.addEventListener('message', e => {
    const a = (e as MessageEvent).data as { id: number; bytes?: ArrayBuffer; error?: string }
    const q = asked.get(a.id)
    if (!q) return
    asked.delete(a.id)
    if (a.error !== undefined) q.fail(new Error(`world3d: a light map would not unpack: ${a.error}; bake the place again`))
    else q.done(a.bytes!)
  })
  worker.addEventListener('error', e => { throw new Error(`world3d's light-map worker failed: ${(e as ErrorEvent).message}`) })
  const unpack = (bytes: ArrayBuffer | Uint8Array) => new Promise<ArrayBuffer>((done, fail) => {
    const id = next++
    asked.set(id, { done, fail })
    // the worker is handed a copy of its own, so the loader's copy stays whole
    const own = bytes instanceof Uint8Array ? bytes.slice().buffer : bytes.slice(0)
    worker.postMessage({ id, bytes: own }, [own])
  })
  return { unpack, dispose: () => worker.terminate() }
}

// the index, if it is of version 3, else a throw to bake the place again
export function versioned(file: LightmapFile) {
  if (file.version !== 3) throw new Error(`world3d: the light maps were baked as version ${file.version ?? 'none'}, and the page reads version 3; bake the place again`)
  return file
}

export function read(file: LightmapFile, bytes: Uint8Array) {
  versioned(file)
  const part = <T>(name: string, A: { new (b: ArrayBuffer): T }): T => {
    const p = file.parts[name]
    if (!p) throw new Error(`world3d: the light maps have no part ${name}; bake the place again`)
    if (p[0] + p[1] > bytes.byteLength) throw new Error(`world3d: the light maps' part ${name} runs past its bin; bake the place again`)
    return new A(bytes.buffer.slice(bytes.byteOffset + p[0], bytes.byteOffset + p[0] + p[1]) as ArrayBuffer)
  }
  return { file, part }
}
export type Read = ReturnType<typeof read>

// a mesh's name in the index: its own, or in a place in pieces its glb's number, a dot and its own
export const meshKey = (mesh: string, piece?: number) => (piece === undefined ? mesh : `${piece}.${mesh}`)

export function split(town: Unpacked, lightmap: Read, piece?: number) {
  const here = lightmap.file.meshes.filter(m => piece === undefined || m.name.startsWith(meshKey('', piece)))
  for (const m of here) if (!town.meshes.some(x => meshKey(x.name, piece) === m.name)) throw new Error(`world3d: the light maps light the mesh ${m.name}, which the glb has not; bake the place again`)
  for (const mesh of town.meshes) {
    const key = meshKey(mesh.name, piece)
    const b = here.find(x => x.name === key)
    if (!b) throw new Error(`world3d: the glb's mesh ${key} has no light map; bake the place again`)
    const xref = lightmap.part(`${key}.xref`, Uint32Array)
    if (mesh.count + xref.length !== b.count) throw new Error(`world3d: the light maps give the mesh ${key} ${b.count} vertices, and the glb's ${mesh.count} and the bake's ${xref.length} are not that; bake the place again`)
    // every array of the mesh's vertices grown to the bake's: each vertex the bake made takes the values of the glb
    // vertex its xref names, so a skinned one keeps its joints and weights (else it is skinned on nothing, to the
    // world's zero) and a morphed one its targets
    const grow = (from: Float32Array) => {
      const width = from.length / mesh.count
      const to = new Float32Array(b.count * width)
      to.set(from)
      for (let v = 0; v < xref.length; v++) for (let k = 0; k < width; k++) to[(mesh.count + v) * width + k] = from[xref[v] * width + k]
      return to
    }
    for (const [input, from] of Object.entries(mesh.inputs)) mesh.inputs[input] = grow(from)
    if (mesh.joints) mesh.joints = grow(mesh.joints)
    if (mesh.weights) mesh.weights = grow(mesh.weights)
    if (mesh.targets) mesh.targets = mesh.targets.map(t => ({ position: grow(t.position), ...(t.normal && { normal: grow(t.normal) }) }))
    mesh.index = lightmap.part(`${key}.index`, Uint32Array)
    mesh.count = b.count
  }
}

// after `split`: each mesh's count is the bake's, the glb's own vertices first
export function attributes(T: typeof THREE, town: Unpacked, lightmap: Read, piece?: number) {
  const total = town.meshes.reduce((n, m) => n + m.count, 0)
  const uv = new Uint16Array(total * 2), room = new Float32Array(total).fill(-1)
  let at = 0
  for (const mesh of town.meshes) {
    const u = lightmap.part(`${meshKey(mesh.name, piece)}.uv`, Uint16Array), r = lightmap.part(`${meshKey(mesh.name, piece)}.room`, Uint8Array)
    const own = mesh.count - r.length
    // each vertex's coordinate scaled into the corner its room's picture takes
    for (let i = 0; i < r.length; i++) {
      const of = lightmap.file.rooms[r[i]]
      uv[(at + own + i) * 2] = Math.round(u[i * 2] * (of.width / lightmap.file.width))
      uv[(at + own + i) * 2 + 1] = Math.round(u[i * 2 + 1] * (of.height / lightmap.file.height))
      room[at + own + i] = r[i]
    }
    at += mesh.count
  }
  return { lightmapUv: new T.BufferAttribute(uv, 2, true), lightmapRoom: new T.BufferAttribute(room, 1) }
}

// Why the light bake leaves `lamp`, a lamp as the effects file writes it, out of the light maps, or undefined for one it
// bakes. The bake warns with it (`world3d.lightbake.ts`), and the page leaves such a lamp lit live (`world3d.plugin.ts`).
export function unbaked(lamp: { spot?: unknown; at?: unknown[]; intensity?: unknown; distance?: unknown; decay?: unknown; flicker?: unknown }): string | undefined {
  if (lamp.spot) return 'a spot lamp, and the bake lights point lamps'
  const k = (['intensity', 'distance', 'decay'] as const).find(k => typeof lamp[k] !== 'number')
  if (k) return `a lamp whose ${k} is ${lamp[k]}, and the bake reads a number`
  if (typeof (lamp.flicker ?? 0) !== 'number') return `a lamp whose flicker is ${lamp.flicker}, and the bake reads a number`
  const at = lamp.at?.find(x => typeof x !== 'number')
  return at === undefined ? undefined : `a lamp whose at has ${at} in it, and the bake reads a number`
}

export function lightmaps(T: typeof THREE, kept: number, width: number, height: number) {
  if (!Number.isInteger(kept) || kept < 1) throw new Error(`world3d: the world file's lightmap kept is ${kept}, and it is the rooms held at once, a whole number of 1 or more`)
  // a layer a room held, four half floats a texel: light rgb, occlusion a
  const pictures = new T.DataArrayTexture(new Uint16Array(width * height * 4 * kept), width, height, kept)
  pictures.format = T.RGBAFormat
  pictures.type = T.HalfFloatType
  pictures.magFilter = pictures.minFilter = T.LinearFilter
  pictures.generateMipmaps = false
  pictures.colorSpace = T.NoColorSpace
  pictures.needsUpdate = true
  // the room each layer draws, -1 none; each room's share of its layer, which its reads are held inside
  const u = {
    uW3Lightmaps: { value: pictures },
    uW3Rooms: { value: new Array<number>(kept).fill(-1) },
    uW3Size: { value: Array.from({ length: kept }, () => new T.Vector2(1, 1)) },
    uW3Texel: { value: new T.Vector2(1 / width, 1 / height) },
  }
  const surface: Splice = {
    uniforms: u,
    vertex: {
      common: 'attribute vec2 lightmapUv;\nattribute float lightmapRoom;\nvarying vec2 vLightmapUv;\nvarying float vLightmapRoom;',
      begin_vertex: 'vLightmapUv = lightmapUv; vLightmapRoom = lightmapRoom;',
    },
    fragment: {
      common: `uniform highp sampler2DArray uW3Lightmaps;
uniform float uW3Rooms[${kept}];
uniform vec2 uW3Size[${kept}];
uniform vec2 uW3Texel;
varying vec2 vLightmapUv;
varying float vLightmapRoom;
// the layer that draws room r, -1 none
int w3LayerOf(float r) {
  if (r < 0.0) return -1;
  for (int i = 0; i < ${kept}; i++) if (abs(uW3Rooms[i] - r) < 0.5) return i;
  return -1;
}`,
      // the room's own lamps left off its surfaces: lights3d passes over a lamp whose light map is this one
      '?lights_fragment_begin': `#ifdef LIGHTS3D_LIGHTMAP
if (w3LayerOf(vLightmapRoom) >= 0) lights3dLightmap = vLightmapRoom;
#endif`,
      lights_fragment_end: `int w3Layer = w3LayerOf(vLightmapRoom);
if (w3Layer >= 0) {
  vec4 w3 = texture(uW3Lightmaps, vec3(clamp(vLightmapUv, 0.5 * uW3Texel, uW3Size[w3Layer] - 0.5 * uW3Texel), float(w3Layer)));
  #ifdef LIGHTS3D_LIGHTMAP
  w3.rgb = max(w3.rgb - lights3dStopped, 0.0);
  #endif
  reflectedLight.directDiffuse += w3.rgb * BRDF_Lambert(material.diffuseColor);
  reflectedLight.indirectDiffuse *= w3.a;
  reflectedLight.indirectSpecular *= w3.a;
}`,
    },
  }
  // each room held: its layer, and the frame it was last wanted
  const held = new Map<number, { layer: number; last: number }>()
  let frame = 0
  const want = (rooms: number[]) => {
    frame++
    const fetch: number[] = []
    // every room wanted this frame first, so none of them is let go for another
    for (const room of rooms) { const h = held.get(room); if (h) h.last = frame }
    for (const room of rooms) {
      if (held.has(room)) continue
      const taken = new Set([...held.values()].map(x => x.layer))
      let layer = -1
      for (let i = 0; i < kept; i++) if (!taken.has(i)) { layer = i; break }
      if (layer < 0) {
        let oldest: number | undefined
        for (const [r, x] of held) if (x.last < frame && (oldest === undefined || x.last < held.get(oldest)!.last)) oldest = r
        if (oldest === undefined) continue
        layer = held.get(oldest)!.layer
        held.delete(oldest)
        u.uW3Rooms.value[layer] = -1
      }
      held.set(room, { layer, last: frame })
      fetch.push(room)
    }
    return fetch
  }
  const show = (room: number, picture: ArrayBuffer, w: number, h: number) => {
    const n = width * height * 4
    if (picture.byteLength !== n * 2) throw new Error(`world3d: the light map of room ${room} is ${picture.byteLength} bytes, and ${width}x${height} half floats four a texel is ${n * 2}; bake the place again`)
    const at = held.get(room)
    if (!at) return
    ;(pictures.image.data as Uint16Array).set(new Uint16Array(picture), at.layer * n)
    pictures.addLayerUpdate(at.layer)
    pictures.needsUpdate = true
    u.uW3Rooms.value[at.layer] = room
    u.uW3Size.value[at.layer].set(w / width, h / height)
  }
  const shown = () => u.uW3Rooms.value.filter(r => r >= 0)
  const dispose = () => { held.clear(); u.uW3Rooms.value.fill(-1); pictures.dispose() }
  return { surface, want, show, shown, dispose }
}
