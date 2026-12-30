// The autopilot's rig: it flies drones round courses with no game running and prints what happened. From the repo's root:
//   node --experimental-strip-types plugins/drone3d/drone3d.rig.ts <scene.json> [course.json …] [--drone <name>] [--modeling simple|realistic] [--set <key>=<number>] [--trace]
// The scene gives `world.drone3d`: its drones, its modeling, its air and its `autopilot`. With no course named it flies every
// one in `courses/`. With no `--drone` it flies every drone of the scene, and with no `--modeling` both kinds. `--set` changes a
// number of `world.drone3d.autopilot` for this run, `--set correct.place=8`. Nothing stands on a course: a drone hits nothing.
// `--random <n>` flies `n` courses made by chance instead, `random1` to `random<n>`, each the same every time. `drone3d.rig.json`
// says how they are made, `random`: `gates` of them, each `apart` [least, most] metres on from the last, the way turned by up
// to `turn` radians either side and up or down by up to `climb` metres, each of `size`, the drone starting `run` metres before
// the first.
//
// Each line is one drone round one course:
//   gates    how many it flew through, of how many. A closed course is flown one round and on through its first gate again.
//   edge     m, the least room it left between itself and the edge of an opening. Under 0 it hit the gate or missed it.
//   off      m, the farthest it was from the line.
//   time     s, from the start to the last gate; a closed course's is one round, first gate to first gate.
//   planned  s, the time the plan gives the same stretch.
//   top      km/h, its fastest.
// `--trace` prints every tenth of a second of each flight instead: the time, the point of the line, how far off it, the speed
// and the planned speed.
import { readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import type { Row, W } from '#engine/engine.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { begun, piloted, planned, type Course } from './drone3d.autopilot.ts'
import { fly, sticks, thrustOf } from './drone3d.sim.ts'

const args = process.argv.slice(2), flags: Record<string, string[]> = {}, files: string[] = []
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) files.push(args[i])
  else if (args[i] === '--trace') flags.trace = ['']
  else (flags[args[i].slice(2)] ??= []).push(args[++i])
}
const [scenePath, ...named] = files
if (!scenePath) throw new Error('name the scene whose world.drone3d flies: drone3d.rig.ts <scene.json>')
const read = (path: string | URL) => JSON.parse(readFileSync(path, 'utf8'))
const scene = read(scenePath)
// The step: the scene's own, or its manager's, the scene file named as its folder.
const home = dirname(resolve(scenePath))
const DT: number = (scene.prefabs?.engine ?? read(join(home, `${basename(home)}.scene.json`)).prefabs.engine).dt
const folder = new URL('./courses/', import.meta.url)
// A number from 0 to 1 by chance, the same run of them for the same `seed` (mulberry32).
const chance = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
function byChance(seed: number): Course {
  const { gates, apart, turn, climb, run, size } = read(new URL('./drone3d.rig.json', import.meta.url)).random
  const die = chance(seed), round = (v: number) => Math.round(v * 1000) / 1000
  const at: number[][] = [[0, 20, 0]], ways = [0]
  for (let i = 1; i < gates; i++) {
    const way = ways[i - 1] + (2 * die() - 1) * turn, far = apart[0] + die() * (apart[1] - apart[0]), [x, y, z] = at[i - 1]
    ways.push(way)
    at.push([x + Math.sin(way) * far, y + (2 * die() - 1) * climb, z + Math.cos(way) * far])
  }
  // A gate is flown the way that lies between the way in from the gate before it and the way out to the gate after.
  const yaws = at.map((_, i) => (i === 0 ? ways[1] : i === gates - 1 ? ways[i] : Math.atan2(Math.sin(ways[i]) + Math.sin(ways[i + 1]), Math.cos(ways[i]) + Math.cos(ways[i + 1]))))
  return {
    closed: false,
    start: { pos: [at[0][0] - Math.sin(yaws[0]) * run, at[0][1], at[0][2] - Math.cos(yaws[0]) * run].map(round), yaw: round(yaws[0]) },
    gates: at.map((pos, i) => ({ pos: pos.map(round), yaw: round(yaws[i]), size })),
  }
}
const courses: [string, Course][] = flags.random
  ? Array.from({ length: Number(flags.random[0]) }, (_, i) => [`random${i + 1}`, byChance(i + 1)])
  : named.length
  ? named.map(p => [p.split('/').at(-1)!.replace('.json', ''), read(p)])
  : readdirSync(folder).filter(f => f.endsWith('.json')).sort().map(f => [f.replace('.json', ''), read(new URL(f, folder))])

const drone3d = { ...scene.world.drone3d, mods: {} }
if (!drone3d.autopilot) throw new Error(`${scenePath} gives no world.drone3d.autopilot`)
drone3d.autopilot = structuredClone(drone3d.autopilot)
for (const set of flags.set ?? []) {
  const [key, value] = set.split('='), path = key.split('.'), last = path.pop()!
  const into = path.reduce((o, p) => o[p], drone3d.autopilot)
  if (!(last in into)) throw new Error(`world.drone3d.autopilot has no ${key}`)
  into[last] = Number(value)
}

const col = (v: string | number, n: number) => String(v).padStart(n)
if (!flags.trace) console.log(`${'course'.padEnd(12)}${'drone'.padEnd(17)}${'modeling'.padEnd(10)}${col('gates', 7)}${col('edge', 8)}${col('off', 7)}${col('time', 8)}${col('planned', 9)}${col('top', 6)}`)

for (const modeling of flags.modeling ?? ['simple', 'realistic'])
  for (const drone of flags.drone ?? Object.keys(drone3d.drones))
    for (const [name, course] of courses) {
      const world: Record<string, any> = { drone3d: { ...drone3d, modeling } }
      await prepare({} as never, [], world)
      const w = { world, all: () => [], get: () => undefined, find: () => undefined } as unknown as W
      const k = drone3d.drones[drone], half = (course.start.yaw + Math.PI) / 2
      const me = { id: 1, kind: 'player', data: {
        drone, mode: 'acro', pos: [...course.start.pos], rot: [0, Math.sin(half), 0, Math.cos(half)], vel: [0, 0, 0], spin: [0, 0, 0],
        thrust: thrustOf(k, drone3d.gravity, 0), throttle: 0, yaw: 0, pitch: 0, roll: 0, crashed: false, flight: null,
      } } as unknown as Row
      const plan = planned(world, drone, course, DT)
      const n = course.gates.length, most = course.closed ? n + 1 : n
      let kept = begun(w, plan, me.data.pos), at = kept.at, next = 0, flown = 0, edge = Infinity, off = 0, top = 0, t = 0, first = -1, last = -1
      for (; t < 120 && flown < most; t += DT) {
        const was = me.data.pos, hands = piloted(me, w, plan, kept, DT)
        kept = hands.flown
        at = kept.at
        sticks.left(me, w, 0, ...hands.left)
        sticks.right(me, w, 0, ...hands.right)
        fly(me, w, DT)
        const d = me.data, speed = Math.hypot(...d.vel as number[])
        top = Math.max(top, speed)
        const beside = plan.pos[at].map((p, i) => p - d.pos[i]), on = beside.reduce((sum, v, i) => sum + v * plan.way[at][i], 0)
        const away = Math.hypot(...beside.map((v, i) => v - on * plan.way[at][i]))
        if (first >= 0 || !course.closed) off = Math.max(off, away)
        if (flags.trace && Math.round(t / DT) % Math.round(0.1 / DT) === 0)
          console.log(`${name} ${drone} ${modeling} t ${t.toFixed(1)} at ${col(at, 5)} off ${away.toFixed(2)} speed ${speed.toFixed(1)} planned ${plan.speed[at].toFixed(1)} height ${d.pos[1].toFixed(1)} sticks ${[d.throttle, d.yaw, d.pitch, d.roll].map((v: number) => v.toFixed(2)).join(' ')} top ${(2 * (d.rot[0] * d.rot[1] - d.rot[2] * d.rot[3])).toFixed(2)} ${(1 - 2 * (d.rot[0] ** 2 + d.rot[2] ** 2)).toFixed(2)} ${(2 * (d.rot[1] * d.rot[2] + d.rot[0] * d.rot[3])).toFixed(2)}${d.flight ? ` cell ${d.flight.cell.toFixed(2)} V motors ${d.flight.motors.map((m: any) => m.warm.toFixed(0)).join(' ')} °C, ${d.flight.motors.map((m: any) => (m.motor * 100).toFixed(0)).join(' ')}% whole` : ''}`)
        // Through the plane of the gate to fly next, the way it is flown: how much room it left at the nearest edge.
        const gate = course.gates[next], s = Math.sin(gate.yaw), c = Math.cos(gate.yaw)
        const along = (p: number[]) => (p[0] - gate.pos[0]) * s + (p[2] - gate.pos[2]) * c
        const from = along(was), to = along(d.pos)
        if (from < 0 && to >= 0) {
          const [x, y, z] = was.map((v: number, i: number) => v + ((d.pos[i] - v) * from) / (from - to) - gate.pos[i])
          const room = Math.min(gate.size[0] / 2 - Math.abs(x * c - z * s), gate.size[1] / 2 - Math.abs(y)) - k.radius
          // A plane crossed far from its gate is the line coming back past it, never the gate flown.
          if (room > -10) {
            if (flags.trace) console.log(`${name} ${drone} ${modeling} t ${t.toFixed(2)} gate ${next} room ${room.toFixed(2)}, ${(x * c - z * s).toFixed(2)} across and ${y.toFixed(2)} up from its middle`)
            edge = Math.min(edge, room)
            if (room >= 0) flown++
            if (next === 0 && first < 0) first = t
            last = t
            next = (next + 1) % n
            if (!course.closed && next === 0) break
          }
        }
      }
      const from = course.closed ? first : 0
      const stretch = course.closed ? [plan.gates[0], plan.gates[0] + plan.pos.length] : [0, plan.gates[n - 1]]
      let due = 0
      for (let i = stretch[0]; i < stretch[1]; i++) {
        const a = plan.speed[i % plan.pos.length], b = plan.speed[(i + 1) % plan.pos.length]
        due += (2 * plan.step) / Math.max(1e-6, a + b)
      }
      if (!flags.trace) console.log(`${name.padEnd(12)}${drone.padEnd(17)}${modeling.padEnd(10)}${col(`${flown}/${most}`, 7)}${col(edge === Infinity ? '-' : edge.toFixed(2), 8)}${col(off.toFixed(2), 7)}${col(last < 0 ? '-' : (last - from).toFixed(2), 8)}${col(due.toFixed(2), 9)}${col((top * 3.6).toFixed(0), 6)}`)
    }
