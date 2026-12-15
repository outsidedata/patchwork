// mlsmpm3d's own mod for itself: three words, three materials' models. A scene that names `mlsmpm3d` in
// `world.mlsmpm3d.mods.behaviors` has them. Each is an elastic material whose deformation's singular values
// are brought back inside what it can bear every substep (`<word>Plastic`), and whose stress is worked out
// from what is left (`<word>Stress`), in Hencky (log) strain or as fixed corotated.
//
//   snow  Stomakhin et al. 2013, A Material Point Method for Snow Simulation. `{ E, nu, thetaC, thetaS, xi }`:
//         `E` the stiffness, pascals; `nu` Poisson's ratio, 0 to 0.5; `thetaC` and `thetaS` how far it
//         squeezes and stretches before it gives, 0 to 1 (2.5e-2 and 7.5e-3 in the paper); `xi` how much
//         harder it grows as it is packed (10 in the paper). What it remembers, `p`, is the log of how much
//         it has been packed.
//   sand  Klár et al. 2016, Drucker-Prager Elastoplasticity for Sand Animation: dry dirt and sand.
//         `{ E, nu, friction, cohesion }`: `friction` its angle of internal friction, degrees (30 to 40 for
//         sand), which is the steepest slope a pile of it stands at; `cohesion` how much it may be pulled
//         apart before it gives, as a log of volume, 0 for dry.
//   mud   a Bingham plastic: elastic in volume, flowing in shape past its yield stress (von Mises).
//         `{ E, nu, yield }`: `yield` the stress, pascals, below which it stands and above which it flows.
import type { Behavior } from './mlsmpm3d.sim.ts'

const numbered = (data: Record<string, unknown>, what: string, fields: [string, string, (v: number) => boolean][]) => {
  for (const [k, says, ok] of fields) {
    const v = data[k]
    if (typeof v !== 'number' || !Number.isFinite(v) || !ok(v)) throw new Error(`${what}.${k} is ${JSON.stringify(v)}, and it is ${says}`)
  }
  const known = fields.map(f => f[0])
  for (const k of Object.keys(data)) if (!known.includes(k)) throw new Error(`${what} has ${k}, which it does not know: it knows ${known.join(', ')}`)
}
const ELASTIC: [string, string, (v: number) => boolean][] = [
  ['E', 'the stiffness, pascals, above 0', v => v > 0],
  ['nu', "Poisson's ratio, from 0 up to below 0.5", v => v >= 0 && v < 0.5],
]

const snow: Behavior = {
  check: (data, what) => numbered(data, what, [...ELASTIC,
    ['thetaC', 'how far it squeezes before it gives, from 0 to 1', v => v > 0 && v < 1],
    ['thetaS', 'how far it stretches before it gives, from 0 to 1', v => v > 0 && v < 1],
    ['xi', 'how much harder it grows as it is packed, 0 or more', v => v >= 0]]),
  size: 5,
  pack: d => [d.E, d.nu, d.thetaC, d.thetaS, d.xi],
  // fixed corotated: τ = 2μ(F − R)Fᵀ + λ(J − 1)J·I, which in F's own frame is U·diag(2μ(S − 1)S + λ(J − 1)J)·Uᵀ
  glsl: /* glsl */ `
void snowPlastic(inout vec3 S, inout float p, int m) {
  vec3 c = clamp(S, vec3(1.0 - mpParam(m, 2)), vec3(1.0 + mpParam(m, 3)));
  p = clamp(p + log(max(abs(S.x * S.y * S.z), 1e-6)) - log(c.x * c.y * c.z), log(0.6), log(20.0));
  S = c;
}
mat3 snowStress(mat3 U, vec3 S, mat3 V, float p, int m) {
  float mu, la;
  mpLame(mpParam(m, 0), mpParam(m, 1), mu, la);
  float h = exp(mpParam(m, 4) * (1.0 - exp(p)));
  mu *= h; la *= h;
  float J = S.x * S.y * S.z;
  vec3 t = 2.0 * mu * (S - 1.0) * S + la * (J - 1.0) * J;
  return U * mat3(t.x, 0.0, 0.0, 0.0, t.y, 0.0, 0.0, 0.0, t.z) * transpose(U);
}
`,
}

const sand: Behavior = {
  check: (data, what) => numbered(data, what, [...ELASTIC,
    ['friction', 'its angle of internal friction, degrees, above 0 and below 90', v => v > 0 && v < 90],
    ['cohesion', 'how much it may be pulled apart before it gives, as a log of volume, 0 or more', v => v >= 0]]),
  size: 4,
  // the friction angle as the Drucker-Prager cone's slope, Klár et al. eq. 27
  pack: d => {
    const s = Math.sin(d.friction * Math.PI / 180)
    return [d.E, d.nu, Math.sqrt(2 / 3) * 2 * s / (3 - s), d.cohesion]
  },
  glsl: /* glsl */ `
void sandPlastic(inout vec3 S, inout float p, int m) {
  float mu, la;
  mpLame(mpParam(m, 0), mpParam(m, 1), mu, la);
  float alpha = mpParam(m, 2), cohesion = mpParam(m, 3);
  vec3 eps = log(max(abs(S), vec3(1e-4)));
  float tr = eps.x + eps.y + eps.z - cohesion;
  vec3 dev = eps - (eps.x + eps.y + eps.z) / 3.0;
  float dn = length(dev);
  if (tr >= 0.0) eps = vec3(cohesion / 3.0);
  else {
    float dq = dn + (3.0 * la + 2.0 * mu) / (2.0 * mu) * tr * alpha;
    if (dq > 0.0 && dn > 1e-10) eps -= dq * dev / dn;
  }
  S = exp(eps);
}
mat3 sandStress(mat3 U, vec3 S, mat3 V, float p, int m) {
  float mu, la;
  mpLame(mpParam(m, 0), mpParam(m, 1), mu, la);
  return mpHencky(U, log(max(abs(S), vec3(1e-4))), mu, la);
}
`,
}

const mud: Behavior = {
  check: (data, what) => numbered(data, what, [...ELASTIC,
    ['yield', 'the stress below which it stands, pascals, 0 or more', v => v >= 0]]),
  size: 3,
  pack: d => [d.E, d.nu, d.yield],
  glsl: /* glsl */ `
void mudPlastic(inout vec3 S, inout float p, int m) {
  float mu, la;
  mpLame(mpParam(m, 0), mpParam(m, 1), mu, la);
  vec3 eps = log(max(abs(S), vec3(1e-4)));
  float mean = (eps.x + eps.y + eps.z) / 3.0;
  vec3 dev = eps - mean;
  float dn = length(dev);
  float most = sqrt(2.0 / 3.0) * mpParam(m, 2) / (2.0 * mu);
  if (dn > most) {
    p += dn - most;
    eps = mean + dev * (most / dn);
  }
  S = exp(eps);
}
mat3 mudStress(mat3 U, vec3 S, mat3 V, float p, int m) {
  float mu, la;
  mpLame(mpParam(m, 0), mpParam(m, 1), mu, la);
  return mpHencky(U, log(max(abs(S), vec3(1e-4))), mu, la);
}
`,
}

export const behaviors = () => ({ snow, sand, mud })
