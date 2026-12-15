// tanks3d's facts: what a tracked vehicle is, as the library's kit writes it (`<v>_tracked`, the library's
// `pro-ng/kit/modern/tanks/TANKS3D.md`), and the check every vehicle is held to.
//
// The facts are in the kit's frame: x right, y forward, z up, metres, the zero the middle of the tracks' footprint on
// the ground. tanks3d works in the hull's frame, core's 3D axes as box3dvehicle's chassis has them: +x forward, +y up,
// +z right. `hullOf([x, y, z])` is a kit point in the hull's frame, [y, z, x].
//
// `checkTracked(facts, name)` throws `tanks3d vehicle <name>: <fact> <what is wrong>` on the first fact that breaks the
// standard, and hands back the facts typed. Its rules are TANKS3D.md's "The check": every number finite; masses,
// radii, lengths, widths, thicknesses and the pitch above 0; two tracks, right (x > 0) then left (x < 0); at least 2
// wheels a side, back to front by their rest centre; each arm droop > rest > bump; the sprocket and the idler behind
// and ahead of every wheel; the turret's traverse null or min < max; the gun's elevation min < 0 < max; every name
// unique and as the standard names it; a gun only with a turret.
//
// `restCentre(arm)` and `centreAt(arm, deg)` are a wheel's centre (y, z) on its arm at rest and at an angle: pivot +
// length·(−cos a, −sin a), the angle in degrees below pointing straight back.
import * as math from '#plugins/math/math.sim.ts'

export type Mass = { mass: number; com: number[]; size: number[] }
export type Box = { at: number[]; size: number[] }
export type Arm = { pivot: number[]; length: number; rest: number; droop: number; bump: number }
export type Wheel = { name: string; kind: string; radius: number; arm: Arm }
export type Spot = { name: string; kind: string; at: number[]; radius: number }
export type Track = {
  side: 'right' | 'left'; x: number; width: number; thickness: number
  shoe: { kind: string; pitch: number }
  sprocket: Spot & { drives: boolean }; idler: Spot; wheels: Wheel[]; rollers: Spot[]
}
export type Facts = {
  hull: Mass & { kind: string; boxes: Box[]; belly: { z: number; y: number[]; x: number } }
  turret: (Mass & { kind: string; ring: number[]; traverse: number[] | null }) | null
  gun: (Mass & { kind: string; trunnion: number[]; elevation: number[] }) | null
  tracks: Track[]
}

export const hullOf = (p: number[]): number[] => [p[1], p[2], p[0]]
export const rad = (deg: number) => (deg * Math.PI) / 180

export function centreAt(arm: Arm, deg: number): number[] {
  const a = rad(deg)
  return [arm.pivot[0] - arm.length * math.cos(a), arm.pivot[1] - arm.length * math.sin(a)]
}
export const restCentre = (arm: Arm) => centreAt(arm, arm.rest)

export function checkTracked(facts: any, name: string): Facts {
  const no = (fact: string, why: string): never => { throw new Error(`tanks3d vehicle ${name}: ${fact} ${why}`) }
  const num = (v: any, fact: string) => { if (typeof v !== 'number' || !Number.isFinite(v)) no(fact, `${JSON.stringify(v)} is not a number`); return v as number }
  const pos = (v: any, fact: string) => { if (num(v, fact) <= 0) no(fact, `${v} is not above 0`); return v as number }
  const vec = (v: any, n: number, fact: string) => {
    if (!Array.isArray(v) || v.length !== n) no(fact, `${JSON.stringify(v)} is not ${n} numbers`)
    v.forEach((x: any, i: number) => num(x, `${fact}[${i}]`))
  }
  const str = (v: any, fact: string) => { if (typeof v !== 'string' || !v) no(fact, `${JSON.stringify(v)} is not a name`) }
  const mass = (m: any, fact: string) => {
    if (!m || typeof m !== 'object') no(fact, 'is missing')
    str(m.kind, `${fact}.kind`)
    pos(m.mass, `${fact}.mass`)
    vec(m.com, 3, `${fact}.com`)
    vec(m.size, 3, `${fact}.size`)
    m.size.forEach((s: number, i: number) => pos(s, `${fact}.size[${i}]`))
  }
  if (!facts || typeof facts !== 'object') no('facts', 'are missing')
  mass(facts.hull, 'hull')
  if (!Array.isArray(facts.hull.boxes) || !facts.hull.boxes.length) no('hull.boxes', 'are missing')
  facts.hull.boxes.forEach((b: any, i: number) => {
    vec(b?.at, 3, `hull.boxes[${i}].at`)
    vec(b?.size, 3, `hull.boxes[${i}].size`)
    b.size.forEach((s: number, j: number) => pos(s, `hull.boxes[${i}].size[${j}]`))
  })
  const belly = facts.hull.belly
  if (!belly) no('hull.belly', 'is missing')
  pos(belly.z, 'hull.belly.z')
  pos(belly.x, 'hull.belly.x')
  vec(belly.y, 2, 'hull.belly.y')
  if (!(belly.y[0] < belly.y[1])) no('hull.belly.y', `${JSON.stringify(belly.y)} does not run back to front`)

  if (facts.gun && !facts.turret) no('gun', 'has no turret to stand on')
  if (facts.turret) {
    mass(facts.turret, 'turret')
    vec(facts.turret.ring, 3, 'turret.ring')
    const t = facts.turret.traverse
    if (t !== null) {
      vec(t, 2, 'turret.traverse')
      if (!(t[0] < t[1])) no('turret.traverse', `${JSON.stringify(t)} is not min < max`)
    }
  }
  if (facts.gun) {
    mass(facts.gun, 'gun')
    vec(facts.gun.trunnion, 3, 'gun.trunnion')
    vec(facts.gun.elevation, 2, 'gun.elevation')
    const [lo, hi] = facts.gun.elevation
    if (!(lo < 0 && 0 < hi)) no('gun.elevation', `${JSON.stringify(facts.gun.elevation)} is not min < 0 < max`)
  }

  if (!Array.isArray(facts.tracks) || facts.tracks.length !== 2) no('tracks', 'are not two, right then left')
  const names = new Set<string>()
  const named = (n: any, want: string, fact: string) => {
    if (n !== want) no(`${fact}.name`, `${JSON.stringify(n)} is not ${JSON.stringify(want)}`)
    if (names.has(n)) no(`${fact}.name`, `${n} is named twice`)
    names.add(n)
  }
  const spot = (s: any, fact: string) => {
    if (!s) no(fact, 'is missing')
    str(s.kind, `${fact}.kind`)
    vec(s.at, 2, `${fact}.at`)
    pos(s.radius, `${fact}.radius`)
  }
  ;(['right', 'left'] as const).forEach((side, i) => {
    const t = facts.tracks[i], f = `tracks[${i}]`
    if (!t || t.side !== side) no(`${f}.side`, `${JSON.stringify(t?.side)} is not ${side}`)
    num(t.x, `${f}.x`)
    if (side === 'right' ? !(t.x > 0) : !(t.x < 0)) no(`${f}.x`, `${t.x} is not on the ${side}`)
    pos(t.width, `${f}.width`)
    pos(t.thickness, `${f}.thickness`)
    str(t.shoe?.kind, `${f}.shoe.kind`)
    pos(t.shoe?.pitch, `${f}.shoe.pitch`)
    spot(t.sprocket, `${f}.sprocket`)
    named(t.sprocket.name, `${side} sprocket`, `${f}.sprocket`)
    if (t.sprocket.drives !== true) no(`${f}.sprocket.drives`, 'is not true')
    spot(t.idler, `${f}.idler`)
    named(t.idler.name, `${side} idler`, `${f}.idler`)
    if (!Array.isArray(t.wheels) || t.wheels.length < 2) no(`${f}.wheels`, 'are fewer than 2')
    let last = -Infinity
    t.wheels.forEach((w: any, k: number) => {
      const g = `${f}.wheels[${k}]`
      str(w?.kind, `${g}.kind`)
      named(w.name, `${side} wheel ${k + 1}`, g)
      pos(w.radius, `${g}.radius`)
      const a = w.arm
      if (!a) no(`${g}.arm`, 'is missing')
      vec(a.pivot, 2, `${g}.arm.pivot`)
      pos(a.length, `${g}.arm.length`)
      num(a.rest, `${g}.arm.rest`)
      num(a.droop, `${g}.arm.droop`)
      num(a.bump, `${g}.arm.bump`)
      if (!(a.droop > a.rest && a.rest > a.bump)) no(`${g}.arm`, `droop ${a.droop}, rest ${a.rest}, bump ${a.bump} is not droop > rest > bump`)
      const y = restCentre(a)[0]
      if (!(y > last)) no(`${g}`, `stands at y ${y}, not ahead of the wheel behind it: wheels run back to front`)
      last = y
    })
    const ys = t.wheels.map((w: Wheel) => restCentre(w.arm)[0])
    if (!(t.sprocket.at[0] < Math.min(...ys) || t.sprocket.at[0] > Math.max(...ys))) no(`${f}.sprocket.at`, 'is not at an end of the track')
    if (!(t.idler.at[0] < Math.min(...ys) || t.idler.at[0] > Math.max(...ys))) no(`${f}.idler.at`, 'is not at an end of the track')
    if ((t.sprocket.at[0] < Math.min(...ys)) === (t.idler.at[0] < Math.min(...ys))) no(`${f}.idler.at`, 'is at the same end as the sprocket')
    if (!Array.isArray(t.rollers)) no(`${f}.rollers`, 'are missing')
    t.rollers.forEach((r: any, k: number) => {
      spot(r, `${f}.rollers[${k}]`)
      named(r.name, `${side} roller ${k + 1}`, `${f}.rollers[${k}]`)
    })
  })
  return facts as Facts
}
