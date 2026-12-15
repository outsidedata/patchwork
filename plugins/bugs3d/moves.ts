// bugs3d's own move words: how each member of a swarm moves, one step at a time, on the page's GPU (`swarm.ts`).
// A species' `move` names one word and gives its numbers; a mod may deliver more words, or take the place of
// these, through `world.bugs3d.mods.behaviors`.
//
// A Mover is:
//   need       the numbers its block gives, every one, each checked to be there
//   check      more of its block checked, throwing a sentence naming `what`
//   states     the states it puts a member in, which a part's `show` may name
//   grid       true for a word whose members read their neighbours: the swarm's members are summed into a grid of
//              cells `see` metres a side each step, before the step, and its GLSL reads `cellP` and `cellV`
//   scent      its block's scent numbers, or undefined: the swarm keeps a scent field its members drop into and smell
//   paths      true for a word whose members read the scene's paths (`pathCount`, `pathA`, `pathB`)
//   start      GLSL, the body of `void moveStart(inout Member m, int n)`: member `n`'s first place, before its first
//              step, rolled from the swarm's seed and its number
//   step       GLSL, the body of `void moveStep(inout Member m, int n)`: one step of member `n`
// The GLSL reads what `swarm.ts`' COMMON gives (the swarm's uniforms, `roll`, `turnToward`, `about`, `meet`,
// `pushOut`, `spotOf`) and writes the member. Every number of the block is written into the GLSL as it is.
//
// The states, as `swarm.ts` numbers them: fly 0, walk 1, fall 2, settle 3, rest 4.
//
// flock { speed, turn, see, apart, keep, with, toward, home, height, clear, pull, settle }
//   A member flies at `speed` metres a second, turning at most `turn` radians a second toward the way its wants
//   add up to: away from the members within `see` metres, the nearer the harder, `keep` strong, measured against
//   `apart` metres; the way they fly, `with` strong; toward the middle of them, `toward` strong; toward where its
//   swarm's row is, `pull` strong; back toward home once beyond the swarm's `range` across the ground, and
//   back between `height` `[low, high]` metres over home's ground, `home` strong. It keeps `clear` metres off what is
//   in the way and off the floor. Its neighbours are read as the sums of the cells round it, `see` metres a side, not
//   one by one: where they are on the whole and how they fly. While its swarm's row lands or rests, it settles onto
//   its own spot of the thing the row is on, taking at most `settle` seconds, and rests there (`rest`); when the row
//   takes off, it flies again.
//
// trail { speed, turn, stand, wander, from, gravity, follow }
//   A member walks at `speed` metres a second on whatever face it is on, turning at most `turn` radians a second,
//   knowing nothing of any other member. Its body stands `stand` metres off the face. It turns at random up to
//   `wander` radians a second. It starts `from` metres over its spot and falls (`fall`), at `gravity` metres a
//   second a second, onto what is under it. A wall ahead of it, it walks up; an edge, it walks over and down the far
//   side; nothing under it, it falls. Beyond the swarm's `range` from home across the ground, it turns home.
//   `follow` is one or both of:
//     scent { drop, fade, spread, smell, angle, cell, tall }: each walking member drops `drop` into the cell under
//           it each step; the scent loses `fade` of itself a second and shares `spread` of itself a second with
//           the six cells round; it smells three points `smell` metres ahead, straight and `angle` degrees either
//           side, and turns toward the strongest; the cells are `cell` metres a side over the swarm's range and
//           `tall` metres up from home
//     path  { pull, reach, ahead }: within `reach` metres of a path the scene lays, it turns toward the point
//           `ahead` metres along the nearest one past the nearest point of it, the way along it it is already going,
//           `pull` radians a second at most: onto the path from off it, and along it once on it
import { f, needs } from './words.ts'

export type Mover = {
  need: string[]
  check?(data: any, what: string): void
  states: string[]
  grid: boolean
  scent(data: any): Record<string, number> | undefined
  paths(data: any): boolean
  start(data: any): string
  step(data: any): string
}

const FLOCK = ['speed', 'turn', 'see', 'apart', 'keep', 'with', 'toward', 'home', 'height', 'clear', 'pull', 'settle']
const TRAIL = ['speed', 'turn', 'stand', 'wander', 'from', 'gravity', 'follow']
const SCENT = ['drop', 'fade', 'spread', 'smell', 'angle', 'cell', 'tall']
const PATH = ['pull', 'reach', 'ahead']

const flock: Mover = {
  need: FLOCK,
  states: ['fly', 'settle', 'rest'],
  grid: true,
  scent: () => undefined,
  paths: () => false,
  start: d => /* glsl */ `
  float r = range * 0.5 * sqrt(roll(n, 1)), a = 6.28318530718 * roll(n, 2);
  m.p = home + vec3(r * cos(a), ${f(d.height[0])} + (${f(d.height[1])} - ${f(d.height[0])}) * roll(n, 3), r * sin(a));
  float b = 6.28318530718 * roll(n, 4);
  m.h = vec3(cos(b), 0.0, sin(b));
  m.u = vec3(0.0, 1.0, 0.0);
  m.state = FLY;
  m.v = m.h * ${f(d.speed)};`,
  step: d => /* glsl */ `
  float speed = ${f(d.speed)};
  if (m.state == REST) {
    if (rowState == ROW_FLY) { m.state = FLY; m.p += m.u * ${f(d.clear)}; m.u = vec3(0.0, 1.0, 0.0); }
    return;
  }
  if (rowState != ROW_FLY) m.state = SETTLE;
  else if (m.state == SETTLE) m.state = FLY;
  if (m.state == SETTLE) {
    vec3 at, normal;
    spotOf(n, at, normal);
    vec3 to = at - m.p;
    float far = length(to);
    float go = max(speed, far / ${f(d.settle)}) * dt;
    if (far <= go) {
      m.p = at;
      m.u = normal;
      vec3 along = m.h - normal * dot(m.h, normal);
      m.h = length(along) > 1e-6 ? normalize(along) : normalize(cross(normal, vec3(1.0, 0.0, 0.0)));
      m.state = REST;
      return;
    }
    m.h = turnToward(m.h, to / far, ${f(d.turn)} * 4.0 * dt);
    m.p += to / far * go;
    m.u = squareTo(m.h, vec3(0.0, 1.0, 0.0));
    return;
  }
  // the sums of the cells round it: where its neighbours are on the whole and how they fly
  ivec3 c = cellOf(m.p);
  vec3 sumP = vec3(0.0), sumV = vec3(0.0), away = vec3(0.0);
  float many = 0.0;
  for (int dz = -1; dz <= 1; dz++) for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    ivec3 k = c + ivec3(dx, dy, dz);
    if (any(lessThan(k, ivec3(0))) || any(greaterThanEqual(k, gridDims))) continue;
    vec4 P = cellP(k), V = cellV(k);
    if (k == c) { P -= vec4(m.p - gridOrigin, 1.0); V.xyz -= m.v; }
    if (P.w < 0.5) continue;
    vec3 mid = P.xyz / P.w + gridOrigin;
    vec3 off = m.p - mid;
    float d2 = max(dot(off, off), ${f(d.apart * d.apart * 0.01)});
    if (d2 < ${f(d.see * d.see)}) away += off * P.w * ${f(d.apart * d.apart)} / d2;
    sumP += P.xyz + gridOrigin * P.w;
    sumV += V.xyz;
    many += P.w;
  }
  vec3 want = m.h;
  if (many > 0.5) {
    vec3 mid = sumP / many - m.p;
    if (length(mid) > 1e-6) want += normalize(mid) * ${f(d.toward)};
    if (length(sumV) > 1e-6) want += normalize(sumV) * ${f(d.with)};
    if (length(away) > 1e-6) want += normalize(away) * min(length(away), 4.0) * ${f(d.keep)};
  }
  vec3 to = aim - m.p;
  if (length(to) > 1e-6) want += normalize(to) * ${f(d.pull)};
  vec2 out2 = m.p.xz - home.xz;
  float beyond = length(out2) - range;
  if (beyond > 0.0) want += normalize(vec3(-out2.x, 0.0, -out2.y)) * ${f(d.home)} * (1.0 + beyond / range);
  if (m.p.y < home.y + ${f(d.height[0])}) want.y += ${f(d.home)};
  if (m.p.y > home.y + ${f(d.height[1])}) want.y -= ${f(d.home)};
  if (length(want) > 1e-6) m.h = turnToward(m.h, normalize(want), ${f(d.turn)} * dt);
  vec3 was = m.p;
  m.p += m.h * speed * dt;
  pushOut(m.p, was, ${f(d.clear)});
  m.v = m.h * speed;
  m.u = squareTo(m.h, vec3(0.0, 1.0, 0.0));`,
}

// The scent at a place, the walking members' sensors: GLSL that reads `scentAt(p)` (`swarm.ts`).
const trail: Mover = {
  need: TRAIL,
  check(d, what) {
    const words = Object.keys(d.follow ?? {})
    if (!words.length) throw new Error(`${what}.follow holds no word, and it holds scent, path or both`)
    for (const k of words) {
      if (k === 'scent') needs(d.follow.scent, `${what}.follow.scent`, SCENT)
      else if (k === 'path') needs(d.follow.path, `${what}.follow.path`, PATH)
      else throw new Error(`${what}.follow has ${k}, and a trail follows scent and paths`)
    }
  },
  states: ['walk', 'fall'],
  grid: false,
  scent: d => d.follow.scent,
  paths: d => d.follow.path !== undefined,
  start: d => /* glsl */ `
  float r = range * sqrt(roll(n, 1)), a = 6.28318530718 * roll(n, 2);
  m.p = home + vec3(r * cos(a), ${f(d.from)}, r * sin(a));
  float b = 6.28318530718 * roll(n, 4);
  m.h = vec3(cos(b), 0.0, sin(b));
  m.u = vec3(0.0, 1.0, 0.0);
  m.state = FALL;
  m.v = vec3(0.0);`,
  step: d => {
    const scent = d.follow.scent, path = d.follow.path
    const stand = f(d.stand), speed = f(d.speed)
    return /* glsl */ `
  float stand = ${stand}, speed = ${speed};
  if (m.state == FALL) {
    m.v.y -= ${f(d.gravity)} * dt;
    float far = length(m.v) * dt;
    float t; vec3 normal;
    if (far > 0.0 && meet(m.p, normalize(m.v), far + stand, t, normal)) {
      m.p = m.p + normalize(m.v) * t + normal * stand;
      m.u = normal;
      vec3 along = m.h - normal * dot(m.h, normal);
      m.h = length(along) > 1e-6 ? normalize(along) : normalize(cross(normal, vec3(1.0, 0.0, 0.0)));
      m.state = WALK;
      m.v = vec3(0.0);
    } else m.p += m.v * dt;
    return;
  }
  // which way: at random, by the scent ahead, by the nearest path, and home when beyond range
  float turn = (roll(n, 10 + int(mod(stepN, 997.0))) - 0.5) * 2.0 * ${f(d.wander)} * dt;
  ${scent ? `{
    float a = radians(${f(scent.angle)});
    float l = scentAt(m.p + about(m.h, m.u, a) * ${f(scent.smell)});
    float c = scentAt(m.p + m.h * ${f(scent.smell)});
    float r = scentAt(m.p + about(m.h, m.u, -a) * ${f(scent.smell)});
    if (c >= l && c >= r) {}
    else if (l > r) turn += ${f(d.turn)} * dt;
    else turn -= ${f(d.turn)} * dt;
  }` : ''}
  ${path ? `{
    float best = ${f(path.reach)};
    vec3 way = vec3(0.0);
    for (int i = 0; i < pathCount; i++) {
      vec3 a = pathA(i), b = pathB(i), ab = b - a;
      float s = clamp(dot(m.p - a, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0);
      vec3 q = a + ab * s;
      float far = length(m.p - q);
      if (far < best) {
        best = far;
        vec3 along = normalize(ab) * (dot(ab, m.h) >= 0.0 ? 1.0 : -1.0);
        way = (q + along * ${f(path.ahead)}) - m.p;
      }
    }
    vec3 along = way - m.u * dot(way, m.u);
    if (length(along) > 1e-6) turn += clamp(sideOf(m.h, normalize(along), m.u), -1.0, 1.0) * ${f(path.pull)} * dt;
  }` : ''}
  vec2 out2 = m.p.xz - home.xz;
  if (length(out2) > range) {
    vec3 back = vec3(-out2.x, 0.0, -out2.y);
    vec3 along = back - m.u * dot(back, m.u);
    if (length(along) > 1e-6) turn += clamp(sideOf(m.h, normalize(along), m.u), -1.0, 1.0) * ${f(d.turn)} * dt;
  }
  m.h = about(m.h, m.u, clamp(turn, -${f(d.turn)} * dt, ${f(d.turn)} * dt));
  float go = speed * dt;
  float t; vec3 normal;
  // a wall ahead: up it, its face the new up, the way the old up was the way on
  if (meet(m.p, m.h, go + stand, t, normal) && dot(normal, m.u) < 0.7) {
    m.p = m.p + m.h * max(0.0, t - stand) + normal * stand;
    vec3 on = m.u - normal * dot(m.u, normal);
    m.u = normal;
    m.h = length(on) > 1e-6 ? normalize(on) : m.h;
    return;
  }
  vec3 next = m.p + m.h * go;
  // the face under it, where it goes
  if (meet(next + m.u * stand, -m.u, stand * 4.0, t, normal)) {
    m.p = next + m.u * stand - m.u * t + normal * stand;
    m.u = normal;
    vec3 along = m.h - normal * dot(m.h, normal);
    if (length(along) > 1e-6) m.h = normalize(along);
    return;
  }
  // an edge: back under it, the far side, down which it goes on
  if (meet(next - m.u * stand * 2.0, -m.h, go + stand * 4.0, t, normal)) {
    vec3 down = -m.u;
    m.p = next - m.u * stand * 2.0 - m.h * t + normal * stand;
    m.u = normal;
    vec3 along = down - normal * dot(down, normal);
    if (length(along) > 1e-6) m.h = normalize(along);
    return;
  }
  m.state = FALL;
  m.v = m.h * speed;
  m.p = next;`
  },
}

export const moves: Record<string, Mover> = { flock, trail }
