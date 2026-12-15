// bulb, a growth word (`plants3d.words.ts`): a bulb that flowers, then leafs, then rests. On the first day of each year
// after its first, it sends up a flower stalk, which grows to its full height and opens a flower at its top; the flower
// lasts its days and falls, and a stalk with no flower left on it goes in spring. Every few steps of spring and summer
// (and of its first winter) it puts out a strap leaf, each rolled round from the last and leaning further out, until it
// has made its leaves. In the rest season its leaves die back and it begins its count again. A cut leaves a stump.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; spring, summer, autumn, rest: the day each starts (winter at 0)
//   leaves               the leaves it makes in a year
//   leafSteps            a leaf is made one step in every leafSteps
//   leafPhase            the step of each leafSteps a leaf is made at (0 the first)
//   leafRoll, leafRollGain  degrees a leaf is rolled round: leafRoll times its count, and leafRollGain more for each
//   leafTurn, leafTurnGain  degrees a leaf is turned out from upright, and the more for each leaf before it
//   scapeStart           metres: a flower stalk's length when it comes up
//   scape                metres: a flower stalk's full length, where it opens its flower
//   scapeGrow            metres a flower stalk grows a day
//   scapeRadius, scapeColour  a flower stalk's radius, metres, and colour
//   flowerDays           days a flower lasts
//   bulb, bulbRadius, bulbColour  metres: the bulb's height and radius, and its colour
//   leaf, leafGrow, leafDays  metres: a leaf's length when it is made, and the more it grows over leafDays days
//   leafStalk, leafStalkRadius, leafStalkColour, leafArch  a leaf's stalk: metres long and thick, its colour, and the
//                        degrees it arches down
//   leafKnee             degrees a leaf is turned down at its stalk's end
//   flower, flowerGrow, flowerOpenDays  metres: a flower's length when it opens, and the more it grows over
//                        flowerOpenDays days
//   flowerStalk, flowerStalkRadius, flowerArch  a flower's stalk: metres long and thick, and the degrees it arches down
//                        (its colour is the flower stalk's)
//   flowerKnee           degrees a flower is turned down at its stalk's end
// Its pictures: leaf, flower.
// Its states: winter, spring, summer, autumn and rest, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, type Grows } from '../plants3d.words.ts'

export const bulb: Grows = n => ({
  seed: 'Q(n:0, k:0)',
  step: n.step,
  year: n.year,
    states: seasons(n.year, [['winter', 0], ['spring', n.spring], ['summer', n.summer], ['autumn', n.autumn], ['rest', n.rest]]),
  stump: 'X',
  rules: [
    { of: 'Q', if: 'day < step && year >= 1', to: `[ S(l:${n.scapeStart}) ] Q(n:0, k:0)` },
    { of: 'Q', if: "state('rest')", to: 'Q(n:0, k:0)' },
    {
      of: 'Q',
      if: `n < ${n.leaves} && k % ${n.leafSteps} == ${n.leafPhase} && (state('spring') || state('summer') || (state('winter') && year == 0))`,
      to: `[ /(a:${n.leafRoll} * n + ${n.leafRollGain} * n) +(a:${n.leafTurn} + ${n.leafTurnGain} * n) L ] Q(n:n + 1, k:k + 1)`,
    },
    { of: 'Q', to: 'Q(k:k + 1)' },
    { of: 'L', if: "state('rest')", to: '' },
    { of: 'S', if: "state('spring') && last('F')", to: '' },
    { of: 'S', if: `l >= ${n.scape} && last('F')`, to: 'S F' },
    { of: 'S', to: `S(l:min(${n.scape}, l + ${n.scapeGrow} * step))` },
    { of: 'F', if: `age > ${n.flowerDays}`, to: '' },
  ],
  draw: {
    Q: { stem: { length: n.bulb, radius: n.bulbRadius, colour: `'${n.bulbColour}'` } },
    '/': { roll: 'a' },
    '+': { turn: 'a' },
    S: { stem: { length: 'l', radius: n.scapeRadius, colour: `'${n.scapeColour}'` } },
    L: {
      card: {
        set: "'leaf'",
        length: `${n.leaf} + ${n.leafGrow} * min(1, age / ${n.leafDays})`,
        stalk: { length: n.leafStalk, radius: n.leafStalkRadius, colour: `'${n.leafStalkColour}'`, arch: n.leafArch },
        knee: n.leafKnee,
      },
    },
    F: {
      card: {
        set: "'flower'",
        length: `${n.flower} + ${n.flowerGrow} * min(1, age / ${n.flowerOpenDays})`,
        stalk: { length: n.flowerStalk, radius: n.flowerStalkRadius, colour: `'${n.scapeColour}'`, arch: n.flowerArch },
        knee: n.flowerKnee,
      },
    },
  },
})
