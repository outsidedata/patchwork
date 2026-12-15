// clothing3d: clothes put on bodies another plugin draws, every piece on every body drawn as one mesh in
// supershader3d's materials. A piece of clothing is a loader `model`, a glb of weighted meshes on the same
// skeleton as the body, baked as a body is (anim's export, `plugins/anim/anim.export.py`). It has no row
// and no server half.
//
// A row's `clothing` field is the list of loader models it wears, `[]` or left out when it wears nothing.
// Every one of a row's models is asked of the loader once.
//
// `world.clothing3d`:
//   models  `{ <model>: { <material>: { look, uvScale } } }`: for each model a row may wear, each of its
//           glb's materials by name, worn as the looks file's material `look`, its uv times `uvScale`, since
//           a look's uv is metres (a garment's glb uv runs 0 to 1 over its whole sheet). A model or a
//           material it holds with no entry throws, naming both.
//   mods    bodies  the plugins whose bodies it dresses, each `bodies(plugins)` a list of `{ id, root, row }`:
//                   a row it draws whose model is built, and that model's root (`anim.clothing3d.ts`,
//                   `motion3d.clothing3d.ts`).
//           looks   one: the plugin whose materials the clothes are drawn in, `looks(plugins)` →
//                   `{ idOf(name), callOf(name), material(call) }`, each undefined while its file has not
//                   landed (`supershader3d.clothing3d.ts`). It is listed before clothing3d, which checks
//                   with `ahead`.
//
// The one mesh. Every skinned mesh of every model every body wears goes into one geometry, its vertices
// put where its glb binds them (its bind matrix), each carrying `lookId` (its material's number in the
// looks file), `lookInfo` (that number, the body's row id, and the piece's number on the body, so no two
// bodies' cloth is one thing), its uv times `uvScale`, and its bone indices moved to its body's own run of
// bones. Its triangles are grouped by the call of their material, each group drawn by that call's
// material, so all of the clothing is one draw call for each call its materials use (one, when they are
// all solid). The mesh is one three `SkinnedMesh` whose skeleton holds every body's bones, each body's
// run of them once for each glb skeleton it wears, with that skeleton's inverses, bound at the world's
// origin: three's own skinning moves every vertex to its body's bones as the body plays, in the scene's
// draw, its shadows and any pass that draws meshes posed (supershader3d's glowmap). A body that is not
// shown (it or a parent hidden, or out of the scene) has its run of bones set to nothing, so its clothes
// are not drawn. It casts and takes shadows and is marked moving (`userData.moving`), and is never
// frustum culled, since its bounds are its bodies': its `userData.bounds`, written in `afterTick`, is the
// sphere round the bones of every body shown, grown by the farthest any vertex stood from a bone that holds
// it, in that bone's own frame as bound, times the largest scale of those bones as they stand; empty with
// no body shown.
//
// The mesh is built again on the tick anything it was built from changes: a body comes or goes, its
// root is made again, its list changes; and once every model of every list has landed and the looks
// have. Until then the last mesh stays as it was, without the body that went. `close` takes it out and
// disposes it.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { ahead, mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'

// A body clothing3d puts clothes on: its row's id, its model's root, and its row.
export type Body = { id: number; root: THREE.Object3D; row: Row }
export type Bodies = (plugins: Plugins) => Body[]
// The materials the clothes are drawn in, from the `looks` mod.
export type Call = 'solid' | 'relief' | 'seeThrough'
export type Looks = {
  idOf(name: string): number | undefined
  callOf(name: string): Call | undefined
  material(call: Call): THREE.Material | undefined
}
export type LooksOf = (plugins: Plugins) => Looks
// One model's materials, each worn as a look of the looks file.
export type Worn = Record<string, { look: string; uvScale: number }>
type Settings = { models?: Record<string, Worn>; mods?: { bodies?: string | string[]; looks?: string } }

const CALLS: Call[] = ['solid', 'relief', 'seeThrough']

// A body as the mesh was built from it.
type Dressed = { key: string; root: THREE.Object3D; models: string[]; bones: [number, number] }

// Whether an object is drawn: it and every parent shown, up to a scene.
const shown = (o: THREE.Object3D) => {
  let at: THREE.Object3D | null = o
  while (at) {
    if (!at.visible) return false
    if ((at as THREE.Scene).isScene) return true
    at = at.parent
  }
  return false
}

export function clothing3d() {
  const asked = new Set<string>()
  // `far`: the farthest any vertex stood from a bone that holds it, in that bone's own frame as bound
  let built: { mesh: THREE.SkinnedMesh; dressed: Dressed[]; hidden: Set<number>; far: number } | undefined
  let checked = false

  // Whether the loader's model has landed, asking for it once.
  const ready = (plugins: Plugins, model: string) => {
    if (plugins.loader.ready(model)) return true
    if (!asked.has(model)) {
      asked.add(model)
      // The loader writes a failure to the console once itself.
      plugins.loader.load(model).catch(() => {})
    }
    return false
  }

  const undress = () => {
    if (!built) return
    built.mesh.removeFromParent()
    built.mesh.geometry.dispose()
    built.mesh.skeleton.dispose()
    built = undefined
  }

  // The one mesh of every piece every body wears (The one mesh).
  function build(plugins: Plugins, s: Settings, looks: Looks, bodies: { key: string; body: Body; models: string[] }[]) {
    const T = plugins.render3d.THREE as typeof THREE
    const position: number[] = [], normal: number[] = [], uv: number[] = [], skinIndex: number[] = [], skinWeight: number[] = []
    const lookId: number[] = [], lookInfo: number[] = []
    // each call's triangles, as indices into the vertices above
    const byCall: Record<Call, number[]> = { solid: [], relief: [], seeThrough: [] }
    const bones: THREE.Bone[] = [], inverses: THREE.Matrix4[] = []
    const dressed: Dressed[] = []
    const p = new T.Vector3(), n = new T.Vector3(), normals = new T.Matrix3(), local = new T.Vector3()
    let far = 0
    for (const { key, body, models } of bodies) {
      const own = new Map<string, THREE.Bone>()
      body.root.traverse(o => { if ((o as THREE.Bone).isBone) own.set(o.name, o as THREE.Bone) })
      const first = bones.length
      // each glb skeleton the body wears, its run of bones in the one skeleton
      const runs = new Map<THREE.Skeleton, number>()
      let part = 0
      for (const model of models) {
        const worn = s.models?.[model]
        if (!worn) throw new Error(`clothing3d: row ${body.id} wears ${model}, which world.clothing3d.models does not name`)
        const { scene } = plugins.loader.model(model) as { scene: THREE.Object3D }
        const meshes: THREE.SkinnedMesh[] = []
        scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh) })
        for (const mesh of meshes) {
          const material = mesh.material as THREE.Material
          const wear = worn[material.name]
          if (!wear) throw new Error(`clothing3d: ${model}'s material ${material.name} has no entry in world.clothing3d.models.${model}; it has ${Object.keys(worn).join(', ') || 'none'}`)
          const id = looks.idOf(wear.look)
          if (id === undefined) throw new Error(`clothing3d: ${model}'s material ${material.name} is worn as ${wear.look}, which the looks file does not hold`)
          const call = looks.callOf(wear.look)!
          let run = runs.get(mesh.skeleton)
          if (run === undefined) {
            run = bones.length
            runs.set(mesh.skeleton, run)
            for (const [k, bone] of mesh.skeleton.bones.entries()) {
              const mine = own.get(bone.name)
              if (!mine) throw new Error(`clothing3d: ${model} is weighted to the bone ${bone.name}, which row ${body.id}'s body has not`)
              bones.push(mine)
              inverses.push(mesh.skeleton.boneInverses[k].clone())
            }
          }
          const g = mesh.geometry
          const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), tex = g.getAttribute('uv')
          const si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight')
          normals.getNormalMatrix(mesh.bindMatrix)
          const base = position.length / 3
          for (let v = 0; v < pos.count; v++) {
            p.fromBufferAttribute(pos, v).applyMatrix4(mesh.bindMatrix)
            position.push(p.x, p.y, p.z)
            if (nor) { n.fromBufferAttribute(nor, v).applyMatrix3(normals).normalize(); normal.push(n.x, n.y, n.z) } else normal.push(0, 1, 0)
            uv.push(tex ? tex.getX(v) * wear.uvScale : 0, tex ? tex.getY(v) * wear.uvScale : 0)
            for (let c = 0; c < 4; c++) {
              skinIndex.push(run + si.getComponent(v, c))
              skinWeight.push(sw.getComponent(v, c))
              if (sw.getComponent(v, c) > 0) far = Math.max(far, local.copy(p).applyMatrix4(inverses[run + si.getComponent(v, c)]).length())
            }
            lookId.push(id)
            lookInfo.push(id, body.id, part)
          }
          const index = g.index
          const count = index ? index.count : pos.count
          for (let i = 0; i < count; i++) byCall[call].push(base + (index ? index.getX(i) : i))
          part++
        }
      }
      dressed.push({ key, root: body.root, models: [...models], bones: [first, bones.length] })
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndex, 4))
    geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeight, 4))
    geometry.setAttribute('lookId', new T.Float32BufferAttribute(lookId, 1))
    geometry.setAttribute('lookInfo', new T.Float32BufferAttribute(lookInfo, 3))
    const index = new Uint32Array(CALLS.reduce((n, call) => n + byCall[call].length, 0))
    const materials: THREE.Material[] = []
    let at = 0
    for (const call of CALLS) {
      if (!byCall[call].length) continue
      geometry.addGroup(at, byCall[call].length, materials.length)
      index.set(byCall[call], at)
      at += byCall[call].length
      materials.push(looks.material(call)!)
    }
    geometry.setIndex(new T.BufferAttribute(index, 1))
    const hidden = new Set<number>()
    // the one skeleton, with each hidden body's run of bones set to nothing after three poses it
    class Worn extends T.Skeleton {
      update() {
        super.update()
        for (const k of hidden) {
          const [from, to] = dressed[k].bones
          this.boneMatrices!.fill(0, from * 16, to * 16)
        }
      }
    }
    const mesh = new T.SkinnedMesh(geometry, materials)
    mesh.name = 'clothing3d'
    mesh.bindMode = T.DetachedBindMode
    mesh.bind(new Worn(bones, inverses), new T.Matrix4())
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.userData.moving = true
    mesh.userData.bounds = new T.Sphere().makeEmpty()
    ;(plugins.render3d.scene as THREE.Scene).add(mesh)
    built = { mesh, dressed, hidden, far }
  }

  return {
    tick(plugins: Plugins) {
      const scene = plugins.wire.scene
      const s = (scene.world!.clothing3d ?? {}) as Settings
      if (!checked) {
        ahead(scene, 'clothing3d', 'looks')
        checked = true
      }
      const looksOf = mod<LooksOf>(scene.world!, 'clothing3d', 'looks')
      if (!looksOf) throw new Error('clothing3d draws its clothes in supershader3d\'s materials: world.clothing3d.mods.looks names none')
      const bodies: { key: string; body: Body; models: string[] }[] = []
      for (const [i, of] of modsOf<Bodies>(scene.world!, 'clothing3d', 'bodies').entries()) {
        for (const body of of(plugins)) {
          const models: string[] = body.row.data.clothing ?? []
          if (models.length) bodies.push({ key: `${i} ${body.id}`, body, models })
        }
      }
      const same = !!built && built.dressed.length === bodies.length && bodies.every((b, k) => {
        const d = built!.dressed[k]
        return d.key === b.key && d.root === b.body.root && d.models.length === b.models.length && d.models.every((m, j) => m === b.models[j])
      })
      if (!same) {
        const looks = looksOf(plugins)
        const landed = CALLS.some(c => looks.material(c)) && bodies.every(b => b.models.every(m => ready(plugins, m)))
        if (landed) {
          undress()
          if (bodies.length) build(plugins, s, looks, bodies)
        }
      }
      if (!built) return
      // each body built in that is gone, made again or not shown has its bones set to nothing
      const now = new Map(bodies.map(b => [b.key, b.body.root]))
      built.dressed.forEach((d, k) => {
        if (now.get(d.key) === d.root && shown(d.root)) built!.hidden.delete(k)
        else built!.hidden.add(k)
      })
    },
    // Where the clothes can be this frame, into the mesh's `userData.bounds` (The one mesh).
    afterTick(plugins: Plugins) {
      if (!built) return
      const T = plugins.render3d.THREE as typeof THREE
      const bones = built.mesh.skeleton.bones, box = new T.Box3(), at = new T.Vector3()
      let scale = 0
      built.dressed.forEach((d, k) => {
        if (built!.hidden.has(k)) return
        d.root.updateWorldMatrix(true, true)
        for (let i = d.bones[0]; i < d.bones[1]; i++) {
          box.expandByPoint(at.setFromMatrixPosition(bones[i].matrixWorld))
          scale = Math.max(scale, bones[i].matrixWorld.getMaxScaleOnAxis())
        }
      })
      const bounds = built.mesh.userData.bounds as THREE.Sphere
      if (box.isEmpty()) bounds.makeEmpty()
      else box.getBoundingSphere(bounds).radius += built.far * scale
    },
    // The one mesh, or undefined while nobody wears anything or it waits on its files.
    mesh: () => built?.mesh,
    close() {
      undress()
      asked.clear()
      checked = false
    },
  }
}
