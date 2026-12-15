// shoot, a growth word (`plants3d.words.ts`): a test plant, no real one. One shoot that makes a node each step, up to its
// nodes, each node a piece of stem with a leaf turned out from it, rolled round from the last. It is made to show the
// states a plant is in: it answers to each of the names below, and a plant made of it is in them as its sheet's states
// say (`plants3d.rules.ts`, States). In none of them it grows the same whatever it is given.
//
// The states it answers to:
//   pale        its leaves are its pale ones, `paleSize` of their length
//   yellowing   its leaves are yellow
//   dropping    a leaf `dropAge` days old or more falls
//   withering   its leaves are brown, its stems brown, and a node it makes carries no leaf
//   sagging     its stems bend down `sag` degrees
//   stopped     it makes no node
//   dormant     it makes no node, and its leaves fall
//   dead        its tip, leaves and flowers are gone, and each piece of stem is a dead one, brown for good
//   flowering   a node it makes carries a flower too, turned out the other way, which falls after `flowerDays`
//
// Its numbers:
//   step, year           days a step is, and a year
//   nodes                the nodes it makes
//   internode, internodeDays   metres: a piece of stem's length, reached over internodeDays days
//   radius               metres: a stem's radius
//   green, brown         a stem's colour, and a withered or dead one's (a dead one and a cut's stump stay brown)
//   roll                 degrees each node is rolled round from the last
//   leafTurn             degrees a leaf is turned out from the shoot
//   leaf, leafDays       metres: a leaf's length, reached over leafDays days
//   paleSize             a pale leaf's length, as a share of a leaf's
//   leafStalk, leafStalkRadius, leafArch, leafKnee   a leaf's stalk: metres long and round, degrees it arches down; and
//                        degrees the leaf is turned down at its end
//   dropAge              days old a leaf must be to fall while dropping
//   sag                  degrees a stem bends down while sagging
//   flowerTurn           degrees a flower is turned out from the shoot
//   flower, flowerDays   metres: a flower's length, and the days it lasts
//   flowerStalk, flowerStalkRadius, flowerKnee   a flower's stalk: metres long and round; and degrees the flower is
//                        turned down at its end
// Its pictures: leaf, pale, yellow, brown, flower.
import type { Grows } from '../plants3d.words.ts'

export const shoot: Grows = n => {
  const node = (flower: boolean) =>
    `I(l:0) [ +(a:${n.leafTurn}) L ]${flower ? ` [ -(a:${n.flowerTurn}) W ]` : ''} /(a:${n.roll}) A(n:n + 1)`
  const bare = `I(l:0) /(a:${n.roll}) A(n:n + 1)`
  const leafless = "state('dead') || state('dormant')"
  return {
    seed: 'A(n:0)',
    step: n.step,
    year: n.year,
    stump: 'X',
    tips: { A: '' },
    rules: [
      { of: 'A', if: "state('dead')", to: '' },
      { of: 'A', if: `state('stopped') || state('dormant') || n >= ${n.nodes}`, to: 'A' },
      { of: 'A', if: "state('withering')", to: bare },
      { of: 'A', if: "state('flowering')", to: node(true) },
      { of: 'A', to: node(false) },
      { of: 'I', if: "state('dead')", to: 'X' },
      { of: 'I', to: `I(l:min(${n.internode}, l + ${n.internode} * step / ${n.internodeDays}))` },
      { of: 'L', if: `${leafless} || (state('dropping') && age >= ${n.dropAge})`, to: '' },
      { of: 'W', if: `state('dead') || age >= ${n.flowerDays}`, to: '' },
    ],
    draw: {
      I: {
        stem: {
          length: 'l',
          radius: n.radius,
          colour: `state('withering') || state('dead') ? '${n.brown}' : '${n.green}'`,
          bend: `state('sagging') ? ${n.sag} : 0`,
        },
      },
      X: { stem: { length: n.internode, radius: n.radius, colour: `'${n.brown}'` } },
      '/': { roll: 'a' },
      '+': { turn: 'a' },
      '-': { turn: '-a' },
      L: {
        card: {
          set: "state('withering') ? 'brown' : state('yellowing') ? 'yellow' : state('pale') ? 'pale' : 'leaf'",
          length: `${n.leaf} * min(1, age / ${n.leafDays}) * (state('pale') ? ${n.paleSize} : 1)`,
          stalk: { length: n.leafStalk, radius: n.leafStalkRadius, colour: `'${n.green}'`, arch: n.leafArch },
          knee: n.leafKnee,
        },
      },
      W: {
        card: {
          set: "'flower'",
          length: n.flower,
          stalk: { length: n.flowerStalk, radius: n.flowerStalkRadius, colour: `'${n.green}'`, arch: 0 },
          knee: n.flowerKnee,
        },
      },
    },
  }
}
