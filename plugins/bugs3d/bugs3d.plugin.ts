// The browser half of bugs3d (`bugs3d.sim.ts` holds the sheet, the rows and `world.bugs3d`): every bug row of the kinds
// `world.bugs3d.kinds` names drawn as the item its sheet entry names for its state (`items`), at its row's `pos`, its
// head along `head` and its back to `up`, so render3d draws it between the steps. bugs3d builds no bug of its own:
// every bug is an item of the plugin `world.bugs3d.mods.items` names (item3d's, `item3d.bugs3d.ts`), and bugs3d decides
// only where each is, which way it faces and what it is doing. The item, drawn at its own zero (y up, its head along
// -z, its left along -x) where the bug's feet stand, is posed each frame by every clip of it that starts on, each at
// `fract(clock / seconds + phase / 2π)` of its seconds, on the steps' clock: the client's step and the share of the next
// one the page has drawn to (`between`), times the step's seconds, so a paused page holds every bug where it is, and a
// swing of `rate` a second is at `2π rate clock + phase` of it, its row's `phase`. A bug whose state changes is drawn as
// the item of its new state; one whose item has not landed is not drawn until it has. A bug in a state
// `world.bugs3d.still` names (`caught`) is posed as it was on the clock the frame it took the state, and no further.
// It is listed after the plugin the `items` mod names and before render3d.
//
// Webs. Every web row of the kinds `world.bugs3d.webs` names is drawn as lines, the threads of its web (`web.ts`, worked
// out on the page as on the server, from the rows the page is sent) there at its time, the thread being laid running to
// the spider, and the spider as the item its web's `look.spider` names, `walk` while it builds and `still` once the
// web is done, its head along the leg it is on and its back to the side the web faces, drawn once the item has landed: its time is its row's `spun`, and, while it is being built,
// the share of the next step the page has drawn to.
//
// Swarms. In its `afterTick` it moves and draws every swarm row of the kinds `world.bugs3d.swarms` names, member by
// member on the GPU (`swarm.ts`), each member a copy of its species' item for its state: it is listed after the plugin
// `world.bugs3d.mods.solids` names (gpgpu3d), whose things its members meet that frame, and before render3d. A scene
// with no swarms gives `swarms: []`.
//
// The `items` mod, the page's: `(plugins) → { ready(item), mesh(item), pose(object, clips), rig(item), material(call,
// surface) }`, item3d's own (`plugins/item3d/item3d.plugin.ts`): whether an item has landed; a new copy of it; a copy
// posed by its clips at their times; the item as copies drawn on the GPU are posed, by its bones; and a new material of
// a call dressed with a render3d surface. A scene with no `items` named throws, naming the key.
//
// It hands out `bugs()`, how many it drew last frame; `sheet()`, the sheet as it landed; `swarms()`, each swarm the
// page holds, `{ id, swarm, count }`; `members(id)`, every member of a swarm read back from the GPU, `{ pos, head, up,
// state }`; `member(id, n)`, one of them; and `scent(id)`, a trail swarm's scent field read back. A read back waits
// for the GPU: a testbed's and a check's, never a frame's.
import type { Plugins } from '#engine/browser.ts'
import type * as THREE from 'three'
import type { Row } from '#engine/engine.ts'
import { ahead, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { entry, webOf, woven, type Sheet } from './bugs3d.sim.ts'
import { at, threadsAt } from './web.ts'
import type { W } from '#engine/engine.ts'
import { swarming } from './swarm.ts'

// A clip laid on at a time.
export type Posed = { clip: string; t: number }
// An item as copies drawn on the GPU are posed (item3d's `rig`).
export type Rig = { parts: { call: string; geometry: THREE.BufferGeometry }[]; bones: number; clips: Record<string, { seconds: number; start: 'on' | 'off'; bones: number[] }>; pose(clips: Posed[]): ArrayLike<number> }
// The `items` mod.
export type Items = (plugins: Plugins) => {
  ready(item: string): boolean
  mesh(item: string): THREE.Object3D
  pose(object: THREE.Object3D, clips: Posed[]): void
  rig(item: string): Rig
  material(call: string, surface: unknown): THREE.Material
}

type Drawn = { root: THREE.Object3D; object: THREE.Object3D; item: string; state: string; held: number | undefined }
type WebDrawn = { lines: THREE.LineSegments; spider: THREE.Object3D; object: THREE.Object3D | undefined; item: string; t: number }

// The clips of an item that start on, each at its share of its seconds for a bug of `phase` at `clock`.
export function onAt(rig: Rig, clock: number, phase: number): Posed[] {
  const out: Posed[] = []
  for (const [clip, c] of Object.entries(rig.clips)) {
    if (c.start !== 'on') continue
    const u = clock / c.seconds + phase / (2 * Math.PI)
    out.push({ clip, t: (u - Math.floor(u)) * c.seconds })
  }
  return out
}

export function bugs3d() {
  const drawn = new Map<number, Drawn>()
  const webs = new Map<number, WebDrawn>()
  let count = 0
  const swarms = swarming()
  const basis = { x: undefined as THREE.Vector3 | undefined, y: undefined as THREE.Vector3 | undefined, z: undefined as THREE.Vector3 | undefined, m: undefined as THREE.Matrix4 | undefined }

  return {
    tick(plugins: Plugins) {
      const world = plugins.wire.scene.world!
      const p = world.bugs3d
      const clock = (plugins.wire.n + (plugins.wire.between ?? 0)) * plugins.wire.scene.prefabs.engine.dt
      const sheet = json(plugins.wire, p.sheet) as Sheet
      const T = plugins.render3d.THREE as typeof THREE
      const itemsMod = mod<Items>(world, 'bugs3d', 'items')
      if (!itemsMod) throw new Error('bugs3d draws every bug as an item, and the scene names no world.bugs3d.mods.items')
      ahead(plugins.wire.scene, 'bugs3d', 'items')
      const items = itemsMod(plugins)
      basis.x ??= new T.Vector3(); basis.y ??= new T.Vector3(); basis.z ??= new T.Vector3(); basis.m ??= new T.Matrix4()
      const kinds: string[] = p.kinds
      const live = new Set<number>()
      count = 0
      for (const row of plugins.wire.rows as Row[]) {
        if (!kinds.includes(row.kind)) continue
        const b = entry(sheet, p.sheet, row.data.bug)
        const item = b.items[row.data.state]
        if (item === undefined) throw new Error(`bugs3d: the sheet ${p.sheet}'s bug ${row.data.bug} names no item for ${row.data.state}: its items are for ${Object.keys(b.items).join(', ')}`)
        let d = drawn.get(row.id)
        if (d && d.item !== item) { plugins.render3d.scene.remove(d.root); drawn.delete(row.id); d = undefined }
        if (!items.ready(item)) continue
        live.add(row.id)
        if (!d) {
          const root = new T.Object3D()
          const object = items.mesh(item)
          // the item's head along -z and its left along -x, bugs3d's along +z and +x
          object.rotation.y = Math.PI
          root.add(object)
          root.name = `bugs3d ${row.id}`
          plugins.render3d.scene.add(root)
          d = { root, object, item, state: '', held: undefined }
          drawn.set(row.id, d)
        }
        if (d.state !== row.data.state) {
          d.held = (p.still as string[]).includes(row.data.state) ? clock : undefined
          d.state = row.data.state
        }
        // its head along +z, its back along +y, its left along +x
        const [hx, hy, hz] = row.data.head, [ux, uy, uz] = row.data.up
        basis.z!.set(hx, hy, hz).normalize()
        basis.y!.set(ux, uy, uz).normalize()
        basis.x!.crossVectors(basis.y!, basis.z!).normalize()
        basis.m!.makeBasis(basis.x!, basis.y!, basis.z!)
        d.root.quaternion.setFromRotationMatrix(basis.m!)
        d.root.position.set(row.data.pos[0], row.data.pos[1], row.data.pos[2])
        const on = onAt(items.rig(item), d.held ?? clock, row.data.phase ?? 0)
        if (on.length) items.pose(d.object, on)
        count++
      }
      for (const [id, d] of drawn) if (!live.has(id)) { plugins.render3d.scene.remove(d.root); drawn.delete(id) }

      // the webs
      const webKinds: string[] = p.webs
      const rows = plugins.wire.rows as Row[]
      const reading = { world, scene: plugins.wire.scene, all: (k: string) => rows.filter(r => r.kind === k) } as unknown as W
      const dt = plugins.wire.scene.prefabs.engine.dt
      const liveWebs = new Set<number>()
      for (const row of rows) {
        if (p.blind || !webKinds.includes(row.kind)) continue
        liveWebs.add(row.id)
        const e = webOf(sheet, p.sheet, row.data.web)
        const wv = woven(reading, row)
        const t = row.data.done ? wv.total : Math.min(wv.total, row.data.spun + (plugins.wire.between ?? 0) * dt)
        let d = webs.get(row.id)
        if (!d) {
          const geometry = new T.BufferGeometry()
          geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(wv.threads.length * 6), 3))
          const lines = new T.LineSegments(geometry, new T.LineBasicMaterial({ color: e.look.silk, transparent: true, opacity: e.look.opacity, depthWrite: false }))
          lines.frustumCulled = false
          lines.name = `bugs3d web ${row.id}`
          const spider = new T.Object3D()
          spider.name = `bugs3d spider ${row.id}`
          plugins.render3d.scene.add(lines, spider)
          d = { lines, spider, object: undefined, item: '', t: -1 }
          webs.set(row.id, d)
        }
        const item = t >= wv.total ? e.look.spider.still : e.look.spider.walk
        if (d.item !== item && items.ready(item)) {
          if (d.object) d.spider.remove(d.object)
          d.object = items.mesh(item)
          // the item's head along -z and its left along -x, the spider's along +z and +x
          d.object.rotation.y = Math.PI
          d.spider.add(d.object)
          d.item = item
          d.t = -1
        }
        if (d.object) {
          const on = onAt(items.rig(d.item), clock, 0)
          if (on.length) items.pose(d.object, on)
        }
        if (d.t !== t) {
          const { lines, spider } = threadsAt(wv, t)
          const a = d.lines.geometry.getAttribute('position') as THREE.BufferAttribute
          for (let i = 0; i < lines.length; i++) a.setXYZ(i, lines[i][0], lines[i][1], lines[i][2])
          a.needsUpdate = true
          d.lines.geometry.setDrawRange(0, lines.length)
          d.spider.position.set(spider[0], spider[1], spider[2])
          // its head along its leg (once done, the web's up), its back to the side the web faces
          const leg = wv.legs[at(wv, t).leg]
          if (leg) basis.z!.set(leg.to[0] - leg.from[0], leg.to[1] - leg.from[1], leg.to[2] - leg.from[2])
          else basis.z!.set(wv.up[0], wv.up[1], wv.up[2])
          basis.y!.set(wv.facing[0], wv.facing[1], wv.facing[2])
          basis.z!.normalize()
          basis.x!.crossVectors(basis.y!, basis.z!).normalize()
          basis.m!.makeBasis(basis.x!, basis.y!, basis.z!)
          d.spider.quaternion.setFromRotationMatrix(basis.m!)
          d.t = t
        }
      }
      for (const [id, d] of webs) if (!liveWebs.has(id)) { plugins.render3d.scene.remove(d.lines, d.spider); d.lines.geometry.dispose(); webs.delete(id) }
    },
    afterTick(plugins: Plugins) {
      swarms.afterTick(plugins)
    },
    bugs: () => count,
    swarms: swarms.swarms,
    members: swarms.members,
    // One member of a swarm, read back from the GPU (`members`).
    member: (id: number, n: number) => swarms.members(id)[n],
    scent: swarms.scent,
    sheet: (plugins: Plugins) => json(plugins.wire, plugins.wire.scene.world!.bugs3d.sheet) as Sheet,
    close(plugins: Plugins) {
      for (const d of drawn.values()) plugins.render3d?.scene.remove(d.root)
      drawn.clear()
      for (const d of webs.values()) { plugins.render3d?.scene.remove(d.lines, d.spider); d.lines.geometry.dispose() }
      webs.clear()
      swarms.close(plugins)
    },
  }
}
