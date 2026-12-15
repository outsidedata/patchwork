// shadow3d's panel on a lil-gui of the test's own that records each control, since node has no page for lil-gui to
// build on: a folder for each part given, its count of draws read each frame and its numbers written into the page's
// copy, the two switches calling shadow3d's own, built once a client and never for a scene with no shadow3d.
import { expect, test } from 'vitest'
import { panel } from './shadow3d.panel.ts'

type Control = { on: any; key: string; args: unknown[]; label: string; change?: (v: any) => void; set(v: any): void }
type Folder = { title: string; controls: Control[]; folders: Folder[]; destroyed: boolean }
function gui() {
  const folders: Folder[] = []
  const folder = (f: Folder): any => ({
    addFolder(title: string) {
      const sub: Folder = { title, controls: [], folders: [], destroyed: false }
      f.folders.push(sub)
      return folder(sub)
    },
    add(on: any, key: string, ...args: unknown[]) {
      const c: Control = { on, key, args, label: key, set(v) { on[key] = v; c.change?.(v) } }
      f.controls.push(c)
      const chain: any = { name(l: string) { c.label = l; return chain }, onChange(fn: (v: any) => void) { c.change = fn; return chain }, disable: () => chain, listen: () => chain }
      return chain
    },
    destroy() { f.destroyed = true },
  })
  const made = {
    addFolder(title: string) {
      const f: Folder = { title, controls: [], folders: [], destroyed: false }
      folders.push(f)
      return folder(f)
    },
  }
  return { made, folders }
}

const BLOCK = {
  map: 4096,
  parts: {
    near: { at: [0, 0], texels: 2048, half: 30, near: 1, far: 200, bias: -0.0003, normalBias: 0.03, blend: 4 },
    room: { at: [1024, 2048], texels: 1024, near: 0, bias: -0.0003, normalBias: 0.03 },
  },
  mods: { sun: 'skydome3d', room: 'world3d' },
}
function plugins(world: Record<string, any> = { shadow3d: structuredClone(BLOCK) }) {
  const calls: string[] = []
  const times = { near: 0, room: 0 }
  const shadow3d = { on: (v: boolean) => calls.push(`on ${v}`), box: (v: boolean) => calls.push(`box ${v}`), parts: () => ({ near: { times: times.near }, room: { times: times.room } }) }
  return { calls, times, p: { wire: { scene: { world } }, shadow3d } as any }
}

test('a folder for each part given, its draws counted each frame and its numbers written into the page\'s copy, and the two switches', () => {
  const g = gui()
  const show = panel(g.made)
  const { p, calls, times } = plugins()
  expect(show(p)).toBeTruthy()
  const [f] = g.folders
  expect(f.title).toBe('shadow3d')
  expect(f.controls.map(c => c.label)).toEqual(['shadows', 'show boxes', 'copy shadow3d JSON'])
  expect(f.folders.map(s => [s.title, s.controls.map(c => c.label)])).toEqual([
    ['near', ['drawn', 'half', 'near', 'far', 'bias', 'normalBias', 'blend']],
    ['room', ['drawn', 'near', 'bias', 'normalBias']],
  ])
  const [near, room] = f.folders
  near.controls.find(c => c.label === 'half')!.set(12)
  room.controls.find(c => c.label === 'bias')!.set(-0.0001)
  expect([p.wire.scene.world.shadow3d.parts.near.half, p.wire.scene.world.shadow3d.parts.room.bias]).toEqual([12, -0.0001])
  // the count, read off shadow3d each frame
  times.near = 7
  times.room = 2
  show(p)
  expect([near.controls[0].on[near.controls[0].key], room.controls[0].on[room.controls[0].key]]).toEqual([7, 2])
  f.controls[0].set(false)
  f.controls[1].set(true)
  expect(calls).toEqual(['on true', 'box false', 'on false', 'box true'])
})

test('it is built once a client, the old folder taken away, and never for a scene with no shadow3d', () => {
  const g = gui()
  const show = panel(g.made)
  expect(show(undefined)).toBeUndefined()
  expect(show(plugins({}).p)).toBeUndefined()
  const first = plugins().p
  expect(show(first)).toBeTruthy()
  expect(show(first)).toBeUndefined()
  expect(show(plugins().p)).toBeTruthy()
  expect(g.folders.map(f => f.destroyed)).toEqual([true, false])
})
