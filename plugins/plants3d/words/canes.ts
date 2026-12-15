// canes, a growth word (`plants3d.words.ts`): a vine. Each spring and summer its shoot grows a node at a time, a leaf
// on one side of each node and, on a few nodes, a bunch on the other, each node rolled round from the last, until it
// has made its nodes or autumn comes. Its tip senses support: a node made near a post or wire does not droop, and away
// from support each node droops more the further out it is; its stems seek support near them, cling to it, and let go
// heading down. A shoot's stems go woody in autumn and thicken. Leaves fall in winter, and the bunches with them. At
// each node it leaves a bud, and on the first day of next year the last buds of last year's wood break into new
// shoots. A cut leaves a stump; a shoot pinched branches in two.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   nodes                the nodes a shoot makes in a year
//   internode            metres: a node's internode at its full length, low on the shoot
//   internodeGain        metres more at full length higher up, reached `internodeGainNodes` nodes up
//   internodeGainNodes
//   internodeStart       metres: an internode's length when it is made
//   internodeDays        days an internode takes to grow to full length
//   radius               metres: an internode's radius when it is made
//   thickenWood          metres a woody internode thickens a day in summer
//   thickenGreen         metres a green internode thickens a day
//   held                 metres: a node made within this of support does not droop
//   droop                degrees a node made away from support is turned down for each node out it is
//   droopLength          metres: the internode length that droop is given for
//   seek, seekFrom, seekTo   degrees a stem turns toward support between seekFrom and seekTo metres from it
//   cling                metres: how far from support a stem is held to it
//   letGo                how steeply a stem must head down to let go of support (−1 straight down)
//   wood, green          colours of woody and green stems
//   leafTurn, bunchTurn  degrees a leaf and a bunch are turned out from the shoot
//   bunchFrom, bunchTo   the first and last node that carries a bunch
//   roll                 degrees each node is rolled round from the last
//   buds                 how many of the last buds on last year's wood break
//   budRoll, budTurn     degrees a broken bud's shoot is rolled and turned out
//   pinchTurn            degrees each of a pinched shoot's two branches is turned out
//   leafYoung            days a leaf is a young one
//   leaf, leafGrow, leafDays     metres: a leaf's length when it opens, and the more it grows over leafDays days
//   leafStalk, leafStalkDays     metres: a leaf stalk's length, reached over leafStalkDays days
//   stalkRadius, stalkColour     a leaf's and a bunch's stalk
//   leafArch, leafKnee   degrees a leaf's stalk arches down, and the leaf is turned down at its end
//   flowering            days a bunch is in flower
//   veraison, ripe       the day of the year a bunch starts to colour, and is ripe
//   bunch, bunchGrow, bunchDays  metres: a bunch's length when it sets, and the more it grows over bunchDays days
//   bunchStalk           metres: a bunch's stalk's length
//   bunchArch, bunchKnee degrees a bunch's stalk arches down, and the bunch hangs at its end
// Its pictures: young, leaf, autumn, flower, green, veraison, ripe.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, type Grows } from '../plants3d.words.ts'

export const canes: Grows = n => ({
  seed: 'A(n:0)',
  step: n.step,
  year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
  stump: 'X',
  tips: { A: `[ +(a:${n.pinchTurn}) A(n:n) ] [ -(a:${n.pinchTurn}) A(n:n) ]` },
  rules: [
    {
      of: 'A',
      if: `(state('spring') || state('summer')) && n < ${n.nodes}`,
      to: `I(l:${n.internodeStart}, full:${n.internode} + ${n.internodeGain} * min(1, n / ${n.internodeGainNodes}), r:${n.radius}, w:0, d:gap < ${n.held} ? 0 : n * ${n.droop}) [ +(a:${n.leafTurn}) L ] [ -(a:${n.bunchTurn}) K(c:n >= ${n.bunchFrom} && n <= ${n.bunchTo}) ] B(y:year) /(a:${n.roll}) A(n:n + 1)`,
    },
    { of: 'A', if: `state('autumn') || state('winter') || n >= ${n.nodes}`, to: '' },
    {
      of: 'I',
      to: `I(l:min(full, l + full * step / ${n.internodeDays}), r:r + (w == 1 && state('summer') ? ${n.thickenWood} * step : 0) + (w == 0 ? ${n.thickenGreen} * step : 0), w:w == 1 || state('autumn') ? 1 : 0)`,
    },
    { of: 'L', if: "state('winter')", to: '' },
    { of: 'K', if: "state('winter') || c == 0", to: '' },
    { of: 'B', if: `day < step && y == year - 1 && count('B') < ${n.buds}`, to: `[ /(a:${n.budRoll}) +(a:${n.budTurn}) A(n:0) ]` },
  ],
  draw: {
    I: {
      stem: {
        length: 'l',
        radius: 'r',
        colour: `w == 1 ? '${n.wood}' : '${n.green}'`,
        down: `d * l / ${n.droopLength}`,
        seek: `gap > ${n.seekFrom} && gap < ${n.seekTo} ? ${n.seek} : 0`,
        cling: `climb < ${n.letGo} ? 0 : ${n.cling}`,
      },
    },
    A: { sense: {} },
    '+': { turn: 'a' },
    '-': { turn: '-a' },
    '/': { roll: 'a' },
    L: {
      card: {
        set: `state('autumn') ? 'autumn' : age < ${n.leafYoung} ? 'young' : 'leaf'`,
        length: `${n.leaf} + ${n.leafGrow} * min(1, age / ${n.leafDays})`,
        stalk: { length: `${n.leafStalk} * min(1, age / ${n.leafStalkDays})`, radius: n.stalkRadius, colour: `'${n.stalkColour}'`, arch: n.leafArch },
        knee: n.leafKnee,
      },
    },
    K: {
      card: {
        set: `age < ${n.flowering} ? 'flower' : day < ${n.veraison} ? 'green' : day < ${n.ripe} ? 'veraison' : 'ripe'`,
        length: `${n.bunch} + ${n.bunchGrow} * min(1, age / ${n.bunchDays})`,
        stalk: { length: n.bunchStalk, radius: n.stalkRadius, colour: `'${n.stalkColour}'`, arch: n.bunchArch },
        knee: n.bunchKnee,
      },
    },
  },
})
