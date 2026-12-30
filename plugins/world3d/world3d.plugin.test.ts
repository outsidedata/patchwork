// world3d's browser half on a place of the test's own, the glb of supershader3d's fixture (`supershader3d.glb.fixture.ts`,
// as pro-ng's pack writes one): a solid triangle; a kit quad skinned to a fan's rotor, which its clip `spin` turns once
// in a third of a second; a sign of two morph targets, which its clip `swing` poses; and two course rows. The plugin is
// handed the plugins it draws through, render3d's scene and THREE, supershader3d's looks and materials, the loader's
// glb and particle3d, and ticked as a page ticks it, on a clock the test holds. What it built is read off render3d's
// scene. How the glb is read and assembled is proven beside it (`supershader3d.glb.test.ts`).
import { afterEach, expect, test, vi } from 'vitest'
import * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { prepared } from '#plugins/loader/loader.sim.ts'
import type { Looks } from '#plugins/supershader3d/supershader3d.plugin.ts'
import { assemble, unpack } from '#plugins/supershader3d/supershader3d.glb.ts'
import { LOOKS, ROTOR, glbOf, made as place } from '#plugins/supershader3d/supershader3d.glb.fixture.ts'
import { played, type Clips } from './world3d.place.ts'
import { COURSES, ROWS, world3d } from './world3d.plugin.ts'
import { FILES } from './world3d.fixture.ts'
import { LOOK, standardScene, WORLD } from './world3d.fixture.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'


// ---------------------------------------------------------------- the place's clips

const CLIPS: Clips = {
  things: [
    { thing: 'fan', kind: 'fan', clips: { spin: { about: 'turns', how: 'bones', start: 'on', loop: true, seconds: 1 / 3, animation: 'fan spin' } } },
    { thing: 'sign', kind: 'sign', clips: { swing: { about: 'swings', how: 'poses', start: 'off', loop: false, seconds: 2, poses: [{ time: 0, target: null }, { time: 1, target: 0 }, { time: 2, target: 1 }] } } },
  ],
}
const SPAWNS = [{ effect: 'brazier', at: [1, 2, 3], dir: [0, 1, 0] }]

// ---------------------------------------------------------------- the page

// The scene, one giving every line world3d asks for (`world3d.standard.fixture.ts`), its catalogue's files written in
// memory and read as the loader reads them: the place `yard`, its clips and its effects the test's, the rest empty.
// The glb is handed by the loader's stand-in.
let n = 0
async function sceneOf(clips: Clips = CLIPS, spawns: unknown[] = SPAWNS, files: Record<string, unknown> = {}) {
  const s = standardScene(`/world3d-plugin-test/${++n}/`, { files: { clips, effects: { spawns }, ...files } })
  for (const part of FILES) if (part !== 'glb') await prepared(s.world, `yard.${part}`)
  await prepare({}, [], s.world)
  return s.scene
}

// The page's clock, in milliseconds, which the plugin's mixer goes on by.
let clock = 0
vi.spyOn(performance, 'now').mockImplementation(() => clock)
afterEach(() => { clock = 0 })

type Page = { plugins: Plugins; scene: THREE.Scene; emitted: unknown[][]; asked: string[]; burning: Set<string> }
async function page({ glb = glbOf(place()), clips, spawns }: { glb?: Uint8Array; clips?: Clips; spawns?: unknown[] } = {}): Promise<Page> {
  const wired = await sceneOf(clips, spawns)
  const scene = new THREE.Scene()
  const emitted: unknown[][] = [], asked: string[] = []
  const burning = new Set<string>()
  const materials = { solid: new THREE.MeshBasicMaterial(), relief: new THREE.MeshBasicMaterial() } as Record<string, THREE.Material>
  let looks: Looks | undefined
  const plugins = {
    wire: { scene: wired, rows: [] },
    render3d: { THREE, scene, pass: () => {}, splice: () => {} },
    skydome3d: { light: () => undefined },
    loader: { load: async (name: string) => { asked.push(name); return { bytes: glb } } },
    supershader3d: { looks: () => looks, material: (call: string) => materials[call] },
    // each emitted effect handed back as particle3d hands it, its point and way written as world3d moves it
    particle3d: { has: (e: string) => burning.has(e), lamps: () => [], emit: (...a: unknown[]) => { emitted.push(a); const s = a[2] as { dir?: number[] }; return { name: a[0], at: [...(a[1] as number[])], dir: s.dir && [...s.dir] } } },
    // supershader3d's looks file lands
    land: () => { looks = LOOKS },
  } as unknown as Plugins
  return { plugins, scene, emitted, asked, burning }
}

// a tick of the plugin `ms` milliseconds of the page's clock after the last, the glb's unpacking let finish first
async function tick(me: ReturnType<typeof world3d>, p: Plugins, ms = 0) {
  await new Promise(r => setTimeout(r, 0))
  clock += ms
  me.tick(p)
}

const placeOf = (scene: THREE.Scene) => scene.children.find(o => (o as THREE.Mesh).isMesh) as THREE.SkinnedMesh | undefined

test('the place is built once its glb and supershader3d\'s looks have landed: one skinned mesh in each call\'s material, casting and taking shadows', async () => {
  const { plugins, scene, asked } = await page()
  const me = world3d()
  await tick(me, plugins)
  expect(asked).toEqual(['yard.glb'])
  await tick(me, plugins)
  expect(placeOf(scene)).toBeUndefined()
  plugins.land()
  await tick(me, plugins)
  const mesh = placeOf(scene)!
  expect(mesh.isSkinnedMesh).toBe(true)
  expect(mesh.castShadow && mesh.receiveShadow).toBe(true)
  expect(mesh.material).toEqual([plugins.supershader3d.material('solid'), plugins.supershader3d.material('relief')])
  // built once
  await tick(me, plugins)
  expect(scene.children.filter(o => (o as THREE.Mesh).isMesh)).toEqual([mesh])
})

test('the course table holds each row\'s course feet, the courses past them out of reach, and its walls\' thickness', async () => {
  const { plugins } = await page()
  const me = world3d()
  const table = me.courses(THREE)
  expect([table.image.width, table.image.height]).toEqual([COURSES + 1, ROWS])
  expect(me.courses(THREE)).toBe(table)
  const data = table.image.data as Float32Array
  expect(data[0]).toBe(0)
  plugins.land()
  await tick(me, plugins)
  await tick(me, plugins)
  const width = COURSES + 1
  expect([...data.subarray(0, 4)]).toEqual([0, Math.fround(0.4), Math.fround(0.9), 1e4 + 3])
  expect(data[COURSES]).toBe(Math.fround(1.2))
  expect([...data.subarray(width, width + 3)]).toEqual([0, Math.fround(0.3), 1e4 + 2])
  expect(data[width + COURSES]).toBe(0.5)
  expect(data[2 * width]).toBe(0)
})

test('the fan\'s spin plays from the start and turns once in a third of a second on the page\'s clock, and stops and starts by name', async () => {
  const { plugins, scene } = await page()
  const me = world3d()
  plugins.land()
  await tick(me, plugins)
  await tick(me, plugins)
  const mesh = placeOf(scene)!
  const rotor = mesh.skeleton.bones[1]
  const angle = () => (2 * Math.atan2(rotor.quaternion.y, rotor.quaternion.w) * 180) / Math.PI
  // where the blade's tip, the kit's first corner, is drawn
  const rest = new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute, 3)
  const tip = () => {
    mesh.updateMatrixWorld(true)
    mesh.skeleton.update()
    return mesh.applyBoneTransform(3, rest.clone())
  }
  const turned = (degrees: number) => rest.clone().sub(new THREE.Vector3(...ROTOR)).applyAxisAngle(new THREE.Vector3(0, 1, 0), (degrees * Math.PI) / 180).add(new THREE.Vector3(...ROTOR))
  expect(tip().distanceTo(rest)).toBeLessThan(1e-5)
  await tick(me, plugins, 1000 / 12)
  expect(angle()).toBeCloseTo(90, 3)
  expect(tip().distanceTo(turned(90))).toBeLessThan(1e-5)
  // the solid stays where it was cut
  expect(mesh.applyBoneTransform(0, new THREE.Vector3(0, 0, 0)).length()).toBeLessThan(1e-6)
  await tick(me, plugins, 1000 / 3)
  expect(tip().distanceTo(turned(90))).toBeLessThan(1e-5)
  // stopped, it stands where it is however long the clock goes on; started, it goes on from there
  me.clip('fan', 'spin', false)
  await tick(me, plugins, 100)
  expect(tip().distanceTo(turned(90))).toBeLessThan(1e-5)
  me.clip('fan', 'spin', true)
  me.advance(1 / 12)
  expect(tip().distanceTo(turned(180))).toBeLessThan(1e-5)
})

test('the sign\'s swing waits until started, poses its targets one after the other, and holds its last pose', async () => {
  const { plugins, scene } = await page()
  const me = world3d()
  plugins.land()
  await tick(me, plugins)
  await tick(me, plugins)
  const mesh = placeOf(scene)!
  await tick(me, plugins, 500)
  expect(mesh.morphTargetInfluences).toEqual([0, 0])
  me.clip('sign', 'swing', true)
  me.advance(0.5)
  expect(mesh.morphTargetInfluences![0]).toBeCloseTo(0.5, 6)
  expect(mesh.morphTargetInfluences![1]).toBeCloseTo(0, 6)
  me.advance(1)
  expect(mesh.morphTargetInfluences![0]).toBeCloseTo(0.5, 6)
  expect(mesh.morphTargetInfluences![1]).toBeCloseTo(0.5, 6)
  me.advance(5)
  expect(mesh.morphTargetInfluences![0]).toBeCloseTo(0, 6)
  expect(mesh.morphTargetInfluences![1]).toBeCloseTo(1, 6)
})

test('one clip played in place of the rest and held at a moment stands there however long the clock goes on, until let go', async () => {
  const { plugins, scene } = await page()
  const me = world3d()
  plugins.land()
  await tick(me, plugins)
  await tick(me, plugins)
  const mesh = placeOf(scene)!
  const rotor = mesh.skeleton.bones[1]
  expect(me.clips()).toEqual([{ thing: 'fan', clip: 'spin', start: true, loop: true }, { thing: 'sign', clip: 'swing', start: false, loop: false }])
  me.only('swing')
  me.hold(1)
  // the swing at its first target, the spin stopped and the rotor back at rest
  expect(mesh.morphTargetInfluences![0]).toBeCloseTo(1, 6)
  expect(mesh.morphTargetInfluences![1]).toBeCloseTo(0, 6)
  await tick(me, plugins, 700)
  expect(mesh.morphTargetInfluences![0]).toBeCloseTo(1, 6)
  expect(rotor.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6)
  me.hold()
  me.advance(0.5)
  expect(mesh.morphTargetInfluences![0]).toBeCloseTo(0.5, 6)
  expect(mesh.morphTargetInfluences![1]).toBeCloseTo(0.5, 6)
})

test('a joint posed turns about its axis from rest within its range, the joint it drives turned its ratio as far', async () => {
  const joints = [
    { thing: 'fan', bone: 'rotor', joint: 1, axis: [0, 1, 0], range: [-90, 90] as [number, number] },
    { thing: 'fan', bone: 'blade', joint: 1, axis: [0, 1, 0], range: [-30, 30] as [number, number], couple: { joint: 1, ratio: 0.5 } },
  ]
  const { plugins, scene } = await page({ clips: { ...CLIPS, joints } })
  const me = world3d()
  plugins.land()
  await tick(me, plugins)
  await tick(me, plugins)
  me.only('swing')
  const rotor = placeOf(scene)!.skeleton.bones[1]
  expect(me.joints()).toEqual(joints)
  // the rotor at 60, then its coupled entry (on the same bone, standing after it) at half of it, within its range
  me.pose('fan', 'rotor', 60)
  const angle = () => (2 * Math.atan2(rotor.quaternion.y, rotor.quaternion.w) * 180) / Math.PI
  expect(angle()).toBeCloseTo(30, 4)
  await tick(me, plugins, 200)
  expect(angle()).toBeCloseTo(30, 4)
})

test('the place\'s effects burn for ever once particle3d holds them, emitted once', async () => {
  const { plugins, emitted, burning } = await page()
  const me = world3d()
  await tick(me, plugins)
  expect(emitted).toEqual([])
  burning.add('brazier')
  await tick(me, plugins)
  await tick(me, plugins)
  expect(emitted).toEqual([['brazier', [1, 2, 3], { dir: [0, 1, 0], life: Infinity }]])
})

test('an effect a joint carries goes with it as the clip turns it, its way turned too', async () => {
  // a lamp on the fan's rotor, 1 m out along x from its pivot, shining along x
  const at = [ROTOR[0] + 1, ROTOR[1], ROTOR[2]]
  const { plugins, burning } = await page({ spawns: [{ effect: 'lamp', at, dir: [1, 0, 0], node: 'fan rotor' }] })
  const fx: { at: number[]; dir: number[] }[] = []
  const emit = plugins.particle3d.emit
  plugins.particle3d.emit = ((...a: Parameters<typeof emit>) => { const f = emit(...a); fx.push(f as never); return f }) as typeof emit
  const me = world3d()
  burning.add('lamp')
  plugins.land()
  await tick(me, plugins)
  await tick(me, plugins)
  // at rest, where the spawn says
  expect(fx[0].at.map(v => +v.toFixed(5))).toEqual(at)
  // a quarter of the spin (a twelfth of a second) turns it 90 degrees about y: out along x goes to -z
  await tick(me, plugins, 1000 / 12)
  expect(fx[0].at.map(v => +v.toFixed(5) + 0)).toEqual([ROTOR[0], ROTOR[1], ROTOR[2] - 1])
  expect(fx[0].dir.map(v => +v.toFixed(5) + 0)).toEqual([0, 0, -1])
})

test('close takes the place away and lets go of its geometry, skeleton and course table', async () => {
  const { plugins, scene } = await page()
  const me = world3d()
  const table = me.courses(THREE)
  plugins.land()
  await tick(me, plugins)
  await tick(me, plugins)
  const mesh = placeOf(scene)!
  const let_go: string[] = []
  mesh.geometry.addEventListener('dispose', () => let_go.push('geometry'))
  table.addEventListener('dispose', () => let_go.push('table'))
  me.close(plugins)
  expect(placeOf(scene)).toBeUndefined()
  expect(let_go).toEqual(['geometry', 'table'])
})

test('a place with no moving thing is a plain mesh', async () => {
  const { plugins, scene } = await page({ glb: glbOf(place({ skinned: false })), clips: { things: [] } })
  const me = world3d()
  plugins.land()
  await tick(me, plugins)
  await tick(me, plugins)
  const mesh = placeOf(scene)!
  expect(mesh.isMesh && !mesh.isSkinnedMesh).toBe(true)
})

test('the looks are the world file\'s: a room\'s own in it, else the world\'s indoor, and its outdoor in none; useGlobalSettings lays the indoor in every room', async () => {
  // each look told apart by its ambient intensity: the room's own 0.1, the world's indoor 0.3 and outdoor 0.4
  const as = (intensity: number) => ({ ...LOOK, ambient: { color: '#000000', intensity } })
  const hall = { name: 'hall', shape: 'box', centre: [0, 1.5, 0], size: [6, 3, 4], turn: 0, parent: null, depth: 0, outside: true, connected: [], windows: [], look: as(0.1) }
  const wired = await sceneOf(CLIPS, SPAWNS, { rooms: { rooms: [hall] }, world: { ...WORLD, indoor: as(0.3), outdoor: as(0.4) } })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const plugins = {
    wire: { scene: wired, rows: [] },
    render3d: { THREE, scene, camera, pass: () => {}, splice: () => {} },
    skydome3d: { light: () => undefined, key: () => undefined },
    loader: { load: async () => ({ bytes: glbOf(place()) }) },
    supershader3d: { looks: () => undefined, material: () => undefined },
    particle3d: { has: () => false, emit: () => ({}) },
  } as unknown as Plugins
  const me = world3d()
  me.tick(plugins)
  const laid = (at: number[]) => {
    camera.position.fromArray(at)
    camera.updateMatrixWorld()
    me.afterTick(plugins)
    return (scene.getObjectByName('world3d ambient') as THREE.AmbientLight).intensity
  }
  const inside = [0, 1, 0], outside = [20, 1, 0]
  expect(me.useGlobalSettings()).toBe(false)
  expect([laid(inside), laid(outside)]).toEqual([0.1, 0.4])
  expect(me.useGlobalSettings(true)).toBe(true)
  expect([laid(inside), laid(outside)]).toEqual([0.3, 0.4])
  // the held world's looks read each frame, as the panel writes them
  me.settings()!.indoor.ambient.intensity = 0.7
  expect(laid(inside)).toBe(0.7)
  me.useGlobalSettings(false)
  expect([laid(inside), laid(outside)]).toEqual([0.1, 0.4])
})

test('the lamps are culled by their own hops and distance, apart from the rooms\'', async () => {
  // the hall and the parlour connected, a lamp in each; the rooms drawn one step out, the lamps none
  const box = (name: string, x: number, connected: string[]) => ({ name, shape: 'box', centre: [x, 1.5, 0], size: [6, 3, 4], turn: 0, parent: null, depth: 0, outside: false, connected, windows: [], look: LOOK })
  const spawns = [{ effect: 'lamp', at: [0, 2, 0] }, { effect: 'lamp', at: [6, 2, 0] }]
  const world = { ...WORLD, rooms: { distance: 100, hops: 1 }, lamps: { distance: 100, hops: 0, casters: 0 } }
  const wired = await sceneOf(CLIPS, spawns, { rooms: { rooms: [box('hall', 0, ['parlour']), box('parlour', 6, ['hall'])] }, world })
  const camera = new THREE.PerspectiveCamera()
  const emitted: { lit: boolean }[] = []
  const plugins = {
    wire: { scene: wired, rows: [] },
    render3d: { THREE, scene: new THREE.Scene(), camera, pass: () => {}, splice: () => {} },
    skydome3d: { light: () => undefined, key: () => undefined },
    loader: { load: async () => ({ bytes: glbOf(place()) }) },
    supershader3d: { looks: () => undefined, material: () => undefined },
    particle3d: { has: () => true, lamps: () => [], emit: () => { const fx = { lit: true, cast: true, lightmap: -1 }; emitted.push(fx); return fx } },
  } as unknown as Plugins
  const me = world3d()
  me.tick(plugins)
  const lit = (x: number, w = world) => {
    Object.assign(me.settings()!, w)
    camera.position.set(x, 1, 0)
    camera.updateMatrixWorld()
    me.afterTick(plugins)
    return emitted.map(f => f.lit)
  }
  expect(lit(0)).toEqual([true, false])
  expect(lit(6)).toEqual([false, true])
  // one step out, both shine; the rooms' numbers change nothing of the lamps'
  expect(lit(0, { ...world, lamps: { distance: 100, hops: 1, casters: 0 } })).toEqual([true, true])
  expect(lit(0, { ...world, rooms: { distance: 100, hops: 0 }, lamps: { distance: 100, hops: 1, casters: 0 } })).toEqual([true, true])
  // a room whose box stands past the lamps' distance shines not, however few steps (the parlour's is 3 m off)
  expect(lit(0, { ...world, lamps: { distance: 2, hops: 1, casters: 0 } })).toEqual([true, false])
})

test('lamps() is each spawn whose effect has a lamp, by its index, with its live effect', async () => {
  const spawns = [{ effect: 'lamp', at: [0, 2, 0] }, { effect: 'smoke', at: [1, 2, 0] }, { effect: 'lamp', at: [6, 2, 0] }]
  const wired = await sceneOf(CLIPS, spawns, {})
  const emitted: object[] = []
  const plugins = {
    wire: { scene: wired, rows: [] },
    render3d: { THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), pass: () => {}, splice: () => {} },
    skydome3d: { light: () => undefined, key: () => undefined },
    loader: { load: async () => ({ bytes: glbOf(place()) }) },
    supershader3d: { looks: () => undefined, material: () => undefined },
    particle3d: { has: () => true, lamps: (e: string) => (e === 'lamp' ? [{}] : []), emit: () => { const fx = { lit: true, cast: true, lightmap: -1, drivers: {} }; emitted.push(fx); return fx } },
  } as unknown as Plugins
  const me = world3d()
  expect(me.lamps()).toEqual([])
  me.tick(plugins)
  expect(me.lamps().map(l => [l.effect, l.spawn])).toEqual([['lamp', 0], ['lamp', 2]])
  expect(me.lamps().map(l => l.fx)).toEqual([emitted[0], emitted[2]])
})

test('stirred is where what stands still has changed this frame: everywhere the frame the place is built, round a door\'s moving part where it was and is while it is on its way, nowhere else; and still goes up as it comes to rest', async () => {
  const fan = { kind: 'fan', interaction: 'door', at: [2, 1, 0], reach: 1, start: 'on', states: { on: { clip: 'spin', word: 'Stop' } }, next: { on: 'on' }, clips: { spin: { seconds: 1 / 3 } }, bones: {} }
  const wired = await sceneOf(CLIPS, [], { interactions: { things: { fan } } })
  const held = { state: 'on', t: 0 }
  const scene = new THREE.Scene()
  const plugins = {
    wire: { scene: wired, rows: [{ kind: 'world3d', data: { things: { fan: held } } }] },
    render3d: { THREE, scene, camera: new THREE.PerspectiveCamera(), pass: () => {}, splice: () => {} },
    skydome3d: { light: () => undefined, key: () => undefined },
    loader: { load: async () => ({ bytes: glbOf(place()) }) },
    supershader3d: { looks: () => LOOKS, material: () => new THREE.MeshBasicMaterial() },
    particle3d: { has: () => false, emit: () => ({}) },
  } as unknown as Plugins
  const me = world3d()
  const spheres = () => me.stirred().map((s: THREE.Sphere) => [...s.center.toArray(), s.radius].map(x => +x.toFixed(2)))
  // the glb asked for, then landed and built
  await tick(me, plugins)
  await tick(me, plugins)
  expect(placeOf(scene)).toBeDefined()
  expect(me.stirred().some((s: THREE.Sphere) => s.radius === Infinity)).toBe(true)
  me.tick(plugins)
  expect(me.stirred()).toEqual([])
  const rested = me.still()
  held.t = 0.1
  me.tick(plugins)
  // the rotor turns where it stands, so where it was is where it is
  const [was, is, ...more] = spheres()
  expect([was.slice(0, 3), is, more]).toEqual([ROTOR, was, []])
  expect(was[3]).toBeGreaterThan(0)
  expect(me.still()).toBe(rested)
  me.tick(plugins)
  expect(me.stirred()).toEqual([])
  held.t = 1 / 3
  me.tick(plugins)
  expect(spheres()).toHaveLength(2)
  expect(me.still()).toBe(rested + 1)
})
