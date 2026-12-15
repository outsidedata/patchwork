// runners, a growth word (`plants3d.words.ts`): the runners a strawberry's crown sends out. Through summer a crown
// sends out a runner every few days, each rolled round from the last, more of them after a mother crown's first year,
// and none from a baby crown the year it is set down. A runner lies out low along the ground, a node every few days,
// bending down to the ground when it is above it, red and browning late in the year; at a few of its nodes it sets down
// a baby crown, which grows as the mother does, and after its last node it stops. Runners die back before winter, and
// by next year the babies stand on their own. A runner pinched stops.
//
// Its numbers:
//   start, end           the days of the year a crown sends out runners between
//   every                days between one runner and the next
//   runners              the runners a mother crown sends out in its first, and each later, year
//   babyRunners          the runners a baby crown sends out each year after the one it is set down
//   roll, rollFrom       degrees each runner is rolled round from the last, and the first one's
//   babyRoll             degrees more a baby crown's runners are rolled
//   lie                  degrees a runner is turned out from straight up
//   nodeDays             days between one node of a runner and the next
//   nodes                the nodes of a runner
//   crowns               the nodes, counted from 0, at which a runner sets down a baby crown
//   dieBack              the day of the year runners die
//   internode, internodeDays     metres: an internode's length, reached over internodeDays days
//   radius               metres: a runner's radius
//   red, brown, browns   colours of a runner, before and after the day browns
//   firstDroop, droop    degrees the first and each later internode is turned down
//   bend, bendFrom, bendTo   degrees a runner bends down while it is between bendFrom and bendTo metres above the ground
// Its pictures: none of its own; the crowns it sets down are the crown's.
import { table, type Grows } from '../plants3d.words.ts'

export const runners: Grows = n => ({
  tips: { N: '' },
  rules: [
    {
      of: 'M',
      if: `day >= ${n.start} + ${n.every} * r && day < ${n.end} && r < (v == 0 ? (${table('year', n.runners)}) : (year > y ? ${n.babyRunners} : 0))`,
      to: `[ H /(a:r * ${n.roll} + ${n.rollFrom} + v * ${n.babyRoll}) &(a:${n.lie}) N(k:0, y:year, at:0) ] M(r:r + 1)`,
    },
    { of: 'N', if: `day >= ${n.dieBack}`, to: '' },
    {
      of: 'N',
      if: `age - at >= ${n.nodeDays} && (${n.crowns.map((k: number) => `k == ${k}`).join(' || ')})`,
      to: 'I(y:y, k:k) [ H C M(v:1, y:year, n:0, nt:0, f:0, fy:year, r:0) ] N(k:k + 1, at:age)',
    },
    { of: 'N', if: `age - at >= ${n.nodeDays} && k < ${n.nodes}`, to: 'I(y:y, k:k) N(k:k + 1, at:age)' },
  ],
  draw: {
    I: {
      stem: {
        length: `min(age / ${n.internodeDays}, 1) * ${n.internode}`,
        radius: `year > y || day >= ${n.dieBack} ? 0 : ${n.radius}`,
        colour: `day >= ${n.browns} ? '${n.brown}' : '${n.red}'`,
        down: `k == 0 ? ${n.firstDroop} : ${n.droop}`,
        bend: `gap > ${n.bendFrom} && gap < ${n.bendTo} ? ${n.bend} : 0`,
      },
    },
  },
})
