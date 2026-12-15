// twiner, a growth word (`plants3d.words.ts`): a jasmine. It starts as a short woody base with a few shoots leaning
// out from it. Through the growing part of the year each shoot grows a node at a time, a pair of leaves opposite at
// each node, each node rolled round from the last and swung left, straight and right in turn, until it has made its
// nodes; every few nodes a shoot off the base puts out a side shoot. Its tip senses support: a node made near support
// does not droop, and away from support each node droops more the further out it is; its stems seek support near
// them, cling to it, and let go heading down. A shoot that has made its nodes ends in a cluster of flowers, which open
// from bud, fade and fall, and the next year that tip grows on as a new shoot. At each node it leaves a bud, and on
// the first day of next year the last buds of last year's shoots break into new shoots, out to a few orders from the
// base. Leaves fall after some years. A cut leaves a stump, which in the growing part of the year soon breaks into a
// new shoot; a pinched shoot stops.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   base, baseRadius, baseColour   metres: the woody base the shoots start from
//   shootRolls, shootLeans, shootNodes   the shoots off the base: degrees each is rolled round and leaned out, and the
//                        nodes each makes
//   growTo               the day of the year shoots stop growing
//   internode            metres: a node's internode at its full length, low on the shoot
//   internodeGain        metres more at full length higher up, reached `internodeGainNodes` nodes up
//   internodeGainNodes
//   internodeDays        days an internode takes to grow to full length, and to droop and swing to its full
//   radius               metres: an internode's radius when it is made
//   thicken, thickenDays metres an internode thickens by, over thickenDays days
//   held                 metres: a node made within this of support does not droop
//   droop                degrees a node made away from support is turned down for each node out it is
//   zigzag               degrees a node is swung left or right
//   seek, seekFrom, seekTo   degrees a stem turns toward support between seekFrom and seekTo metres from it
//   cling                metres: how far from support a stem is held to it
//   letGo                how steeply a stem must head down to let go of support (−1 straight down)
//   green, ripening, wood    colours of a green, a ripening and a woody stem
//   ripeningDays, woodDays   days old a stem starts to ripen, and is woody
//   leafTurn             degrees each of a node's two leaves is turned out
//   roll                 degrees each node is rolled round from the last
//   sideEvery            a side shoot every this many nodes, at the last of them
//   sideOrders           how many orders from the base put out side shoots
//   sideRoll, sideTurn   degrees a side shoot is rolled and turned out
//   sideNodes            the nodes a side shoot makes
//   renewNodes           the nodes a shoot makes when a flowered tip grows on
//   flowerRolls, flowerPitches   degrees each flower of a cluster is rolled round and pitched out
//   buds                 how many of the last buds on last year's shoots break
//   budOrders            how many orders from the base break buds
//   budRoll, budTurn     degrees a broken bud's shoot is rolled and turned out
//   budNodes             the nodes a broken bud's shoot makes
//   regrowDays           days after a cut its stump breaks
//   regrowRoll, regrowPitch  degrees the stump's shoot is rolled and pitched out
//   regrowOrder          the order the stump's shoot is
//   regrowNodes          the nodes the stump's shoot makes
//   stumpLength, stumpRadius, stumpColour  the stump a cut leaves
//   leafDays             days a leaf lasts
//   leafYoung            days a leaf is a young one
//   leaf, leafGrow, leafGrowDays     metres: a leaf's length when it opens, and the more it grows over leafGrowDays days
//   leafStalk, leafStalkDays         metres: a leaf stalk's length, reached over leafStalkDays days
//   leafStalkRadius, leafStalkColour a leaf's stalk
//   leafArch, leafArchGrow, leafArchDays  degrees a leaf's stalk arches down, and the more over leafArchDays days
//   leafKnee             degrees a leaf is turned down at its stalk's end
//   flowerDays           days a flower lasts
//   flowerBudDays, bloomDays   days a flower is a bud, and before it is dry
//   flowerBud, flowerBudGrow   metres: a flower bud's length, and the more each day
//   bloom, dry           metres: an open flower's and a dry one's length
//   flowerStalk, flowerStalkRadius, flowerStalkColour   a flower's stalk
//   bloomArch            degrees an open flower's stalk arches down (a bud's stands straight)
//   flowerBudKnee, bloomKnee   degrees a bud and an open flower are turned down at their stalk's end
// Its pictures: young, leaf, bud, bloom, dry.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, type Grows } from '../plants3d.words.ts'

export const twiner: Grows = n => {
  const node = `I(full:${n.internode} + ${n.internodeGain} * min(1, n / ${n.internodeGainNodes}), d:gap < ${n.held} ? 0 : n * ${n.droop}, t:(n % 3 - 1) * ${n.zigzag}) [ P(a:${n.leafTurn}) L ] [ P(a:-${n.leafTurn}) L ] B(y:year, g:g) /(a:${n.roll}) A(n:n + 1)`
  const shoots = (n.shootRolls as number[]).map((roll, i) => ` [ /(a:${roll}) &(a:${n.shootLeans[i]}) A(n:0, g:0, top:${n.shootNodes[i]}) ]`).join('')
  const flowers = (n.flowerRolls as number[]).map((roll, i) => ` [ R(a:${roll}) Q(a:${n.flowerPitches[i]}) F ]`).join('')
  return {
    seed: `Z${shoots}`,
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X(s:0)',
    tips: { A: '' },
    rules: [
      {
        of: 'A',
        if: `day < ${n.growTo} && n < top && g < ${n.sideOrders} && n % ${n.sideEvery} == ${n.sideEvery - 1}`,
        to: `${node} [ /(a:${n.sideRoll}) +(a:${n.sideTurn}) A(n:0, g:g + 1, top:${n.sideNodes}) ]`,
      },
      { of: 'A', if: `day < ${n.growTo} && n < top`, to: node },
      { of: 'A', if: 'n >= top', to: `T(y:year, g:g)${flowers}` },
      { of: 'T', if: 'day < step && y < year', to: `A(n:0, g:g, top:${n.renewNodes})` },
      {
        of: 'B',
        if: `day < step && y == year - 1 && g < ${n.budOrders} && count('B') < ${n.buds}`,
        to: `[ /(a:${n.budRoll}) +(a:${n.budTurn}) A(n:0, g:g + 1, top:${n.budNodes}) ]`,
      },
      { of: 'L', if: `age >= ${n.leafDays}`, to: '' },
      { of: 'P', if: `age >= ${n.leafDays}`, to: '' },
      { of: 'F', if: `age >= ${n.flowerDays}`, to: '' },
      { of: 'Q', if: `age >= ${n.flowerDays}`, to: '' },
      { of: 'R', if: `age >= ${n.flowerDays}`, to: '' },
      {
        of: 'X',
        if: `s == 0 && age >= ${n.regrowDays} && day < ${n.growTo}`,
        to: `X(s:1) [ /(a:${n.regrowRoll}) &(a:${n.regrowPitch}) A(n:0, g:${n.regrowOrder}, top:${n.regrowNodes}) ]`,
      },
    ],
    draw: {
      A: { sense: {} },
      Z: { stem: { length: n.base, radius: n.baseRadius, colour: `'${n.baseColour}'` } },
      X: { stem: { length: n.stumpLength, radius: n.stumpRadius, colour: `'${n.stumpColour}'` } },
      I: {
        stem: {
          length: `full * min(1, age / ${n.internodeDays})`,
          radius: `${n.radius} + min(age / ${n.thickenDays}, 1) * ${n.thicken}`,
          colour: `age >= ${n.woodDays} ? '${n.wood}' : age >= ${n.ripeningDays} ? '${n.ripening}' : '${n.green}'`,
          down: `d * min(1, age / ${n.internodeDays})`,
          seek: `gap > ${n.seekFrom} && gap < ${n.seekTo} ? ${n.seek} : 0`,
          cling: `climb < ${n.letGo} ? 0 : ${n.cling}`,
          turn: `t * min(1, age / ${n.internodeDays})`,
        },
      },
      '/': { roll: 'a' },
      '&': { pitch: 'a' },
      '+': { turn: 'a' },
      P: { turn: 'a' },
      Q: { pitch: 'a' },
      R: { roll: 'a' },
      L: {
        card: {
          set: `age < ${n.leafYoung} ? 'young' : 'leaf'`,
          length: `${n.leaf} + ${n.leafGrow} * min(1, age / ${n.leafGrowDays})`,
          stalk: {
            length: `${n.leafStalk} * min(1, age / ${n.leafStalkDays})`,
            radius: n.leafStalkRadius,
            colour: `'${n.leafStalkColour}'`,
            arch: `${n.leafArch} + min(age / ${n.leafArchDays}, 1) * ${n.leafArchGrow}`,
          },
          knee: n.leafKnee,
        },
      },
      F: {
        card: {
          set: `age < ${n.flowerBudDays} ? 'bud' : age < ${n.bloomDays} ? 'bloom' : 'dry'`,
          length: `age < ${n.flowerBudDays} ? ${n.flowerBud} + age * ${n.flowerBudGrow} : age < ${n.bloomDays} ? ${n.bloom} : ${n.dry}`,
          stalk: { length: n.flowerStalk, radius: n.flowerStalkRadius, colour: `'${n.flowerStalkColour}'`, arch: `age < ${n.flowerBudDays} ? 0 : ${n.bloomArch}` },
          knee: `age < ${n.flowerBudDays} ? ${n.flowerBudKnee} : ${n.bloomKnee}`,
        },
      },
    },
  }
}
