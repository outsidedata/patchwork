// forks, a growth word (`plants3d.words.ts`): a herb that dies back to its root each winter and comes up again in
// spring, forking. From the wake day its root sends up shoots: one the first year, a seedling with its two seed leaves,
// and a ring of more each year after, each leaning out from the middle with a leaf at its foot; the shoots of later
// years are more vigorous, longer, thicker and with more nodes before they fork. A shoot grows a node every few days,
// each with a leaf rolled round from the last; after its nodes it forks in two, with a fruit spike in the fork, and the
// two forks fork again, a level at a time, up to its levels of forking (one more on a vigorous shoot). From a level on,
// every other node carries a fruit spike across from its leaf too, and on the last level a shoot stops after a few
// nodes. Spikes rise as they open, then their stalks arch and hang as the berries ripen. Growing stops at midsummer;
// leaves turn in late summer, each level a little earlier, and fall; the seed leaves wither. In winter every stem,
// spike and turn dies back to the root. A cut leaves a stump that sprouts a shoot again that year; a shoot pinched
// stops.
//
// Its numbers:
//   step                     days a step is
//   year                     days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   wake                     the day of the year the root sends up its shoots
//   dieBack                  the day of winter every stem dies back to the root
//   seedLeafTurn             degrees the first year's seed leaves are turned out
//   seedLeafRoll             degrees the second seed leaf is rolled round from the first
//   shoots                   for each year after the first (the last for every year after it), the shoots the root
//                            sends up, in a ring
//   shootLean                for each of those years, degrees each shoot leans out
//   shootLeafTurn            degrees the leaf at a shoot's foot is turned out
//   growUntil                the day of the year shoots stop growing
//   nodeDays                 days between one node and the next
//   trunkNodes               the nodes a shoot makes before its first fork; one more for each year of vigour
//   forkNodes                for each level of fork after the first (the last for every level after it), the nodes
//                            before it forks again
//   forks                    the levels of forking; a vigorous shoot forks one more
//   forkRoll                 degrees a fork is rolled round from its shoot
//   forkTurn                 for each level (the last for every level after it), degrees each fork is turned out
//   fruitRoll, fruitTurn     degrees a spike in a fork is rolled and turned out
//   fruitFrom                the first level whose nodes carry spikes, every other node
//   fruitAcross              degrees a node's spike is rolled round from its leaf
//   lastNodes                the nodes a shoot on the last level makes
//   maxNodes                 the nodes a shoot below the last level may make before it forks
//   leafRoll, leafTurn       degrees each node's leaf is rolled round from the last, and turned out
//   leafFall, leafFallEarlier   the day of the year a leaf falls, and the days earlier on each level up
//   seedLeafDays, seedLeafFall  days the seed leaves live, and the day of the year they fall at the latest
//   sproutDays, sproutUntil  days a stump waits before it sprouts, and the day of the year after which it does not
//   sproutTurn               degrees a stump's sprout is turned out
//   sproutLevel              the level a stump's sprout grows as
//   stemDays                 days a stem piece takes to reach its length
//   lengths                  metres: a stem piece's length on each level (the last for every level after it)
//   lengthGain               how much longer it is for each year of vigour
//   radii                    metres: a stem piece's radius on each level (the last for every level after it)
//   radiusGain               how much thicker it is for each year of vigour
//   radiusStart, thickenDays a stem's radius when made, as a part of its full radius, and the days to reach it
//   deadColour, youngColour  colours of a dead stem in winter and a young one
//   youngDays                days a stem is a young one
//   stemColours              colours of a stem on each level (the last for every level after it)
//   seedlingUp               degrees the first year's shoot turns toward straight up at each piece
//   forkDown                 degrees each piece of a fork turns down
//   fruitRise                degrees a spike turns up when it is made, less a degree each day
//   autumnDay, autumnEarlier the day of the year a leaf turns, and the days earlier on each level up
//   leafDays                 days a leaf takes to reach its length
//   smallFrom                the first level whose leaves are small ones
//   leaf, smallLeaf          metres: a leaf's length, and a small leaf's
//   leafGain                 how much longer a leaf is for each year of vigour
//   leafStalk, leafStalkRadius, leafStalkColour, leafArch, leafKnee   a leaf's stalk; degrees it arches, and the leaf
//                            is turned down at its end
//   seedLeaf, seedLeafGrowDays   metres: a seed leaf's length, and the days it takes to reach it
//   seedLeafStalk, seedLeafStalkRadius, seedLeafStalkColour, seedLeafKnee   a seed leaf's stalk, and degrees the seed
//                            leaf is turned down at its end
//   budDays, bloomDays, greenDays   the age a spike opens, sets and ripens
//   fruit, fruitGrow, fruitGrowDays metres: a spike's length when made, and the more it grows over fruitGrowDays days
//   fruitStalk, fruitStalkRadius, fruitStalkColour   a spike's stalk
//   archFrom, archRate, arch the age a spike's stalk starts to arch, degrees a day it arches, and the most it arches
//   kneeFrom, kneeRate, knee the age a spike starts to hang at the stalk's end, degrees a day, and the most it hangs
//   stumpLength, stumpRadius, stumpColour   a cut's stump
// Its pictures: seedleaf, leaf, autumn, bud, bloom, green, ripe.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, type Grows } from '../plants3d.words.ts'
import { table } from '../plants3d.words.ts'

export const forks: Grows = n => {
  const dies = `state('winter') && day >= ${n.dieBack}`
  const grows = `day < ${n.growUntil} && age - at >= ${n.nodeDays}`
  const last = `n < (lv >= ${n.forks} + min(v, 1) ? ${n.lastNodes} : ${n.maxNodes})`
  const leaf = `[ /(a:n * ${n.leafRoll}) &(a:${n.leafTurn}) L(lv:lv, v:v) ]`
  const shoot = (roll: number, lean: number, v: number) =>
    `[ /(a:${roll}) &(a:${lean}) I(lv:0, v:${v}) [ &(a:${n.shootLeafTurn}) L(lv:0, v:${v}) ] A(n:1, lv:0, at:0, v:${v}) ]`
  const years = (n.shoots as number[]).map((count, i) => ({
    of: 'G',
    if: `sent < year && day >= ${n.wake} && year ${i === n.shoots.length - 1 ? '>=' : '=='} ${i + 1}`,
    to: `G(sent:year) ${Array.from({ length: count }, (_, k) => shoot(k * 360 / count, n.shootLean[i], i + 1)).join(' ')}`,
  }))
  return {
    seed: 'G(sent:-1)',
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X(s:0)',
    tips: { A: '' },
    rules: [
      {
        of: 'G',
        if: `sent < year && day >= ${n.wake} && year == 0`,
        to: `G(sent:year) [ I(lv:0, v:0) [ &(a:${n.seedLeafTurn}) C ] [ /(a:${n.seedLeafRoll}) &(a:${n.seedLeafTurn}) C ] A(n:1, lv:0, at:0, v:0) ]`,
      },
      ...years,
      { of: 'A', if: dies, to: '' },
      {
        of: 'A',
        if: `${grows} && n >= (${table('lv', [`${n.trunkNodes} + v`, ...n.forkNodes])}) && lv < ${n.forks} + min(v, 1)`,
        to: `I(lv:lv, v:v) /(a:${n.forkRoll}) [ &(a:(${table('lv', n.forkTurn)})) A(n:0, lv:lv + 1, at:age) ] [ &(a:(${table('lv', n.forkTurn.map((a: number) => -a))})) A(n:0, lv:lv + 1, at:0, v:v) ] [ /(a:${n.fruitRoll}) &(a:${n.fruitTurn}) U R ]`,
      },
      {
        of: 'A',
        if: `${grows} && lv >= ${n.fruitFrom} && n % 2 == 1 && ${last}`,
        to: `I(lv:lv, v:v) ${leaf} [ /(a:n * ${n.leafRoll} + ${n.fruitAcross}) &(a:${n.fruitTurn}) U R ] A(n:n + 1, at:age)`,
      },
      { of: 'A', if: `${grows} && ${last}`, to: `I(lv:lv, v:v) ${leaf} A(n:n + 1, at:age)` },
      { of: 'I', if: dies, to: '' },
      { of: 'L', if: `day >= ${n.leafFall} - lv * ${n.leafFallEarlier}`, to: '' },
      { of: 'C', if: `age >= ${n.seedLeafDays} || day >= ${n.seedLeafFall}`, to: '' },
      { of: 'R', if: dies, to: '' },
      { of: 'X', if: dies, to: '' },
      {
        of: 'X',
        if: `s == 0 && age >= ${n.sproutDays} && day < ${n.sproutUntil}`,
        to: `X(s:1) [ &(a:${n.sproutTurn}) A(n:0, lv:${n.sproutLevel}, at:0, v:min(year, ${n.shoots.length})) ]`,
      },
      { of: '/', if: dies, to: '' },
      { of: '&', if: dies, to: '' },
      { of: 'U', if: dies, to: '' },
    ],
    draw: {
      I: {
        stem: {
          length: `min(age / ${n.stemDays}, 1) * (${table('lv', n.lengths)}) * (1 + ${n.lengthGain} * v)`,
          radius: `(${table('lv', n.radii)}) * (1 + ${n.radiusGain} * v) * clamp(age / ${n.thickenDays}, ${n.radiusStart}, 1)`,
          colour: `state('winter') ? '${n.deadColour}' : age < ${n.youngDays} ? '${n.youngColour}' : ${table('lv', n.stemColours.map((c: string) => `'${c}'`))}`,
          up: `lv == 0 && v == 0 ? ${n.seedlingUp} : 0`,
          down: `lv >= 1 ? ${n.forkDown} : 0`,
        },
      },
      '/': { roll: 'a' },
      '&': { pitch: 'a' },
      U: { up: `clamp(${n.fruitRise} - age, 0, ${n.fruitRise})` },
      L: {
        card: {
          set: `day >= ${n.autumnDay} - lv * ${n.autumnEarlier} ? 'autumn' : 'leaf'`,
          length: `min(age / ${n.leafDays}, 1) * (lv >= ${n.smallFrom} ? ${n.smallLeaf} : ${n.leaf}) * (1 + ${n.leafGain} * v)`,
          stalk: { length: n.leafStalk, radius: n.leafStalkRadius, colour: `'${n.leafStalkColour}'`, arch: n.leafArch },
          knee: n.leafKnee,
        },
      },
      C: {
        card: {
          set: "'seedleaf'",
          length: `min(age / ${n.seedLeafGrowDays}, 1) * ${n.seedLeaf}`,
          stalk: { length: n.seedLeafStalk, radius: n.seedLeafStalkRadius, colour: `'${n.seedLeafStalkColour}'`, arch: 0 },
          knee: n.seedLeafKnee,
        },
      },
      R: {
        card: {
          set: `age < ${n.budDays} ? 'bud' : age < ${n.bloomDays} ? 'bloom' : age < ${n.greenDays} ? 'green' : 'ripe'`,
          length: `${n.fruit} + min(age / ${n.fruitGrowDays}, 1) * ${n.fruitGrow}`,
          stalk: {
            length: n.fruitStalk,
            radius: n.fruitStalkRadius,
            colour: `'${n.fruitStalkColour}'`,
            arch: `clamp((age - ${n.archFrom}) * ${n.archRate}, 0, ${n.arch})`,
          },
          knee: `clamp((age - ${n.kneeFrom}) * ${n.kneeRate}, 0, ${n.knee})`,
        },
      },
      X: { stem: { length: n.stumpLength, radius: n.stumpRadius, colour: `'${n.stumpColour}'` } },
    },
  }
}
