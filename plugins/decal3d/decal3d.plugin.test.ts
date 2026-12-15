import { beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { decal3d, type Look } from './decal3d.plugin.ts'

const DT = 1 / 60
const LOOKS: Record<string, Look> = {
  hole: { map: 'hole.png', size: [0.2, 0.2], deep: 0.25, angle: 80, spin: 0, colour: '#ffffff', life: 0, fade: 0, lift: 0.002 },
  scorch: { map: 'hole.png', size: [0.6, 0.6], deep: 0.4, angle: 80, spin: 180, scale: [0.8, 1.2], colour: '#222222', life: 2, fade: 1, lift: 0.002 },
}

const world = { decal3d: { looks: 'marks', most: 50, mods: { words: ['render3d'], behaviors: ['render3d', 'terrain3d'] } } }
beforeAll(async () => { await prepare({}, [], world) })

// A page's plugins round a three.js scene: a wire at step `n`, render3d's scene and a loader holding
// the looks and the picture.
function page(over: Partial<typeof world.decal3d> = {}, plugins = ['loader', 'terrain3d', 'decal3d', 'render3d']) {
  const scene = new THREE.Scene()
  const written: (() => void)[] = []
  let looks: Record<string, Look> = structuredClone(LOOKS)
  const wire = { n: 1, between: 1, rows: [], scene: { world: { decal3d: { ...world.decal3d, ...over } }, plugins, prefabs: { engine: { dt: DT } } } }
  const texture = new THREE.Texture()
  const p: any = {
    wire,
    render3d: { THREE, scene, dress: (m: THREE.Material) => m },
    loader: {
      on: (name: string, f: (it: any) => void) => { if (name === 'marks') f(looks) },
      onWritten: (name: string, f: () => void) => { if (name === 'marks') written.push(f) },
      get: (name: string) => (name === 'marks' ? looks : texture),
      ready: () => true,
      load: async () => {},
    },
  }
  const d = decal3d()
  p.decal3d = d
  const frame = () => { d.tick(p); d.afterTick(p) }
  const write = (next: Record<string, Look>) => { looks = next; for (const f of written) f() }
  return { p, d, scene, frame, write, step: (n: number) => { wire.n += n } }
}

const box = () => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2, 4, 4, 4), new THREE.MeshStandardMaterial())
  m.position.set(0, 1, 0)
  return m
}

// A mark's corners where they are drawn in the world.
function corners(mesh: THREE.Mesh): THREE.Vector3[] {
  mesh.updateWorldMatrix(true, false)
  const pos = mesh.geometry.getAttribute('position')
  const out: THREE.Vector3[] = []
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3()
    if (mesh instanceof THREE.SkinnedMesh) mesh.getVertexPosition(i, v)
    else v.fromBufferAttribute(pos, i)
    out.push(v.applyMatrix4(mesh.matrixWorld))
  }
  return out
}

describe('decal3d', () => {
  it('presses a mark into the face of a mesh where it was asked, hung from it, so it moves as the mesh moves', () => {
    const { d, scene, frame } = page()
    const b = box()
    scene.add(b)
    frame()
    const id = d.stamp('hole', [0.3, 1.2, 1], [0, 0, 1])
    expect(id).toBe(1)
    const [m] = d.drawn()
    expect(m.mesh.parent).toBe(b)
    for (const c of corners(m.mesh)) {
      expect(c.z).toBeCloseTo(1.002, 6)
      expect(Math.abs(c.x - 0.3)).toBeLessThanOrEqual(0.1 + 1e-6)
      expect(Math.abs(c.y - 1.2)).toBeLessThanOrEqual(0.1 + 1e-6)
    }
    b.position.set(5, 1, 0)
    frame()
    for (const c of corners(m.mesh)) expect(Math.abs(c.x - 5.3)).toBeLessThanOrEqual(0.1 + 1e-6)
  })

  it('wraps a mark pressed into a box\'s edge round onto both faces', () => {
    const { d, scene, frame } = page()
    scene.add(box())
    frame()
    d.stamp('hole', [1, 1, 1], [1, 0, 1])
    const cs = corners(d.drawn()[0].mesh)
    expect(cs.some(c => Math.abs(c.z - 1.002) < 1e-6 && c.x < 0.999)).toBe(true)
    expect(cs.some(c => Math.abs(c.x - 1.002) < 1e-6 && c.z < 0.999)).toBe(true)
  })

  it('bends a mark on a skin with the body, its corners kept on the skin as the bones turn', () => {
    const { d, scene, frame } = page()
    // a tube 2 m tall, standing on bone 0 below 1 m and on bone 1 above, bent by bone 1
    const g = new THREE.CylinderGeometry(0.3, 0.3, 2, 24, 20, true)
    g.translate(0, 1, 0)
    const pos = g.getAttribute('position')
    const si: number[] = [], sw: number[] = []
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      const up = Math.min(1, Math.max(0, (y - 0.6) / 0.8))
      si.push(0, 1, 0, 0)
      sw.push(1 - up, up, 0, 0)
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
    const root = new THREE.Bone(), knee = new THREE.Bone()
    knee.position.y = 1
    root.add(knee)
    const skin = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial())
    skin.add(root)
    skin.bind(new THREE.Skeleton([root, knee]))
    scene.add(skin)
    scene.updateMatrixWorld()
    frame()
    d.stamp('hole', [0, 1.6, 0.3], [0, 0, 1])
    const [m] = d.drawn()
    expect(m.mesh).toBeInstanceOf(THREE.SkinnedMesh)
    expect((m.mesh as THREE.SkinnedMesh).skeleton).toBe(skin.skeleton)
    // bent 40° about x at the knee: the mark goes with the tube above it
    knee.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (40 * Math.PI) / 180)
    scene.updateMatrixWorld()
    skin.skeleton.update()
    frame()
    // each corner stays within a centimetre of the tube's surface as it is now drawn, a radius of 0.3 m from
    // the bent bone's axis
    const kneeAt = new THREE.Vector3().setFromMatrixPosition(knee.matrixWorld)
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(knee.getWorldQuaternion(new THREE.Quaternion()))
    for (const c of corners(m.mesh)) {
      const off = c.clone().sub(kneeAt)
      const across = off.clone().sub(axis.clone().multiplyScalar(off.dot(axis)))
      expect(Math.abs(across.length() - 0.302)).toBeLessThan(0.01)
      expect(c.z).toBeGreaterThan(0.3)
    }
  })

  it('follows the one instance of an instanced mesh it was pressed into, and goes when it is no longer drawn', () => {
    const { d, scene, frame } = page()
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), 3)
    for (let i = 0; i < 3; i++) im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 3, 0.5, 0))
    im.computeBoundingSphere()
    scene.add(im)
    frame()
    d.stamp('hole', [6, 0.5, 0.5], [0, 0, 1])
    const [m] = d.drawn()
    for (const c of corners(m.mesh)) expect(Math.abs(c.x - 6)).toBeLessThanOrEqual(0.1 + 1e-6)
    im.setMatrixAt(2, new THREE.Matrix4().makeTranslation(9, 0.5, 0))
    frame()
    for (const c of corners(m.mesh)) expect(Math.abs(c.x - 9)).toBeLessThanOrEqual(0.1 + 1e-6)
    im.count = 2
    frame()
    expect(d.marks()).toBe(0)
  })

  it('cuts a mark on the land again when the ring under it is built again, its fade kept', () => {
    const { d, scene, frame, step } = page()
    const flat = (y: number) => {
      const g = new THREE.PlaneGeometry(20, 20, 10, 10)
      g.rotateX(-Math.PI / 2)
      g.translate(0, y, 0)
      return g
    }
    const ring = new THREE.Mesh(flat(0), new THREE.MeshStandardMaterial())
    ring.userData.decal = 'land'
    scene.add(ring)
    frame()
    d.stamp('scorch', [1, 0, 1], [0, 1, 0])
    const [m] = d.drawn()
    expect(m.mesh.parent).toBe(scene)
    step(Math.round(1.5 / DT))
    frame()
    const alpha = (m.mesh.geometry.getAttribute('color') as THREE.BufferAttribute).getW(0)
    expect(alpha).toBeCloseTo(0.5, 1)
    // the ring built again 5 cm higher
    ring.geometry = flat(0.05)
    frame()
    const now = m.mesh.geometry
    for (const c of corners(m.mesh)) expect(c.y).toBeCloseTo(0.052, 6)
    expect((now.getAttribute('color') as THREE.BufferAttribute).getW(0)).toBeCloseTo(alpha, 9)
    step(Math.round(1 / DT))
    frame()
    expect(d.marks()).toBe(0)
  })

  it('keeps no more than most marks, the oldest going first', () => {
    const { d, scene, frame } = page({ most: 3 })
    scene.add(box())
    frame()
    for (let i = 0; i < 5; i++) d.stamp('hole', [-0.8 + i * 0.4, 1, 1], [0, 0, 1])
    expect(d.drawn().map(m => m.id)).toEqual([3, 4, 5])
  })

  it('passes through what has no word to the thing behind it', () => {
    const { d, scene, frame } = page()
    const b = box()
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial())
    glass.position.set(0, 1, 1.1)
    glass.userData.decal = false
    const dust = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1, 1.05)]))
    scene.add(b, glass, dust)
    frame()
    d.stamp('hole', [0, 1, 1], [0, 0, 1])
    expect(d.drawn()[0].mesh.parent).toBe(b)
  })

  it('throws on a thing whose word nothing delivered', () => {
    const { d, scene, frame } = page()
    const b = box()
    b.name = 'crate'
    b.userData.decal = 'crate'
    scene.add(b)
    frame()
    expect(() => d.stamp('hole', [0, 1, 1], [0, 0, 1])).toThrow('decal3d has no behavior for crate, of the word crate: no plugin world.decal3d.mods.behaviors names delivers it')
  })

  it('presses none where nothing takes a mark, and none before the looks have landed', () => {
    const { d, frame } = page()
    expect(d.stamp('hole', [0, 0, 0], [0, 1, 0])).toBeUndefined()
    frame()
    expect(d.stamp('hole', [0, 0, 0], [0, 1, 0])).toBeUndefined()
    expect(d.marks()).toBe(0)
  })

  it('reads the looks again when the file is written', () => {
    const { d, scene, frame, write } = page()
    scene.add(box())
    frame()
    write({ ...LOOKS, hole: { ...LOOKS.hole, size: [0.5, 0.5] } })
    d.stamp('hole', [0, 1, 1], [0, 0, 1])
    const xs = corners(d.drawn()[0].mesh).map(c => c.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.5, 6)
  })

  it('throws on a look it has not, a field it does not know, and a scene listing it after render3d', () => {
    const { d, scene, frame } = page()
    scene.add(box())
    frame()
    expect(() => d.stamp('splat', [0, 1, 1], [0, 0, 1])).toThrow('decal3d is asked a mark of the look splat, which its looks file has not: hole, scorch')
    expect(() => page({ wide: 3 } as any).frame()).toThrow('world.decal3d has wide, which decal3d does not know')
    expect(() => page({}, ['loader', 'terrain3d', 'render3d', 'decal3d']).frame()).toThrow('decal3d is listed after render3d')
    expect(() => page({}, ['loader', 'decal3d', 'render3d']).frame()).toThrow("decal3d's behaviors is terrain3d's, which this scene does not list")
    const bad = page()
    bad.frame()
    expect(() => bad.write({ hole: { ...LOOKS.hole, sise: 1 } as any })).toThrow("decal3d's look hole has sise, which decal3d does not know")
  })

  it('checks every look as the file lands', () => {
    const { p, d } = page()
    p.loader.on = (_: string, f: (it: any) => void) => f({ hole: { ...LOOKS.hole, deep: 0 } })
    expect(() => d.tick(p)).toThrow('decal3d\'s look hole has deep 0')
  })

  it('takes every mark away on clear and on close', () => {
    const { d, scene, frame } = page()
    const b = box()
    scene.add(b)
    frame()
    d.stamp('hole', [0, 1, 1], [0, 0, 1])
    d.clear()
    expect(d.marks()).toBe(0)
    expect(b.children.length).toBe(0)
    d.stamp('hole', [0, 1, 1], [0, 0, 1])
    d.close()
    expect(b.children.length).toBe(0)
  })
})
