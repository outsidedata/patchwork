// whorls, a growth word (`plants3d.words.ts`): a spruce. The seedling stands as a short stem with a ring of seed
// leaves round its top, which fall after a time. Each year, once the leader's bud breaks, the leader grows a year's
// length in two internodes, needles along it, longer each year up to a most. From a set year it puts out a whorl of
// branches round the top of each year's shoot, more each year until a whole whorl, each year's whorl rolled round
// from the last; once whorls are whole it also puts out a few weaker branches halfway up the year's shoot. A little
// later in the year each branch grows on by a year's length in two internodes, shorter the further out from the trunk
// it is, and a strong branch, once it has grown some years, forks into two side shoots, each weaker than it. Branches
// bend down under what they carry and rise toward their tips. Needles fall after some years. A cut leaves a stump; a
// pinched leader or branch tip stops.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   seedling             metres: the seedling's stem
//   seedLeaves           how many seed leaves ring its top, evenly round
//   seedLeafPitch        degrees each seed leaf is pitched out
//   seedLeaf, seedLeafStart, seedLeafGrowDays   metres: a seed leaf's length, the share of it it opens at, and the days
//                        it takes to grow to it
//   seedLeafStalkRadius, seedLeafStalkColour    a seed leaf's stalk
//   seedLeafDays         days a seed leaf lasts
//   flush                the day of the year the leader's bud breaks
//   leader, leaderGain, leaderMost  metres: a year's leader in the first year, the more each year, and the most it is
//   whorlFrom            the year the first whorl is put out
//   whorls               how many branches each year's whorl has, a year after another from whorlFrom; the last for
//                        every year after
//   whorlTwist           degrees each year's whorl is rolled round from the last's
//   whorlPitch           degrees a whorl branch is pitched out
//   whorlVigour          a whorl branch's vigour
//   between              how many weaker branches grow halfway up the year's shoot, once whorls are whole, evenly round
//   betweenRoll          degrees the first of them is rolled round from the whorl's first
//   betweenPitch         degrees each is pitched out
//   betweenVigour        their vigour
//   branchFlush          the day of the year a branch's bud breaks
//   branch               metres: a year's growth of a branch off the trunk, at vigour 1
//   twig, twiglet        metres: a year's growth of a side shoot, and of every shoot further out
//   branchYoung, branchGain   the share of that a branch grows in the plant's first year, and the more each year
//   forkAfter            the years a branch grows before it forks
//   forkVigour           the least vigour a branch forks at
//   forkTurn             degrees each of a fork's two side shoots is turned out
//   forkVigourShare      a side shoot's vigour, as a share of its branch's
//   shootDays            days a shoot takes to grow to its full length
//   shootStart           the share of its full length a shoot starts at
//   leaderRadius, branchRadius   metres: a stem's radius, on the trunk and on the branches
//   thicken, thickenPower        metres a stem thickens by, by the stems it carries to the power thickenPower
//   barkYoung, barkOld   days a stem's bark is young, and before it is old
//   shoot, bark, oldBark colours of a stem's young, grown and old bark
//   branchBend, branchSag, branchSagPer  degrees a branch off the trunk is bent down, the most more it sags, and the
//                        more for each stem it carries
//   twigBend, twigSag, twigSagPer        the same for every shoot further out
//   rise                 degrees a branch rises toward its tip
//   needleNew            days a shoot's needles are new
//   leaderSpray, leaderSprayLength  metres: the leader's needles' length, and the more for each metre of its shoot
//   spray, sprayLength   the same on the branches
//   needleStalkRadius, needleStalkColour   the needles' stalk
//   needleDays           days needles last
//   stumpLength, stumpRadius, stumpColour  the stump a cut leaves
// Its pictures: spray, new, leader, leader_new, seedleaf.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, type Grows } from '../plants3d.words.ts'

export const whorls: Grows = n => {
  const leader = `min(${n.leaderMost}, ${n.leader} + ${n.leaderGain} * year) / 2`
  const needles = `[ N(o:0, s:${leader}) ]`
  const internode = `I(o:0, s:${leader}, y:year)`
  const whorl = (count: number) =>
    Array.from({ length: count }, (_, i) => `[ Wr(a:year * ${n.whorlTwist} + ${(i * 360) / count}) Wp(a:${n.whorlPitch}) B(o:1, v:${n.whorlVigour}, yr:-1, k:0) ] `).join('')
  const between = Array.from(
    { length: n.between },
    (_, i) => `[ Wr(a:year * ${n.whorlTwist} + ${n.betweenRoll + (i * 360) / n.between}) Wp(a:${n.betweenPitch}) B(o:1, v:${n.betweenVigour}, yr:-1, k:0) ] `,
  ).join('')
  const year = `${needles} ${internode} ${needles} ${internode} ${needles} T(yr:year)`
  const whole = `${needles} ${internode} ${between}${needles} ${internode} ${needles} T(yr:year)`
  const flush = `yr != year && day >= ${n.flush}`
  const counts: number[] = n.whorls
  const branch = `(o == 1 ? ${n.branch} * v : o == 2 ? ${n.twig} : ${n.twiglet}) * min(1, ${n.branchYoung} + ${n.branchGain} * year) / 2`
  const grows = `[ N(o:o, s:${branch}) ] I(o:o, s:${branch}, y:year) [ N(o:o, s:${branch}) ] I(o:o, s:${branch}, y:year) B(yr:year, k:k + 1)`
  const grown = `s * clamp(age / ${n.shootDays}, ${n.shootStart}, 1)`
  const seedLeaves = Array.from({ length: n.seedLeaves }, (_, i) => ` [ Cr(a:${Math.round((i * 360) / n.seedLeaves)}) Cp(a:${n.seedLeafPitch}) C ]`).join('')
  return {
    seed: `I(o:0, s:${n.seedling}, y:0)${seedLeaves} T(yr:-1)`,
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X',
    tips: { T: '', B: '' },
    rules: [
      { of: 'T', if: `${flush} && year < ${n.whorlFrom}`, to: year },
      ...counts.slice(0, -1).map((c, i) => ({ of: 'T', if: `${flush} && year == ${n.whorlFrom + i}`, to: whorl(c) + year })),
      { of: 'T', if: flush, to: whorl(counts[counts.length - 1]) + whole },
      {
        of: 'B',
        if: `yr != year && day >= ${n.branchFlush} && k >= ${n.forkAfter} && v >= ${n.forkVigour}`,
        to: `[ St(a:${n.forkTurn}) Q(o:o + 1, v:v * ${n.forkVigourShare}) ] [ St(a:-${n.forkTurn}) Q(o:o + 1, v:v * ${n.forkVigourShare}) ] ${grows}`,
      },
      { of: 'B', if: `yr != year && day >= ${n.branchFlush}`, to: grows },
      { of: 'Q', to: 'B(o:o, v:v, yr:-1, k:0)' },
      { of: 'N', if: `age >= ${n.needleDays}`, to: '' },
      { of: 'C', if: `age >= ${n.seedLeafDays}`, to: '' },
      { of: 'Cr', if: `age >= ${n.seedLeafDays}`, to: '' },
      { of: 'Cp', if: `age >= ${n.seedLeafDays}`, to: '' },
    ],
    draw: {
      I: {
        stem: {
          length: grown,
          radius: `(o == 0 ? ${n.leaderRadius} : ${n.branchRadius}) + ${n.thicken} * pow(carries('I') + 1, ${n.thickenPower})`,
          colour: `age < ${n.barkYoung} ? '${n.shoot}' : age < ${n.barkOld} ? '${n.bark}' : '${n.oldBark}'`,
          bend: `o == 0 ? 0 : o == 1 ? ${n.branchBend} + min(${n.branchSag}, ${n.branchSagPer} * carries('I')) : ${n.twigBend} + min(${n.twigSag}, ${n.twigSagPer} * carries('I'))`,
          rise: `o == 0 ? 0 : along * along * ${n.rise}`,
        },
      },
      Wr: { roll: 'a' },
      Wp: { pitch: 'a' },
      St: { turn: 'a' },
      Cr: { roll: 'a' },
      Cp: { pitch: 'a' },
      N: {
        card: {
          set: `o == 0 ? (age < ${n.needleNew} ? 'leader_new' : 'leader') : age < ${n.needleNew} ? 'new' : 'spray'`,
          length: `o == 0 ? ${n.leaderSpray} + ${n.leaderSprayLength} * ${grown} : ${n.spray} + ${n.sprayLength} * ${grown}`,
          stalk: { length: 0, radius: n.needleStalkRadius, colour: `'${n.needleStalkColour}'`, arch: 0 },
          knee: 0,
          face: "'turtle'",
        },
      },
      C: {
        card: {
          set: "'seedleaf'",
          length: `${n.seedLeaf} * min(1, ${n.seedLeafStart} + age / ${n.seedLeafGrowDays})`,
          stalk: { length: 0, radius: n.seedLeafStalkRadius, colour: `'${n.seedLeafStalkColour}'`, arch: 0 },
          knee: 0,
        },
      },
      X: { stem: { length: n.stumpLength, radius: n.stumpRadius, colour: `'${n.stumpColour}'` } },
    },
  }
}
