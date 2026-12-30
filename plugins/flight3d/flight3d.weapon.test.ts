// flight3d's weapons: games/flight's bomb, rocket and missile, let go of by a plane in level flight over flat ground, flown
// to their burst; the rocket's motor as particle3d is handed it; and each one's burst played once on the page.
import { expect, test } from 'vitest'
import * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row, W } from '#engine/engine.ts'
import scene from '#games/flight/hills.scene.json' with { type: 'json' }
import { sources } from './flight3d.particle3d.ts'
import { flight3d } from './flight3d.plugin.ts'
import { rotate, type Flight } from './flight3d.sim.ts'
import { live, type Sky } from './flight3d.radar.ts'
import { release, stepWeapon, type Weapon } from './flight3d.weapon.ts'
import type { Heard } from './flight3d.radar.ts'

const DT = 1 / 60
const f = { ...scene.world.flight3d, mods: {}, navball: false } as unknown as Flight
const letGo = (type: string, over: Partial<Weapon> = {}): Weapon => ({ type, pos: [0, 700, 0], rot: [0, 0, 0, 1], vel: [0, 0, -550], age: 0, burst: '', target: null, by: null, radar: null, seeker: null, rwr: null, route: [], ...over })
// the sky over flat ground, dice that always fall the same
const sky = (things: Row[] = [], flight = f): Sky => ({ f: flight, height: () => 0, things, die: () => 0.5 })
const speed = (p: Weapon) => Math.hypot(...p.vel)
// a plane or a weapon flown straight on for a step
const on = (row: Row) => { row.data.pos = row.data.pos.map((v: number, i: number) => v + row.data.vel[i] * DT) }
const flown = (p: Weapon, seconds: number) => { for (let i = 0; i < Math.round(seconds / DT) && !p.burst; i++) stepWeapon(p, sky(), DT); return p }

test('a bomb falls ahead of where it was let go, its nose along its path, and bursts on the ground', () => {
  const p = flown(letGo('bomb'), 5)
  expect(p.pos[1]).toBeLessThan(600)
  expect(p.pos[2]).toBeLessThan(-2000)
  const nose = rotate(p.rot, [0, 0, -1]), way = p.vel.map(v => v / speed(p))
  nose.forEach((v, i) => expect(v).toBeCloseTo(way[i], 2))
  flown(p, 30)
  expect(p.burst).toBe('ground')
  expect(p.pos[1]).toBe(0)
})

test('a rocket goes straight the way it points to its top speed, then coasts slower and falls, and bursts in the air at the end of its life', () => {
  const { speed: top, boost, life } = f.weapons!.types.rocket.flight
  const p = flown(letGo('rocket', { pos: [0, 5000, 0] }), boost)
  expect(speed(p)).toBeCloseTo(top, 0)
  expect(p.pos[1]).toBeCloseTo(5000, 6)
  flown(p, 2)
  expect(speed(p)).toBeLessThan(top)
  expect(p.pos[1]).toBeLessThan(5000)
  flown(p, life)
  expect(p.burst).toBe('air')
})

test('a missile takes the first plane its beam touches and turns after it, and flies on straight once that plane is out of its beam', () => {
  const plane = { id: 3, kind: 'plane', data: { type: 'fa18c', pos: [400, 3000, -4000], rot: [0, 0, 0, 1], vel: [0, 0, -250], crashed: false, broken: [] } } as unknown as Row
  const fly = (p: Weapon, seconds: number) => { for (let i = 0; i < Math.round(seconds / DT) && !p.burst; i++) { plane.data.pos[2] += plane.data.vel[2] * DT; stepWeapon(p, sky([plane]), DT) } return p }
  const p = fly(letGo('missile', { pos: [0, 3000, 0] }), 1)
  expect(p.target).toBe(3)
  expect(p.vel[0]).toBeGreaterThan(20)
  const lost = structuredClone(p)
  fly(p, 15)
  expect(p.burst).toBe('air')
  expect(Math.hypot(...p.pos.map((v, i) => v - plane.data.pos[i]))).toBeLessThan(60)
  plane.data.pos = [8000, 3000, -1000]
  fly(lost, 1)
  expect(live(f, lost.radar!)).toEqual([])
  const way = lost.vel[0] / lost.vel[2]
  fly(lost, 1)
  expect(lost.vel[0] / lost.vel[2]).toBeCloseTo(way, 2)
})

test('a missile let go on a lock turns to that plane though it starts outside its own beam, and its own radar takes it from there', () => {
  // each flies straight away from where the missile is let go
  const plane = (id: number, x: number, z: number) => ({ id, kind: 'plane', data: { type: 'fa18c', pos: [x, 3000, z], rot: [0, 0, 0, 1], vel: [x / 32, 0, z / 32], crashed: false, broken: [] } }) as unknown as Row
  const ahead = plane(3, 0, -4000), aside = plane(4, 4000, -4000), rows: Row[] = []
  const w = { world: { flight3d: f }, all: () => [], spawn: (kind: string, data: Weapon) => { const row = { id: 9, kind, data: { ...letGo('missile'), ...data } } as unknown as Row; rows.push(row); return row } } as unknown as W
  const from = { id: 1, kind: 'plane', data: { type: 'fa18c', pos: [0, 3000, 0], rot: [0, 0, 0, 1], vel: [0, 0, -300], crashed: false, broken: [] } } as unknown as Row
  const p = release(w, from, 'missile', { lock: { id: 4, pos: [4000, 3000, -4000], vel: [125, 0, -125], age: 0, size: 1 } })!.data as Weapon
  for (let i = 0; i < 15 / DT && !p.burst; i++) { on(ahead); on(aside); stepWeapon(p, sky([ahead, aside]), DT) }
  expect(p.target).toBe(4)
  expect(p.burst).toBe('air')
  expect(Math.hypot(...p.pos.map((v, i) => v - aside.data.pos[i]))).toBeLessThan(60)
})

test('a missile whose radar is given other numbers, all the way round, five looks a second and no end to its reach, comes round onto a plane behind it', () => {
  const superb = { covers: 360, sweep: 'spin', seconds: 0.2 / 3, cone: 60, rows: 3, sight: 100, reach: null, notch: 30, kind: 'missile' }
  const g = { ...f, radars: { ...f.radars, missile: superb } } as unknown as Flight
  // each flies straight away from the missile
  const plane = (x: number, y: number, z: number, vel: number[]) => ({ id: 3, kind: 'plane', data: { type: 'fa18c', pos: [x, y, z], rot: [0, 0, 0, 1], vel, crashed: false, broken: [] } }) as unknown as Row
  const looked = (flight: Flight, row: Row) => { const p = letGo('missile', { pos: [0, 90_000, 0] }); for (let i = 0; i < 0.25 / DT; i++) stepWeapon(p, sky([row], flight), DT); return p.target }
  // before, behind, either side, over and under, 80 km off
  for (const [x, y, z] of [[0, 0, -8e4], [0, 0, 8e4], [8e4, 0, 0], [-8e4, 0, 0], [0, 8e4, 0], [0, -8e4, 0]]) expect(looked(g, plane(x, 90_000 + y, z, [x / 320, y / 320, z / 320]))).toBe(3)
  expect(looked(f, plane(0, 90_000, 8e4, [0, 0, 250]))).toBe(null)
  const behind = plane(0, 3000, 6000, [0, 0, 60]), p = letGo('missile', { pos: [0, 3000, 0] })
  for (let i = 0; i < 20 / DT && !p.burst; i++) { on(behind); stepWeapon(p, sky([behind], g), DT) }
  expect(p.age).toBe(0)
  expect(Math.hypot(...p.pos.map((v, i) => v - behind.data.pos[i]))).toBeLessThan(60)
})

test('on the page a rocket is drawn as it flies with its motor lit until it is out, and its burst is played once', () => {
  const rocket = { id: 7, kind: 'weapon', data: letGo('rocket') } as unknown as Row, thrown: string[] = []
  const wire = { n: 1, rows: [rocket], scene: { world: { flight3d: f }, plugins: ['flight3d'] } }
  const plugins = {
    wire, loader: {}, render3d: { THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }, item3d: { ready: () => true, mesh: () => new THREE.Object3D() },
    particle3d: { emit: (name: string) => { thrown.push(name) } },
  } as unknown as Plugins
  const me = flight3d(), there = plugins.render3d.scene.children
  me.afterTick(plugins)
  expect(there[0].position.toArray()).toEqual([0, 700, 0])
  expect(sources(plugins)).toMatchObject([{ on: 'motor', effect: 'flight3d/motor', drivers: { throttle: 1 } }])
  rocket.data.age = 2
  expect(sources(plugins)[0].drivers.throttle).toBe(0)
  rocket.data.burst = 'ground'
  me.afterTick(plugins)
  me.afterTick(plugins)
  expect(thrown).toEqual(['flight3d/ground explosion'])
  expect(there).toHaveLength(0)
  expect(sources(plugins)).toEqual([])
})

// A Hornet flying straight away from where a missile is let go, in afterburner.
const hornet = () => ({ id: 3, kind: 'plane', data: { type: 'fa18c', pos: [0, 3000, -3000], rot: [0, 0, 0, 1], vel: [0, 0, -250], throttle: 1, crashed: false, broken: [], rwr: { type: 'rwr', heard: [] as Heard[] } } }) as unknown as Row
// What a plane lets go of behind it: a weapon's row where the plane is, moving as it does.
const dropped = (type: string, from: Row, id: number) => ({ id, kind: 'weapon', data: letGo(type, { pos: [...from.data.pos], vel: [...from.data.vel], by: from.id }) }) as unknown as Row
// A missile and all that is in the sky flown on, each thing straight and each weapon by its own step, until the missile bursts.
const chased = (p: Weapon, things: Row[], seconds: number, flight = f) => {
  for (let i = 0; i < seconds / DT && !p.burst; i++) {
    for (const row of things) if (row.kind === 'weapon') stepWeapon(row.data as Weapon, sky([], flight), DT, row.id); else on(row)
    stepWeapon(p, sky(things, flight), DT, 9)
  }
}

test('a heat missile goes after a plane by its heat, and a flare the plane lets go takes it', () => {
  const plane = hornet(), hit = letGo('sidewinder', { pos: [0, 3000, 0] })
  chased(hit, [plane], 12)
  expect(hit.target).toBe(3)
  expect(plane.data.broken).toHaveLength(f.weapons!.breaks)

  const spared = hornet(), fooled = letGo('sidewinder', { pos: [0, 3000, 0] })
  chased(fooled, [spared], 1)
  expect(fooled.target).toBe(3)
  const flare = dropped('flare', spared, 4)
  chased(fooled, [spared, flare], 12)
  expect(fooled.target).toBe(4)
  expect(spared.data.broken).toEqual([])
})

test('a radar missile goes after chaff let go beside its plane, bigger than the plane, and the plane is not hit', () => {
  const plane = hornet(), p = letGo('missile', { pos: [0, 3000, 0] })
  chased(p, [plane], 1)
  expect(p.target).toBe(3)
  const chaff = dropped('chaff', plane, 4)
  chased(p, [plane, chaff], 12)
  expect(p.target).toBe(4)
  expect(plane.data.broken).toEqual([])
})

test('a missile let go on a route flies through its points with its radar off, unheard, and its radar comes on after the last', () => {
  const types = f.weapons!.types, routed = { ...f, weapons: { ...f.weapons!, types: { ...types, missile: { ...types.missile, arrive: 300 } } } } as Flight
  // a Hornet coming the other way, beyond the last point
  const plane = { ...hornet(), data: { ...hornet().data, pos: [2000, 3000, -16000], rot: [0, 1, 0, 0], vel: [0, 0, 250] } } as unknown as Row
  const p = letGo('missile', { pos: [0, 3000, 0], route: [[1500, 3000, -4000], [2000, 3000, -8000]] })
  let nearest = Infinity
  for (let i = 0; i < 10 / DT && p.route.length; i++) {
    on(plane)
    stepWeapon(p, sky([plane], routed), DT, 9)
    nearest = Math.min(nearest, Math.hypot(p.pos[0] - 1500, p.pos[2] + 4000))
  }
  expect(p.route).toEqual([])
  expect(nearest).toBeLessThan(300)
  expect(plane.data.rwr.heard).toEqual([])
  chased(p, [plane], 12, routed)
  expect(plane.data.rwr.heard).toHaveLength(1)
  expect(plane.data.broken).toHaveLength(f.weapons!.breaks)
})

test('a cruise missile flies its route and bursts at the last point', () => {
  const p = letGo('cruise', { pos: [0, 700, 0], route: [[2000, 400, -3000], [2000, 200, -7000]] })
  chased(p, [], 30)
  expect(p.burst).toBe('air')
  expect(Math.hypot(p.pos[0] - 2000, p.pos[1] - 200, p.pos[2] + 7000)).toBeLessThan(f.weapons!.types.cruise.near!)
})
