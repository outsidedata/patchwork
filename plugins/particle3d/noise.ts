// A still field of numbers over space for the force generators of particle3d and particle2d:
// `noise(x, y, z)` is a smooth value from -1 to 1 at that point, the same on every page and every run,
// changing over about one unit. A force generator's entry samples it at a particle's place times its
// `noiseFrequency`, and scales its force by 1 + `noiseAmplitude` times what it reads there, so particles
// flying through feel the force stronger in some places and weaker in others (particle3d's header and
// particle2d's, Force generators). particle2d reads it on the plane z = 0.
//
// It is value noise: a number rolled for each whole point of space by hashing its three coordinates,
// and between them a blend of the eight round a point, eased so the field has no creases at the whole
// points.
//
// `curl(x, y, z)` is a still field of pushes over the same space: a vector [x, y, z] at that point, the
// same on every page and every run, changing over about one unit. It is the curl of three such noise
// fields, so it neither gathers the particles it carries to a point nor spreads them from one: they are
// turned and folded, as smoke in moving air is. A force generator's entry pushes a particle along it,
// `turbulence` metres a second a second hard. `curl2(x, y)` is the same on a plane, particle2d's: a
// vector [x, y] at that point, the curl of the noise on the plane z = 0 read a little off the whole
// points, which runs along the noise's lines of one value and so neither gathers nor spreads what it
// carries either.
//
// particle3d's `turbulence` reads the curl from a table: `curlTable()` is the curl of the same three noise
// fields, each made to repeat every 16 units, read at four points a unit along x, y and z, made the first
// time it is asked for and the same one handed back after; `curlFrom(table, out, x, y, z)` is the push at
// a point, a blend of the eight entries round it, which repeats every 16 units. `noise`, `curl`, `curlInto`
// and `curl2` read no table and hand back what they always did.

// A number from -1 to 1 for the whole point i, j, k, the same every time.
const hash = (i: number, j: number, k: number) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return ((h >>> 0) / 4294967295) * 2 - 1
}
// Eased from 0 to 1, flat at both ends.
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const u = ease(x - i), v = ease(y - j), w = ease(z - k)
  const edge = (dj: number, dk: number) => lerp(hash(i, j + dj, k + dk), hash(i + 1, j + dj, k + dk), u)
  return lerp(lerp(edge(0, 0), edge(1, 0), v), lerp(edge(0, 1), edge(1, 1), v), w)
}

// How fast `ease` rises at t.
const rise = (t: number) => 30 * t * t * (t - 1) * (t - 1)
// How fast the noise changes at a point along x, y and z, written into `out` from `o`. With `every`, the
// noise is one that repeats every that many units: its whole points are counted round from 0 again.
const slope = (x: number, y: number, z: number, out: number[], o: number, every = 0) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const fx = x - i, fy = y - j, fz = z - k
  const u = ease(fx), v = ease(fy), w = ease(fz)
  const round = (n: number) => (every ? n - every * Math.floor(n / every) : n)
  const i0 = round(i), i1 = round(i + 1), j0 = round(j), j1 = round(j + 1), k0 = round(k), k1 = round(k + 1)
  const a = hash(i0, j0, k0), b = hash(i1, j0, k0), c = hash(i0, j1, k0), d = hash(i1, j1, k0)
  const e = hash(i0, j0, k1), f = hash(i1, j0, k1), g = hash(i0, j1, k1), h = hash(i1, j1, k1)
  const near = lerp(a, b, u), far = lerp(c, d, u), near1 = lerp(e, f, u), far1 = lerp(g, h, u)
  out[o] = rise(fx) * lerp(lerp(b - a, d - c, v), lerp(f - e, h - g, v), w)
  out[o + 1] = rise(fy) * lerp(far - near, far1 - near1, w)
  out[o + 2] = rise(fz) * (lerp(near1, far1, v) - lerp(near, far, v))
}
// The three slopes a curl reads, kept from call to call.
const slopes = [0, 0, 0, 0, 0, 0, 0, 0, 0]

// The curl of three noise fields, the second and third the first read far off it, written into `out`;
// with `every`, of three that repeat every that many units.
export function curlInto(out: number[], x: number, y: number, z: number, every = 0): number[] {
  const s = slopes
  slope(x, y, z, s, 0, every)
  slope(x + 31.4, y - 17.2, z + 8.9, s, 3, every)
  slope(x - 12.7, y + 43.1, z + 27.6, s, 6, every)
  out[0] = s[7] - s[5]
  out[1] = s[2] - s[6]
  out[2] = s[3] - s[1]
  return out
}

// The table particle3d's turbulence is read from: the curl that repeats every `EVERY` units, at `PER` points
// a unit, `SIDE` along each of x, y and z, three numbers a point.
const EVERY = 16, PER = 4, SIDE = EVERY * PER
let table: Float32Array | undefined
export function curlTable(): Float32Array {
  if (table) return table
  table = new Float32Array(SIDE * SIDE * SIDE * 3)
  const c = [0, 0, 0]
  for (let k = 0, o = 0; k < SIDE; k++)
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++, o += 3) {
        curlInto(c, i / PER, j / PER, k / PER, EVERY)
        table[o] = c[0]
        table[o + 1] = c[1]
        table[o + 2] = c[2]
      }
  return table
}
// The push at a point, read from the table into `out`: a blend of the eight entries round it.
export function curlFrom(t: Float32Array, out: number[], x: number, y: number, z: number): number[] {
  const gx = x * PER, gy = y * PER, gz = z * PER
  const fi = Math.floor(gx), fj = Math.floor(gy), fk = Math.floor(gz)
  const u = gx - fi, v = gy - fj, w = gz - fk
  const i0 = fi - SIDE * Math.floor(fi / SIDE), j0 = fj - SIDE * Math.floor(fj / SIDE), k0 = fk - SIDE * Math.floor(fk / SIDE)
  const i1 = (i0 + 1) % SIDE, j1 = (j0 + 1) % SIDE, k1 = (k0 + 1) % SIDE
  const a = 3 * (i0 + SIDE * (j0 + SIDE * k0)), b = 3 * (i1 + SIDE * (j0 + SIDE * k0)), c = 3 * (i0 + SIDE * (j1 + SIDE * k0)), d = 3 * (i1 + SIDE * (j1 + SIDE * k0))
  const e = 3 * (i0 + SIDE * (j0 + SIDE * k1)), f = 3 * (i1 + SIDE * (j0 + SIDE * k1)), g = 3 * (i0 + SIDE * (j1 + SIDE * k1)), h = 3 * (i1 + SIDE * (j1 + SIDE * k1))
  for (let n = 0; n < 3; n++)
    out[n] = lerp(lerp(lerp(t[a + n], t[b + n], u), lerp(t[c + n], t[d + n], u), v), lerp(lerp(t[e + n], t[f + n], u), lerp(t[g + n], t[h + n], u), v), w)
  return out
}
export function curl(x: number, y: number, z: number): [number, number, number] {
  return curlInto([0, 0, 0], x, y, z) as [number, number, number]
}

// The curl of the noise on the plane z = 0: its slope turned a quarter, [∂n/∂y, -∂n/∂x]. The noise has no
// slope at its whole points, and a stage's pixels times a round frequency are whole numbers, so it is read
// off them by a part of a unit that no round number makes whole: a particle thrown from a round pixel is
// pushed as any other is.
export function curl2(x: number, y: number): [number, number] {
  slope(x + 0.3819, y + 0.6180, 0, slopes, 0)
  return [slopes[1], -slopes[0]]
}
