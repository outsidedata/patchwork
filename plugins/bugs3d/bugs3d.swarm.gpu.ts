// bugs3d's swarms on a GPU: the swarm half (`swarm.ts`) run on a renderer of its own, with a sheet of its own and
// shapes3d's mods loaded as a scene loads them, every member read back and checked. Open `bugs3d.swarm.gpu.html` from
// `yarn dev` in Chrome; `window.gpu` holds every check and whether all held.
//   rolls     each member's start, worked out on the GPU, is where the CPU's `roll` puts it, to the last bit a float
//             holds: so every page starts a swarm alike
//   spots     two swarms of one seed landing on one box settle every member on the same spot, the spot the CPU
//             rolls for it (`spot(shape, u, v)`): so every page lands a swarm alike
//   flock     a flock flown 600 steps keeps within its range and height, no two members on one point
//   trail     a trail walked 600 steps walks on the floor, its back up, and leaves scent behind it
//   hold      a swarm held lays its members in rows at home, in the state it names
import * as THREE from 'three'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { jsonAt } from '#plugins/loader/loader.sim.ts'
import { swarming, roll } from './swarm.ts'

const out = document.getElementById('out')!
const checks: { name: string; held: boolean; said: string }[] = []
const say = (name: string, held: boolean, said: string) => {
  checks.push({ name, held, said })
  out.textContent = checks.map(c => `${c.held ? 'held' : 'FAILED'}  ${c.name}: ${c.said}`).join('\n')
}

// The proof's own sheet, `bugs3d.swarm.gpu.json`: a flock of bees and a trail of ants, drawn as nothing (`items: {}`).
const url = '/plugins/bugs3d/bugs3d.swarm.gpu.json'
const sheet = await jsonAt('sheet', url)
const flock = sheet.swarms.bee.move.flock


const DT = 1 / 60
const box = { box: { pos: [0.5, 0, 0], size: [0.6, 0.5, 0.6], yaw: 0.4 } }
const row = (id: number, data: Record<string, any>) => ({
  id, kind: 'swarm',
  data: { home: [0, 0, 0], pos: [0, 0.6, 0], head: [0, 0, 1], up: [0, 1, 0], state: 'fly', on: null, range: 1, count: 256, seed: 11, hold: null, ...data },
})

// A page of its own: a renderer, a scene, the wire's rows, and the swarm half.
async function page(rows: any[]) {
  const world = {
    loader: { assets: { sheet: { type: 'json', url } } },
    bugs3d: { sheet: 'sheet', swarms: ['swarm'], cap: 2048, catch: 1, mods: { behaviors: ['shapes3d'] } },
  }
  await prepare({}, [], world)
  const renderer = new THREE.WebGLRenderer()
  const scene = new THREE.Scene()
  const wire = { n: 0, rows, scene: { world, prefabs: { engine: { dt: DT } } } }
  const plugins: any = { wire, render3d: { THREE, renderer, scene, dress: (m: any) => m } }
  const s = swarming()
  s.afterTick(plugins)
  const step = (n: number) => { for (let i = 0; i < n; i++) { wire.n++; s.afterTick(plugins) } }
  return { s, step, rows, close: () => { s.close(plugins); renderer.dispose() } }
}

try {
  // rolls
  {
    const p = await page([row(1, { swarm: 'bee', home: [0.2, 0, -0.3] })])
    const m = p.s.members(1)
    let most = 0
    m.forEach((x, n) => {
      const r = 1 * 0.5 * Math.sqrt(roll(11, n, 1)), a = 2 * Math.PI * roll(11, n, 2)
      const want = [0.2 + r * Math.cos(a), flock.height[0] + (flock.height[1] - flock.height[0]) * roll(11, n, 3), -0.3 + r * Math.sin(a)]
      most = Math.max(most, ...want.map((v, k) => Math.abs(v - x.pos[k])))
    })
    say('rolls', m.length === 256 && most < 1e-5, `256 members, the most any start is off the CPU's: ${most.toExponential(2)} metres`)
    p.close()
  }

  // spots
  {
    const landing = { swarm: 'bee', state: 'perch', on: box, pos: [0.5, 0.5, 0] }
    const a = await page([row(1, landing)]), b = await page([row(2, landing)])
    a.step(240); b.step(240)
    const ma = a.s.members(1), mb = b.s.members(2)
    const spot = (n: number) => {
      const yaw = 0.4, u = roll(11, n, 20) - 0.5, v = roll(11, n, 21) - 0.5
      return [0.5 + Math.cos(yaw) * u * 0.6 + Math.sin(yaw) * v * 0.6, 0.5, -Math.sin(yaw) * u * 0.6 + Math.cos(yaw) * v * 0.6]
    }
    let apart = 0, off = 0, resting = 0
    ma.forEach((x, n) => {
      apart = Math.max(apart, ...x.pos.map((v, k) => Math.abs(v - mb[n].pos[k])))
      off = Math.max(off, ...spot(n).map((v, k) => Math.abs(v - x.pos[k])))
      if (x.state === 'rest' && mb[n].state === 'rest') resting++
    })
    say('spots', resting === 256 && apart === 0 && off < 1e-5, `${resting} of 256 resting on both pages; the most two pages differ: ${apart} metres; the most a member is off the CPU's spot: ${off.toExponential(2)} metres`)
    a.close(); b.close()
  }

  // flock
  {
    const p = await page([row(1, { swarm: 'bee', range: 0.8, count: 1024 })])
    p.step(600)
    const m = p.s.members(1)
    const out = m.filter(x => Math.hypot(x.pos[0], x.pos[2]) > 0.8 * 1.5).length
    const high = m.filter(x => x.pos[1] < flock.clear - 1e-6 || x.pos[1] > flock.height[1] + 0.3).length
    const near = m.map((x, i) => Math.min(...m.filter((_, j) => j !== i).map(y => Math.hypot(x.pos[0] - y.pos[0], x.pos[1] - y.pos[1], x.pos[2] - y.pos[2]))))
    near.sort((a, b) => a - b)
    const flying = m.filter(x => x.state === 'fly').length
    say('flock', out === 0 && high === 0 && near[0] > 1e-4 && flying === 1024, `1024 members, ${flying} flying; ${out} beyond 1.5 × range, ${high} outside its height; nearest neighbour least ${near[0].toFixed(4)}, middle ${near[512].toFixed(4)} metres`)
    p.close()
  }

  // trail
  {
    const p = await page([row(1, { swarm: 'ant', pos: [0, 0, 0], count: 512 })])
    p.step(600)
    const m = p.s.members(1)
    const walking = m.filter(x => x.state === 'walk' && Math.abs(x.pos[1] - 0.0012) < 1e-4 && x.up[1] > 0.999).length
    const field = p.s.scent(1)!
    let total = 0
    for (const v of field.values) total += v
    say('trail', walking === 512 && total > 0, `${walking} of 512 walking on the floor, back up; scent in the field: ${total.toFixed(1)}`)
    p.close()
  }

  // hold
  {
    const p = await page([row(1, { swarm: 'bee', count: 9, range: 0.3, hold: 'rest' })])
    p.step(3)
    const m = p.s.members(1)
    const xs = [...new Set(m.map(x => x.pos[0].toFixed(4)))].length, zs = [...new Set(m.map(x => x.pos[2].toFixed(4)))].length
    say('hold', m.every(x => x.state === 'rest' && x.pos[1] === 0) && xs === 3 && zs === 3, `9 members in ${xs} × ${zs} rows, all resting on the ground`)
    p.close()
  }
} catch (e) {
  say('ran', false, String((e as Error)?.stack ?? e))
}
;(window as any).gpu = { checks, all: checks.length === 5 && checks.every(c => c.held) }
