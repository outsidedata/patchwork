// item3d's mod for gpuparticle3d (`addons/scenemanager`'s mods), the page's. A scene with `world.gpuparticle3d.mods: {
// sources: ['item3d'], behaviors: [..., 'item3d'] }` has every item's own effects burn on it, and every layer that
// gives `item` drawn as copies of that item, as item3d's mod for particle3d does (`item3d.particle3d.ts`, whose
// header says what each is), with the same numbers:
//
//   "item": { "item": "<item>" }
//
// `sources` is that file's, the same sources particle3d is handed. `behaviors()` is `{ item }`, gpuparticle3d's
// Drawer for that word: every particle is on the GPU, so each copy is placed there, not from a list. The item's
// parts (item3d's `parts`) are drawn as one instanced draw each, every instance a slot of gpuparticle3d's state
// textures; the vertex shader reads that slot's place, turn (about the line square to its way and up, as
// instances3d's mesh turns its instances) and size now, and writes them over the part's own geometry, in
// supershader3d's looks (`surfaced`) and with shadows cast from where the copy is. A size of 1 is the item as it
// was built. Its meshes are never culled, and where a copy is no point on the CPU says: each mesh's `userData.bounds`
// is the whole world, so lights3d draws its shadow for every light. A copy cannot be posed bone by bone from a texture, so an item that moves (a skin, morph targets)
// throws, naming it: it is drawn by particle3d, whose copies are objects of their own.
//
// Nothing is drawn until the item is made.
import type * as THREE from 'three'
import type { Drawer, View } from '#plugins/gpuparticle3d/gpuparticle3d.plugin.ts'
import { behaviors as cpu } from './item3d.particle3d.ts'

export { sources } from './item3d.particle3d.ts'

type Numbers = { item: string }

// Each instance from its particle: where it is, its turn, its size now; nothing for a slot whose particle has
// gone before the CPU has let it go.
const PLACE = /* glsl */ `
void inPlace( float slot, out vec3 at, out vec4 rot, out float size ) {
  P q = load( int( slot ) );
  at = vec3( 0.0 ); rot = vec4( 0.0, 0.0, 0.0, 1.0 ); size = 0.0;
  if ( !used( q ) || !alive( q ) ) return;
  at = place( q );
  vec3 side = length( q.v.xz ) > 1e-9 ? normalize( vec3( -q.v.z, 0.0, q.v.x ) ) : vec3( 1.0, 0.0, 0.0 );
  float h = q.rot / 2.0;
  rot = vec4( side * sin( h ), cos( h ) );
  size = sized( q );
}
`
const PLACED = (glsl: string) => [
  'attribute float inSlot;',
  glsl,
  'vec3 inPAt; vec4 inPRot; float inPSize;',
  'vec3 inPTurn( vec4 q, vec3 v ) { vec3 t = 2.0 * cross( q.xyz, v ); return v + q.w * t + cross( q.xyz, t ); }',
].join('\n')

export function behaviors(): Record<string, Drawer> {
  return {
    item: {
      check: cpu().item.check,
      draw(data: Numbers, { plugins, name }) {
        const item3d = plugins.item3d
        if (!item3d) throw new Error(`${name} draws the item ${data.item} through item3d, which this scene does not list`)
        if (!item3d.ready(data.item)) return undefined
        if (item3d.moves(data.item)) throw new Error(`${name} draws the item ${data.item} on the GPU, and it moves (a skin or morph targets): a copy cannot be posed bone by bone there, so particle3d draws it`)
        const T: typeof THREE = plugins.render3d.THREE
        const scene: THREE.Scene = plugins.render3d.scene
        const uniforms: Record<string, { value: unknown }> = {
          tableTex: { value: null }, effectsTex: { value: null }, liveTex: { value: null },
          sA: { value: null }, sB: { value: null }, sC: { value: null }, sD: { value: null }, sR: { value: null },
          S: { value: 1 },
        }
        let made: { prelude: string; meshes: THREE.Mesh[]; slots: Float32Array[]; dispose(): void } | undefined
        let placed: View['particles'] | undefined // the list its slots were last written from

        // The meshes of every part of the item, each placed by the prelude it was made with; undefined while
        // supershader3d has not built a part's material.
        function make(view: View) {
          const glsl = `${view.prelude.replace(/precision [^;]*;/g, '')}\n${PLACE}`
          const common = PLACED(glsl)
          const place = 'inPlace( inSlot, inPAt, inPRot, inPSize );\ntransformed = inPAt + inPTurn( inPRot, transformed * inPSize );'
          const shadowed = <M extends THREE.Material>(m: M) => {
            m.onBeforeCompile = (shader: { vertexShader: string; uniforms: Record<string, unknown> }) => {
              Object.assign(shader.uniforms, uniforms)
              shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `#include <common>\n${common}`)
                .replace('#include <begin_vertex>', `#include <begin_vertex>\n${place}`)
            }
            m.customProgramCacheKey = () => `item3d placed ${glsl}`
            return m
          }
          const depth = shadowed(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }))
          const distance = shadowed(new T.MeshDistanceMaterial())
          const materials: THREE.Material[] = []
          const meshes: THREE.Mesh[] = []
          const slots: Float32Array[] = []
          for (const part of item3d.parts(data.item) as { call: string; geometry: THREE.BufferGeometry }[]) {
            const material = plugins.supershader3d.surfaced(part.call, {
              uniforms,
              vertex: {
                common,
                beginnormal_vertex: 'inPlace( inSlot, inPAt, inPRot, inPSize );\nobjectNormal = inPTurn( inPRot, objectNormal );',
                begin_vertex: place,
              },
            }) as THREE.Material | undefined
            if (!material) {
              for (const m of materials) m.dispose()
              depth.dispose()
              distance.dispose()
              return undefined
            }
            materials.push(material)
            // the item's own geometry is item3d's, shared with every other drawing of it: this one's slots go on a copy
            const geometry = new T.InstancedBufferGeometry().copy(part.geometry as THREE.InstancedBufferGeometry)
            const own = new Float32Array(view.slots)
            geometry.setAttribute('inSlot', new T.InstancedBufferAttribute(own, 1))
            geometry.instanceCount = 0
            const mesh = new T.Mesh(geometry, material)
            mesh.name = `${data.item} ${part.call}`
            mesh.customDepthMaterial = depth
            mesh.customDistanceMaterial = distance
            mesh.castShadow = mesh.receiveShadow = true
            mesh.frustumCulled = false
            mesh.userData.moving = true
            mesh.userData.bounds = new T.Sphere(new T.Vector3(), Infinity)
            scene.add(mesh)
            meshes.push(mesh)
            slots.push(own)
          }
          return {
            prelude: view.prelude, meshes, slots,
            dispose() {
              for (const m of meshes) { m.removeFromParent(); m.geometry.dispose() }
              for (const m of materials) m.dispose()
              depth.dispose()
              distance.dispose()
            },
          }
        }

        return {
          frame(view: View) {
            // made the first frame every part's material has been built, and again should the prelude it reads by change
            if (!made || made.prelude !== view.prelude) {
              made?.dispose()
              made = make(view)
              placed = undefined
              if (!made) return
            }
            uniforms.tableTex.value = view.table
            uniforms.effectsTex.value = view.effects
            uniforms.liveTex.value = view.live
            uniforms.sA.value = view.state.A
            uniforms.sB.value = view.state.B
            uniforms.sC.value = view.state.C
            uniforms.sD.value = view.state.D
            uniforms.sR.value = view.state.R
            uniforms.S.value = view.S
            // the slots written again only when the list is a new one: gpuparticle3d hands the same list while
            // no particle of it was thrown or died
            if (placed === view.particles) return
            placed = view.particles
            made.meshes.forEach((m, i) => {
              const own = made!.slots[i]
              view.particles.forEach((p, k) => { own[k] = p.slot })
              const a = m.geometry.getAttribute('inSlot') as THREE.InstancedBufferAttribute
              a.clearUpdateRanges()
              a.addUpdateRange(0, view.particles.length)
              a.needsUpdate = true
              ;(m.geometry as THREE.InstancedBufferGeometry).instanceCount = view.particles.length
            })
          },
          dispose() {
            made?.dispose()
            made = undefined
          },
        }
      },
    },
  }
}
