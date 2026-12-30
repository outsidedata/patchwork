// A world3d scene for world3d's tests, as world3d's scene mod hands it on (`world3d.scenemanager.ts`): the place
// `yard`, every file of its bake written in memory at `at` (the loader's `written`) with no content in it (no people,
// no hair, no usable thing, no room), and the lines world3d gives it. `files` overrides a file's content by its
// part; `binary` gives the parts that are bytes (the glb). A test changes the scene after.
import { written } from '#plugins/loader/loader.sim.ts'
import { AREAS, PARTS, ROOMS, WORLD as WORLD_PART } from './world3d.sim.ts'

export const FILES = [...PARTS, ROOMS, AREAS, WORLD_PART] as const

export const LOOK = { exposure: 1, ambient: { color: '#000000', intensity: 0 }, sky: 1, fog: { color: '#ffffff', density: 0 }, grade: { tint: '#ffffff', saturation: 1, contrast: 1 } }
// the place's world file
export const WORLD = {
  outdoor: LOOK, indoor: LOOK, rooms: { distance: 100, hops: 1 }, lamps: { distance: 100, hops: 1, casters: 0 }, areas: { reach: 1000 }, sunbeam: { reach: 20 },
  sky: {"plugin": "skydome3d", "settings": {"day": 1200, "look": {"dayZenith": "#2a63b8", "nightZenith": "#03050e", "dayHorizon": "#e6d6bd", "nightHorizon": "#0d0e1a", "setZenith": "#47386b", "setHorizon": "#fa7a38", "sunHigh": "#fff4dc", "sunLow": "#ff6b29", "moon": "#8cadff", "ground": "#4a4636", "exposure": 1, "nightOpen": 0.35, "sunIntensity": 2.6, "moonIntensity": 0.88, "hemiDay": 1.1, "hemiNight": 0.12, "stars": 1, "haze": 0.0005, "mist": 0.01, "starSize": 0.15, "twinkle": 0.4, "twinkles": 900, "twinkleSpread": 5, "sunShrink": [0.05, 0.4], "sunEdge": 0.85, "moonEdge": 0.9, "moonSize": 0.0045, "radius": 1800, "overcast": 0.2, "envSun": 0.02, "envMix": 0.05, "envIntensity": 0.25}, "shadow": {"map": 2048, "half": 60, "near": 1, "far": 200, "bias": -0.0003, "normalBias": 0.03}}}, time: {"t": 1167.5, "rate": 0, "doy": 138, "lat": 45, "phase": 0.538}, lights3d: { grid: [16, 9], slices: 24 }, holds: ['lights3d'],
}

const EMPTY: Record<string, unknown> = {
  looks: {},
  clips: { things: [] },
  shapes3d: { kinds: {}, shapes: [] },
  nav: { places: [{ name: 'start', point: { at: [0, 0, 0] }, data: { world3d_playerStart: true } }], ways: [] },
  hollows: [],
  effects: { effects: {}, spawns: [] },
  crowd: { verbs: [], activities: [], landmarks: {}, people: [] },
  hairs: { hairs: [], grows: [] },
  interactions: { things: {} },
  spaces: { things: {} },
  pictures: { pictures: [] },
  decals: {},
  rooms: { rooms: [] },
  areas: { areas: [{ name: 'yard', parent: -1, children: [], last: 0 }] },
  world: WORLD,
}

export function standardScene(at: string, { files = {}, binary = {} }: { files?: Record<string, unknown>; binary?: Record<string, Uint8Array> } = {}) {
  const assets: Record<string, { type: string; url: string; preload: boolean }> = {}
  const content: Record<string, unknown> = {}
  for (const part of FILES) {
    const bytes = binary[part]
    const url = `${at}yard.${part}${bytes || part === 'glb' ? '' : '.json'}`
    assets[`yard.${part}`] = { type: part === 'glb' ? 'binary' : 'json', url, preload: true }
    if (part === 'glb') { if (bytes) written(url, bytes); continue }
    content[`yard.${part}`] = part in files ? files[part] : structuredClone(EMPTY[part])
    written(url, JSON.stringify(content[`yard.${part}`]))
  }
  const world: Record<string, any> = {
    loader: { assets },
    world3d: { place: 'yard', mods: { sky: 'skydome3d' } },
    lights3d: { grid: [16, 9], slices: 24 },
    shapes3d: { mods: { shapes: ['world3d'] } },
    nav3d: { mods: { graphs: ['world3d'] } },
    lod3d: { mods: { hollows: ['world3d'] } },
    shadow3d: {
      map: 4096,
      parts: {
        near: { at: [0, 0], texels: 2048, half: 30, near: 1, far: 200, bias: -0.0003, normalBias: 0.03, blend: 4 },
        far: { at: [2048, 0], texels: 2048, half: 60, near: 1, far: 200, bias: -0.0003, normalBias: 0.03, step: 10, turn: 0.02 },
        room: { at: [1024, 2048], texels: 1024, near: 0, bias: -0.0003, normalBias: 0.03 },
      },
      mods: { sun: 'skydome3d', room: 'world3d', still: ['world3d'] },
    },
  }
  const scene = {
    world,
    plugins: ['loader', 'scenemanager', 'skydome3d', 'particle3d', 'supershader3d', 'world3d', 'shadow3d', 'render3d', 'lights3d'],
    actors: [{ is: 'start' }] as { is: string }[],
  }
  return { scene, world, content, read: (name: string) => content[name] }
}
