// shadow3d: every shadow of the sun, in one depth map of its own cut into parts, each a square of the map with a box
// of its own along the sun, each drawn as often as what it holds changes. It has no row, no prefab and no server half.
//
// The parts, each made only where `world.shadow3d.parts` gives it, nothing standing in for one left out:
//   near   everything that casts but the hero, in a box round the camera; drawn every frame the sun gives light and
//          the camera is in no room.
//   far    what never moves (`userData.moving` not true) but the hero, in a wider box round the camera; drawn when
//          the camera has gone `step` metres from where the box was last centred, when the sun has turned `turn`
//          radians since, or when a plugin `mods.still` names says what stands still has changed (terrain3d a ring
//          made, world3d the place built or what it draws changed); kept, and read, between, so it is drawn with
//          what is new or still compiling and this frame leaves out (render3d's `whole`).
//   hero   the hero alone, in a small box on it, so its shadow is sharp; drawn every frame the sun gives light and
//          there is a hero.
//   room   everything that casts, in the box of the room the camera stands in, while that room has a way out to the
//          sky (`outside`), and `reach` metres back toward the sky; drawn every frame the camera is in such a room.
// "The sun gives light" is its colour times its intensity above nought as the frame is drawn, which world3d's look
// has already multiplied by the room's `sky`: in a room with `sky` 0 no near, far or hero part is drawn. A thing that
// moves, further off than the near box, casts no shadow of the sun.
//
// `world.shadow3d`, every key required, checked on the first frame, a key missing or out of its range throwing,
// naming it:
//   map    the side of the one depth map, texels
//   parts  { near?, far?, hero?, room? }, each { at: [x, y], texels, ... }: its square of the map, `texels` a side
//          from texel `at`; two squares that overlap, or one that runs off the map, throw naming both. near, far and
//          hero give `half` (metres across the sun from the box's middle), `near` and `far` (metres along it, from
//          the box's camera, which stands far/2 sunward of the middle), `bias` (added to the receiver's depth, as
//          three's shadow bias, handed over negated under reversed depth, render3d's `ao`) and `normalBias` (metres
//          the receiver is moved along its normal before it is looked up). near gives `blend`: metres in from its
//          box's edge over which the far part takes over, so no line shows. far gives `step` and `turn`. room gives
//          `near`, `bias` and `normalBias`, its box fitted to the room.
//          texels, half and far above 0, near at least 0 and under far, step and turn above 0, blend at least 0 and
//          under the near part's half.
//   mods   { sun, hero, room, still }, below. `sun` always; `hero` exactly when `parts.hero` is given, `room`
//          exactly when `parts.room` is, `still` (a list) exactly when `parts.far` is: a mod named with no part, or
//          a part with no mod, throws.
//
// The mods, each a browser mod asked in this plugin's `afterTick`, so a scene lists the plugin each names before
// shadow3d (checked, `ahead`), and render3d, whose `afterTick` draws, after it:
//   sun    `sun(plugins)`, the sun's DirectionalLight this frame (skydome3d's, `skydome3d.shadow3d.ts`, environment3d's,
//          `environment3d.shadow3d.ts`), or undefined before there is one. Its colour and intensity are what the
//          parts take away from; it must cast no shadow of its own (skydome3d's `off` holding "shadow", environment3d
//          with no `sun.shadow`), and one that does throws: shadow3d casts every shadow of the sun.
//   hero   `hero(plugins)`, the root of the hero's drawing this frame (a game's, as mech's `legs3d.shadow3d.ts`, or
//          anim's, the body of the seat's own `player` row), or undefined while there is none.
//   room   `room(plugins)`, `{ centre, size, turn, shape, reach, colour }`: the room the camera stands in while it has
//          `outside` (world3d's, `world3d.shadow3d.ts`), the sun's light let in through it (`colour`, its colour
//          times its strength before any room's look dims it), or undefined anywhere else.
//   still  `still(plugins)`, a number that changes when what stands still has changed (terrain3d's, world3d's).
//
// How it is drawn. When render3d draws the scene, on the scene's first `onBeforeRender` of the frame (after any hook
// already there, so what those move is drawn where this frame has it, and never inside one of theirs, such as
// lights3d's atlas), each part owed a drawing has its box fitted (`aim`: a camera looking along the sun, `half` across,
// its middle snapped to whole texels across the sun, so the edges do not crawl; the room's box fitted to the room's
// corners) and its casters drawn into its square of the map, depth only, each mesh in its own `customDepthMaterial`
// where it has one, else in shadow3d's, side, alpha test, clipping and displacement as three's own shadow takes them,
// and everything else drawn as nothing. The map is a depth texture built as three builds a directional light's,
// compared, filtered linear for render3d's `soft` shadows and nearest for `hard`. With render3d's `shadows` at `none`,
// or the switch off, nothing is drawn and the splice changes nothing.
//
// Every dressed material that takes light (`?lights_fragment_begin`: Lambert, Phong, standard, physical, toon) is
// spliced under `shadow3d`, with one sampler, `uShadow3dMap`. Three lights a fragment by the sun with no shadow; the
// splice takes away the share the parts hide: the least of the near (mixed into the far over the near box's `blend`),
// the far and the hero that hold it, s, and the sun again through three's own `RE_Direct`, its colour times s − 1.
// Where no part holds a fragment nothing more is run. In a room with `outside`, a fragment standing in the room's
// shape (its box, or its cylinder's ellipse, a centimetre in from its walls and past its foot and top) takes the
// room's `colour` through `RE_Direct` times the room part's shadow at it, so the outside light lands where the windows
// and outside doors let it in and nowhere outside the room.
//
// `on(v)` is its debug switch, on at the start. `box(v)` draws every part's box as a yellow wire on render3d's scene.
// `parts()` is a probe: for each part given, its camera, its lookup matrix, whether it was drawn this frame and how
// many times in all; none before the first frame. `close` takes every hook off and disposes what it made.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { ahead, mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'

export const PARTS = ['near', 'far', 'hero', 'room'] as const
export type Part = (typeof PARTS)[number]
type Square = { at: [number, number]; texels: number }
export type Box = Square & { half: number; near: number; far: number; bias: number; normalBias: number }
export type Settings = {
  map: number
  parts: { near?: Box & { blend: number }; far?: Box & { step: number; turn: number }; hero?: Box; room?: Square & { near: number; bias: number; normalBias: number } }
  mods: { sun: string; hero?: string; room?: string; still?: string | string[] }
}
export type Sun = (plugins: Plugins) => THREE.DirectionalLight | undefined
export type Hero = (plugins: Plugins) => THREE.Object3D | undefined
export type Room = { centre: number[]; size: number[]; turn: number; shape: string; reach: number; colour: THREE.Color }
export type RoomOf = (plugins: Plugins) => Room | undefined
export type Still = (plugins: Plugins) => number

// each part's numbers past its square
const NUMBERS: Record<Part, string[]> = {
  near: ['half', 'near', 'far', 'bias', 'normalBias', 'blend'],
  far: ['half', 'near', 'far', 'bias', 'normalBias', 'step', 'turn'],
  hero: ['half', 'near', 'far', 'bias', 'normalBias'],
  room: ['near', 'bias', 'normalBias'],
}
// the mod each part needs
const NEEDS: Record<Part, keyof Settings['mods'] | undefined> = { near: undefined, far: 'still', hero: 'hero', room: 'room' }
// a part's place in the splice's arrays
const AT: Record<Part, number> = { near: 0, far: 1, hero: 2, room: 3 }

const whole = (v: unknown) => typeof v === 'number' && Number.isInteger(v)

// `world.shadow3d` as the scene gives it, every key checked.
export function settings(world: Record<string, any>): Settings {
  const b = world.shadow3d
  if (!b) throw new Error('the scene names shadow3d but gives no world.shadow3d')
  for (const k of Object.keys(b)) if (!['map', 'parts', 'mods'].includes(k)) throw new Error(`shadow3d has no ${k}; world.shadow3d gives map, parts and mods`)
  if (!whole(b.map) || !(b.map > 0)) throw new Error(`shadow3d map is ${JSON.stringify(b.map)}, not a whole number above 0`)
  if (!b.parts || typeof b.parts !== 'object') throw new Error('shadow3d gives no parts')
  const given = Object.keys(b.parts) as Part[]
  for (const name of given) {
    if (!PARTS.includes(name)) throw new Error(`shadow3d has no part ${name}; its parts are ${PARTS.join(', ')}`)
    const p = b.parts[name]
    const at = `shadow3d parts.${name}`
    if (!Array.isArray(p.at) || p.at.length !== 2 || !p.at.every((v: unknown) => whole(v) && (v as number) >= 0)) throw new Error(`${at}.at is ${JSON.stringify(p.at)}, not [x, y] of whole texels`)
    if (!whole(p.texels) || !(p.texels > 0)) throw new Error(`${at}.texels is ${JSON.stringify(p.texels)}, not a whole number above 0`)
    for (const k of NUMBERS[name]) {
      if (p[k] === undefined) throw new Error(`${at}.${k} is missing`)
      if (typeof p[k] !== 'number' || !Number.isFinite(p[k])) throw new Error(`${at}.${k} is ${JSON.stringify(p[k])}, not a number`)
    }
    for (const k of ['half', 'far', 'step', 'turn']) if (NUMBERS[name].includes(k) && !(p[k] > 0)) throw new Error(`${at}.${k} is ${p[k]}, not above 0`)
    if (!(p.near >= 0 && (p.far === undefined || p.near < p.far))) throw new Error(`${at}.near is ${p.near}, not from 0 to under far ${p.far}`)
    if (p.at[0] + p.texels > b.map || p.at[1] + p.texels > b.map) throw new Error(`${at} runs off the map: ${p.texels} texels from [${p.at}], on a map of ${b.map}`)
  }
  if (b.parts.near && !(b.parts.near.blend >= 0 && b.parts.near.blend < b.parts.near.half)) throw new Error(`shadow3d parts.near.blend is ${b.parts.near.blend}, not from 0 to under its half ${b.parts.near.half}`)
  for (const [i, a] of given.entries()) for (const c of given.slice(i + 1)) {
    const p = b.parts[a], q = b.parts[c]
    if (p.at[0] < q.at[0] + q.texels && q.at[0] < p.at[0] + p.texels && p.at[1] < q.at[1] + q.texels && q.at[1] < p.at[1] + p.texels) throw new Error(`shadow3d parts.${a} and parts.${c} overlap on the map`)
  }
  if (!b.mods?.sun) throw new Error('shadow3d needs world.shadow3d.mods.sun')
  for (const name of PARTS) {
    const need = NEEDS[name]
    if (!need) continue
    const named = b.mods[need] !== undefined && b.mods[need] !== null && !(Array.isArray(b.mods[need]) && !b.mods[need].length)
    if (b.parts[name] && !named) throw new Error(`shadow3d parts.${name} needs world.shadow3d.mods.${need}`)
    if (!b.parts[name] && named) throw new Error(`shadow3d names world.shadow3d.mods.${need}, and gives no parts.${name}`)
  }
  return b
}

const COMMON = /* glsl */ `
uniform highp sampler2DShadow uShadow3dMap;
uniform float uShadow3dSun;
uniform mat4 uShadow3dMatrix[ 4 ];
uniform vec4 uShadow3dSquare[ 4 ];
uniform vec2 uShadow3dBias[ 4 ];
uniform float uShadow3dOn[ 4 ];
uniform vec2 uShadow3dBlend;
uniform float uShadow3dTexel;
uniform float uShadow3dRadius;
uniform vec3 uShadow3dColour;
uniform vec3 uShadow3dWay;
uniform float uShadow3dRoom;
uniform float uShadow3dRound;
uniform vec3 uShadow3dCentre;
uniform vec3 uShadow3dHalf;
uniform vec2 uShadow3dTurn;
uniform vec3 uShadow3dRoomColour;
float shadow3dNoise( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec2 shadow3dDisk( int k, float phi ) {
  float r = sqrt( ( float( k ) + 0.5 ) / 5.0 );
  float a = float( k ) * 2.399963229728653 + phi;
  return vec2( cos( a ), sin( a ) ) * r;
}
// part i's shadow at world point w (its normal n), into s, and where w stands across its box into at (0 to 1 each
// way); false where its box does not hold w
bool shadow3dPart( int i, vec3 w, vec3 n, out float s, out vec2 at ) {
  s = 1.0;
  at = vec2( 0.0 );
  if ( uShadow3dOn[ i ] < 0.5 ) return false;
  vec4 c = uShadow3dMatrix[ i ] * vec4( w + n * uShadow3dBias[ i ].y, 1.0 );
  vec4 q = uShadow3dSquare[ i ];
  at = ( c.xy - q.xy ) / q.zw;
  if ( at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || c.z < 0.0 || c.z > 1.0 ) return false;
  float z = c.z + uShadow3dBias[ i ].x;
  float phi = shadow3dNoise( gl_FragCoord.xy ) * 6.283185307;
  vec2 lo = q.xy + 0.5 * uShadow3dTexel, hi = q.xy + q.zw - 0.5 * uShadow3dTexel;
  float sum = 0.0;
  for ( int k = 0; k < 5; k ++ ) sum += texture( uShadow3dMap, vec3( clamp( c.xy + shadow3dDisk( k, phi ) * uShadow3dRadius, lo, hi ), z ) );
  s = sum * 0.2;
  return true;
}
// whether world point w stands in the room's shape, turned back from its own axes as world3d.rooms.ts's holds turns
bool shadow3dIn( vec3 w ) {
  vec3 d = w - uShadow3dCentre;
  if ( abs( d.y ) >= uShadow3dHalf.y ) return false;
  float u = d.x * uShadow3dTurn.x - d.z * uShadow3dTurn.y;
  float v = d.x * uShadow3dTurn.y + d.z * uShadow3dTurn.x;
  if ( uShadow3dRound > 0.5 ) return ( u / uShadow3dHalf.x ) * ( u / uShadow3dHalf.x ) + ( v / uShadow3dHalf.z ) * ( v / uShadow3dHalf.z ) < 1.0;
  return abs( u ) < uShadow3dHalf.x && abs( v ) < uShadow3dHalf.z;
}
`

// After three's lights: the sun again, times s − 1, where the parts hide it; the room's light, shadowed, in the room.
const LIGHT = /* glsl */ `
#if defined( RE_Direct )
  if ( receiveShadow ) {
    vec3 s3Normal = inverseTransformDirection( geometryNormal, viewMatrix );
    if ( uShadow3dSun > 0.5 ) {
      float s3 = 1.0, s3Near, s3Far, s3Hero;
      vec2 s3At, s3Unused;
      bool s3InNear = shadow3dPart( 0, vDressWorld, s3Normal, s3Near, s3At );
      float s3Edge = min( min( s3At.x, 1.0 - s3At.x ), min( s3At.y, 1.0 - s3At.y ) ) * uShadow3dBlend.x;
      float s3Mix = s3InNear ? ( uShadow3dBlend.y > 0.0 ? clamp( s3Edge / uShadow3dBlend.y, 0.0, 1.0 ) : 1.0 ) : 0.0;
      if ( s3Mix < 1.0 && shadow3dPart( 1, vDressWorld, s3Normal, s3Far, s3Unused ) ) s3 = s3Far;
      if ( s3InNear ) s3 = mix( s3, s3Near, s3Mix );
      if ( shadow3dPart( 2, vDressWorld, s3Normal, s3Hero, s3Unused ) ) s3 = min( s3, s3Hero );
      if ( s3 < 1.0 ) {
        IncidentLight s3Light;
        s3Light.direction = normalize( ( viewMatrix * vec4( uShadow3dWay, 0.0 ) ).xyz );
        s3Light.color = uShadow3dColour * ( s3 - 1.0 );
        s3Light.visible = true;
        RE_Direct( s3Light, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
    if ( uShadow3dRoom > 0.5 && shadow3dIn( vDressWorld ) ) {
      float s3Room;
      vec2 s3RoomAt;
      shadow3dPart( 3, vDressWorld, s3Normal, s3Room, s3RoomAt );
      if ( s3Room > 0.0 ) {
        IncidentLight s3Light;
        s3Light.direction = normalize( ( viewMatrix * vec4( uShadow3dWay, 0.0 ) ).xyz );
        s3Light.color = uShadow3dRoomColour * s3Room;
        s3Light.visible = true;
        RE_Direct( s3Light, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
  }
#endif
`

// a fragment's way in from the room's outside it must stand to be in the room, metres
const INSET = 0.01

type State = { camera: THREE.OrthographicCamera; matrix: THREE.Matrix4; drawn: boolean; times: number; wire: THREE.LineSegments; at?: THREE.Vector3; toward?: THREE.Vector3; still?: number[] }
type Material = THREE.Material & { shadowSide: THREE.Side | null; alphaMap?: THREE.Texture | null; alphaTest: number; map?: THREE.Texture | null; displacementMap?: THREE.Texture | null; displacementScale?: number; displacementBias?: number; wireframe?: boolean; wireframeLinewidth?: number; linewidth?: number }

export function shadow3d() {
  let on = true
  let boxed = false
  let made: {
    T: typeof THREE
    scene: THREE.Scene
    proxy: THREE.Scene
    depth: THREE.MeshDepthMaterial
    none: THREE.MeshBasicMaterial
    uniforms: Record<string, THREE.IUniform>
    before: THREE.Scene['onBeforeRender']
    hook: THREE.Scene['onBeforeRender']
    states: Map<Part, State>
  } | undefined
  let target: { map: number; soft: boolean; reversed: boolean; rt: THREE.WebGLRenderTarget } | undefined
  let s: Settings | undefined
  let sun: THREE.DirectionalLight | undefined
  let hero: THREE.Object3D | undefined
  let room: Room | undefined
  let still: number[] = []
  let eye: THREE.Camera | undefined
  let drawn = true
  let busy = false
  // each material's own depth material for the parts, three's rules laid on it each frame
  const variants = new Map<THREE.Material, THREE.MeshDepthMaterial>()
  const forget = (e: { target: THREE.Material }) => {
    variants.get(e.target)?.dispose()
    variants.delete(e.target)
    e.target.removeEventListener('dispose', forget as never)
  }

  // The map's target, made again when its size, its kind or the depth's way round changes; every part owed again.
  function targetFor(renderer: THREE.WebGLRenderer, map: number) {
    const T = made!.T
    const soft = renderer.shadowMap.type === T.PCFShadowMap || renderer.shadowMap.type === T.PCFSoftShadowMap
    const reversed = renderer.state.buffers.depth.getReversed()
    if (target && target.map === map && target.soft === soft && target.reversed === reversed) return target
    target?.rt.dispose()
    const depthTexture = new T.DepthTexture(map, map, T.UnsignedIntType)
    depthTexture.minFilter = depthTexture.magFilter = soft ? T.LinearFilter : T.NearestFilter
    depthTexture.compareFunction = reversed ? T.GreaterEqualCompare : T.LessEqualCompare
    const rt = new T.WebGLRenderTarget(map, map, { depthBuffer: true, depthTexture })
    rt.texture.name = 'shadow3d'
    target = { map, soft, reversed, rt }
    for (const st of made!.states.values()) { st.at = undefined; st.toward = undefined; st.still = undefined }
    ;(made!.uniforms.uShadow3dOn.value as number[]).fill(0)
    return target
  }

  // A part's box: a camera `hx` by `hy` across the sun (`toward`, unit, toward it), standing `back` metres sunward of
  // `centre`, seeing from `near` to `far` along it; with `texels`, its middle snapped to whole texels across the sun.
  function aim(cam: THREE.OrthographicCamera, toward: THREE.Vector3, centre: THREE.Vector3, hx: number, hy: number, back: number, near: number, far: number, texels?: number) {
    const T = made!.T
    const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3()
    new T.Matrix4().lookAt(toward, new T.Vector3(), cam.up).extractBasis(X, Y, Z)
    const mid = centre.clone()
    if (texels) {
      const texel = (2 * hx) / texels
      const snap = (v: number) => Math.round(v / texel) * texel
      mid.copy(X.clone().multiplyScalar(snap(centre.dot(X)))).add(Y.clone().multiplyScalar(snap(centre.dot(Y)))).add(Z.clone().multiplyScalar(centre.dot(Z)))
    }
    cam.left = -hx
    cam.right = hx
    cam.bottom = -hy
    cam.top = hy
    cam.near = near
    cam.far = far
    cam.position.copy(mid).addScaledVector(toward, back)
    cam.lookAt(mid)
    cam.updateMatrixWorld()
    ;(cam as THREE.OrthographicCamera & { _reversedDepth: boolean })._reversedDepth = target!.reversed
    cam.updateProjectionMatrix()
  }

  // The depth material a caster is drawn in for a part, as three's own shadow picks it (`WebGLShadowMap`'s
  // `getDepthMaterial`): its `customDepthMaterial` where it has one, else one of shadow3d's for its material.
  function depthOf(o: THREE.Object3D, m: Material): THREE.Material {
    const T = made!.T
    const custom = (o as THREE.Mesh).customDepthMaterial as Material | undefined
    let r = custom
    if (!r) {
      r = variants.get(m) as unknown as Material | undefined
      if (!r) {
        r = made!.depth.clone() as unknown as Material
        variants.set(m, r as unknown as THREE.MeshDepthMaterial)
        m.addEventListener('dispose', forget as never)
      }
    }
    const FLIP = { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide } as Record<number, THREE.Side>
    r.visible = m.visible
    r.wireframe = m.wireframe
    r.side = m.shadowSide !== null && m.shadowSide !== undefined ? m.shadowSide : FLIP[m.side]
    r.alphaMap = m.alphaMap
    r.alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest
    r.map = m.map
    r.clipShadows = m.clipShadows
    r.clippingPlanes = m.clippingPlanes
    r.clipIntersection = m.clipIntersection
    r.displacementMap = m.displacementMap
    r.displacementScale = m.displacementScale
    r.displacementBias = m.displacementBias
    r.wireframeLinewidth = m.wireframeLinewidth
    r.linewidth = m.linewidth
    return r
  }

  // Whether the far part is owed a drawing this frame: the sun giving light, and the camera gone too far, the sun turned
  // too far or what stands still changed since it was last drawn.
  function farOwed(): boolean {
    const { T, states } = made!
    const p = s?.parts.far, far = states.get('far')!
    if (!p || !on || !sun || !eye || !(sun.intensity * Math.max(sun.color.r, sun.color.g, sun.color.b) > 0)) return false
    const at = new T.Vector3().setFromMatrixPosition(eye.matrixWorld)
    const toward = new T.Vector3().setFromMatrixPosition(sun.matrixWorld).sub(new T.Vector3().setFromMatrixPosition(sun.target.matrixWorld)).normalize()
    return !far.at || far.at.distanceTo(at) > p.step || far.toward!.angleTo(toward) > p.turn || far.still!.length !== still.length || far.still!.some((n, i) => n !== still[i])
  }

  // The parts owed a drawing this frame, drawn; the splice's uniforms set from them.
  function draw(renderer: THREE.WebGLRenderer) {
    const { T, scene, proxy, none, uniforms: u, states } = made!
    const on4 = u.uShadow3dOn.value as number[]
    u.uShadow3dSun.value = 0
    u.uShadow3dRoom.value = 0
    for (const [name, st] of states) {
      st.drawn = false
      st.wire.visible = false
      if (name !== 'far') on4[AT[name]] = 0
    }
    if (!on || !s || !sun || !eye || !renderer.shadowMap.enabled) return
    const t = targetFor(renderer, s.map)
    const toward = new T.Vector3().setFromMatrixPosition(sun.matrixWorld).sub(new T.Vector3().setFromMatrixPosition(sun.target.matrixWorld)).normalize()
    const lit = sun.intensity * Math.max(sun.color.r, sun.color.g, sun.color.b) > 0
    const at = new T.Vector3().setFromMatrixPosition(eye.matrixWorld)
    const p = s.parts
    // the parts owed a drawing
    const owed: Part[] = []
    if (p.hero && lit && hero) owed.push('hero')
    if (p.near && lit && !room) owed.push('near')
    if (farOwed()) owed.push('far')
    if (p.room && room) owed.push('room')
    // the casters, each with its own depth material; everything else drawn as nothing
    const heroes = new Set<THREE.Object3D>()
    if (hero && p.hero) hero.traverse(o => heroes.add(o))
    const worn = new Map<THREE.Object3D, THREE.Material | THREE.Material[]>()
    const depths = new Map<THREE.Object3D, THREE.Material | THREE.Material[]>()
    if (owed.length) {
      scene.traverseVisible(o => {
        const m = (o as THREE.Mesh).material as Material | Material[] | undefined
        if (!m) return
        worn.set(o, m)
        const casts = o.castShadow && ((o as THREE.Mesh).isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints)
        if (casts) depths.set(o, Array.isArray(m) ? m.map(x => depthOf(o, x)) : depthOf(o, m))
        ;(o as THREE.Mesh).material = none
      })
    }
    const holds: Record<Part, (o: THREE.Object3D) => boolean> = {
      hero: o => heroes.has(o),
      near: o => !heroes.has(o),
      far: o => !heroes.has(o) && o.userData.moving !== true,
      room: () => true,
    }
    const was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel()
    const clear = renderer.autoClear
    try {
      renderer.autoClear = false
      for (const name of owed) {
        const st = states.get(name)!
        const cam = st.camera
        cam.layers.mask = eye.layers.mask
        if (name === 'room') {
          const r = room!
          const centre = new T.Vector3().fromArray(r.centre)
          const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3()
          new T.Matrix4().lookAt(toward, new T.Vector3(), cam.up).extractBasis(X, Y, Z)
          const c = Math.cos(r.turn), sn = Math.sin(r.turn)
          const [a, h, b] = [r.size[0] / 2, r.size[1] / 2, r.size[2] / 2]
          const corner = new T.Vector3()
          let x = 0, y = 0, lo = Infinity, hi = -Infinity
          for (const i of [-a, a]) for (const k of [-b, b]) for (const up of [-h, h]) {
            // a corner of the room's shape, turned back from its own axes into the world's (world3d.rooms.ts, `holds`)
            corner.set(i * c + k * sn, up, -i * sn + k * c)
            x = Math.max(x, Math.abs(corner.dot(X)))
            y = Math.max(y, Math.abs(corner.dot(Y)))
            lo = Math.min(lo, corner.dot(toward))
            hi = Math.max(hi, corner.dot(toward))
          }
          aim(cam, toward, centre, x, y, r.reach + hi, p.room!.near, r.reach + hi - lo)
        } else {
          const b = p[name]!
          aim(cam, toward, name === 'hero' ? new T.Vector3().setFromMatrixPosition(hero!.matrixWorld) : at, b.half, b.half, b.far / 2, b.near, b.far, b.texels)
        }
        const sq = p[name]!
        for (const [o, d] of depths) (o as THREE.Mesh).material = holds[name](o) ? d : none
        t.rt.viewport.set(sq.at[0], sq.at[1], sq.texels, sq.texels)
        t.rt.scissor.set(sq.at[0], sq.at[1], sq.texels, sq.texels)
        t.rt.scissorTest = true
        renderer.setRenderTarget(t.rt)
        renderer.clear(false, true, false)
        renderer.render(proxy, cam)
        // the lookup: world to the part's square of the map, its depth 0 to 1 along the sun
        const k = sq.texels / s.map, ox = sq.at[0] / s.map, oy = sq.at[1] / s.map
        st.matrix.set(0.5 * k, 0, 0, 0.5 * k + ox, 0, 0.5 * k, 0, 0.5 * k + oy, 0, 0, t.reversed ? 1 : 0.5, t.reversed ? 0 : 0.5, 0, 0, 0, 1)
        st.matrix.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
        ;(u.uShadow3dSquare.value as THREE.Vector4[])[AT[name]].set(ox, oy, k, k)
        ;(u.uShadow3dBias.value as THREE.Vector2[])[AT[name]].set(t.reversed ? -sq.bias : sq.bias, sq.normalBias)
        on4[AT[name]] = 1
        st.drawn = true
        st.times++
        if (name === 'far') { st.at = at.clone(); st.toward = toward.clone(); st.still = [...still] }
        if (boxed) {
          st.wire.visible = true
          st.wire.position.copy(cam.position).addScaledVector(toward, -(cam.near + cam.far) / 2)
          st.wire.quaternion.copy(cam.quaternion)
          st.wire.scale.set(cam.right, cam.top, (cam.far - cam.near) / 2)
          st.wire.updateMatrixWorld()
        }
      }
    } finally {
      for (const [o, m] of worn) (o as THREE.Mesh).material = m
      renderer.autoClear = clear
      renderer.setRenderTarget(was, face, level)
    }
    // a kept far part's box shown too
    const far = states.get('far')
    if (boxed && far && far.at && !far.drawn) far.wire.visible = true
    u.uShadow3dMap.value = t.rt.depthTexture
    u.uShadow3dTexel.value = 1 / s.map
    u.uShadow3dRadius.value = t.soft ? 1 / s.map : 0
    if (p.near) (u.uShadow3dBlend.value as THREE.Vector2).set(2 * p.near.half, p.near.blend)
    ;(u.uShadow3dWay.value as THREE.Vector3).copy(toward)
    ;(u.uShadow3dColour.value as THREE.Color).copy(sun.color).multiplyScalar(sun.intensity)
    u.uShadow3dSun.value = lit ? 1 : 0
    if (room && on4[AT.room]) {
      u.uShadow3dRoom.value = 1
      u.uShadow3dRound.value = room.shape === 'cylinder' ? 1 : 0
      ;(u.uShadow3dCentre.value as THREE.Vector3).fromArray(room.centre)
      ;(u.uShadow3dHalf.value as THREE.Vector3).set(room.size[0] / 2 - INSET, room.size[1] / 2 + INSET, room.size[2] / 2 - INSET)
      ;(u.uShadow3dTurn.value as THREE.Vector2).set(Math.cos(room.turn), Math.sin(room.turn))
      ;(u.uShadow3dRoomColour.value as THREE.Color).copy(room.colour)
    }
  }

  function build(plugins: Plugins) {
    const T: typeof THREE = plugins.render3d.THREE
    const scene: THREE.Scene = plugins.render3d.scene
    const n = (v: unknown) => ({ value: v })
    const four = <V>(make: () => V) => [make(), make(), make(), make()]
    const uniforms: Record<string, THREE.IUniform> = {
      uShadow3dMap: n(null), uShadow3dSun: n(0), uShadow3dMatrix: n([]), uShadow3dSquare: n(four(() => new T.Vector4())),
      uShadow3dBias: n(four(() => new T.Vector2())), uShadow3dOn: n([0, 0, 0, 0]), uShadow3dBlend: n(new T.Vector2()),
      uShadow3dTexel: n(0), uShadow3dRadius: n(0), uShadow3dColour: n(new T.Color(0, 0, 0)), uShadow3dWay: n(new T.Vector3(0, 1, 0)),
      uShadow3dRoom: n(0), uShadow3dRound: n(0), uShadow3dCentre: n(new T.Vector3()), uShadow3dHalf: n(new T.Vector3()),
      uShadow3dTurn: n(new T.Vector2(1, 0)), uShadow3dRoomColour: n(new T.Color(0, 0, 0)),
    }
    const states = new Map<Part, State>()
    const edges = new T.EdgesGeometry(new T.BoxGeometry(2, 2, 2))
    for (const name of PARTS) {
      // a part's box's wire: a cube of side 2 about its centre, scaled to the box
      const wire = new T.LineSegments(edges, new T.LineBasicMaterial({ color: 0xffd400, depthTest: false }))
      wire.visible = false
      wire.frustumCulled = false
      wire.renderOrder = 999
      wire.name = `shadow3d.${name}`
      scene.add(wire)
      states.set(name, { camera: new T.OrthographicCamera(), matrix: new T.Matrix4(), drawn: false, times: 0, wire })
    }
    uniforms.uShadow3dMatrix.value = PARTS.map(p => states.get(p)!.matrix)
    plugins.render3d.splice('shadow3d', { uniforms, fragment: { common: COMMON, '?lights_fragment_begin': LIGHT } })
    // the scene's children drawn from a scene of shadow3d's own, so no other plugin's scene hook runs for a part
    const proxy = new T.Scene()
    proxy.children = scene.children
    proxy.matrixWorldAutoUpdate = false
    const before = scene.onBeforeRender
    const hook: THREE.Scene['onBeforeRender'] = function (this: THREE.Scene, renderer, s3, camera, rt, material, group) {
      // a draw of the scene inside another hook's (lights3d's atlas, a glowmap): the frame's own comes after it
      if (busy) return before.call(this, renderer, s3, camera, rt, material, group)
      busy = true
      try {
        before.call(this, renderer, s3, camera, rt, material, group)
      } finally {
        busy = false
      }
      if (drawn) return
      drawn = true
      // the far part is kept, so it is drawn with what stands still and this frame leaves out
      if (farOwed()) plugins.render3d.whole(() => draw(renderer))
      else draw(renderer)
    }
    scene.onBeforeRender = hook
    made = {
      T, scene, proxy,
      depth: new T.MeshDepthMaterial({ colorWrite: false }),
      none: new T.MeshBasicMaterial({ visible: false }),
      uniforms, before, hook, states,
    }
  }

  return {
    afterTick(plugins: Plugins) {
      const scene = plugins.wire.scene
      const world = scene.world ?? {}
      s = settings(world)
      for (const key of ['sun', 'hero', 'room', 'still']) if (world.shadow3d.mods[key]) ahead(scene, 'shadow3d', key)
      if (!plugins.render3d?.scene) return
      if (!made) build(plugins)
      sun = mod<Sun>(world, 'shadow3d', 'sun')!(plugins)
      if (sun?.castShadow) throw new Error(`shadow3d: the sun ${world.shadow3d.mods.sun} hands casts a shadow of its own, and shadow3d casts every shadow of the sun; take the sky's own off (skydome3d's world.skydome3d.off holding "shadow", environment3d with no sun.shadow)`)
      hero = s.parts.hero ? mod<Hero>(world, 'shadow3d', 'hero')!(plugins) : undefined
      room = s.parts.room ? mod<RoomOf>(world, 'shadow3d', 'room')!(plugins) : undefined
      still = s.parts.far ? modsOf<Still>(world, 'shadow3d', 'still').map(f => f(plugins)) : []
      eye = plugins.render3d.camera as THREE.Camera | undefined
      drawn = false
    },
    on(v: boolean) {
      on = v
    },
    box(v: boolean) {
      boxed = v
      if (!v && made) for (const st of made.states.values()) st.wire.visible = false
    },
    parts() {
      if (!made || !s) return undefined
      const given = PARTS.filter(p => s!.parts[p])
      return Object.fromEntries(given.map(p => {
        const st = made!.states.get(p)!
        return [p, { camera: st.camera, matrix: st.matrix, drawn: st.drawn, times: st.times }]
      })) as Partial<Record<Part, { camera: THREE.OrthographicCamera; matrix: THREE.Matrix4; drawn: boolean; times: number }>>
    },
    uniforms: () => made?.uniforms,
    target: () => target?.rt,
    close() {
      if (!made) return
      const { scene, before, hook, depth, none, states } = made
      if (scene.onBeforeRender === hook) scene.onBeforeRender = before
      for (const st of states.values()) {
        scene.remove(st.wire)
        ;(st.wire.material as THREE.Material).dispose()
      }
      states.get('near')!.wire.geometry.dispose()
      for (const [m, d] of variants) { d.dispose(); m.removeEventListener('dispose', forget as never) }
      variants.clear()
      depth.dispose()
      none.dispose()
      target?.rt.dispose()
      target = undefined
      made = undefined
      hero = sun = room = eye = undefined
    },
  }
}
