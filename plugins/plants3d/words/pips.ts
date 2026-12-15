// pips, a growth word (`plants3d.words.ts`): lily of the valley. A creeping root under the ground sends up pips in
// spring, one a few days after the last, each on a runner of root a little longer than the one before it, more pips
// each year as the patch grows, and each year's pips bigger than the last year's until the patch is grown. A pip is two
// leaves, each wrapped in a sheath, rolled opposite each other; from its second year a pip also sends up a flower stalk
// with bells hanging along its top, one side then the other, each bell opening a few days after the one below it. The
// bells drop, but every few bells one sets a berry, green and then ripe. The stalk arches over more the more bells it
// carries and the longer they have hung. The leaves and their sheaths go yellow and flop in autumn, and everything above
// the root dies back before winter; the root makes new pips next spring. A cut leaves a stump.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   shootStart, shootEnd the days of spring the root sends up pips between
//   shootEvery           days between one pip and the next
//   shoots               the pips the root sends up in its first, second, and each later year
//   sizes                how big a pip is in the root's first, second, and each later year
//   roll, rollFrom       degrees each pip's runner is rolled round from the last, and the first one's
//   lie                  degrees a runner is turned out from straight up, so it runs along the ground
//   firstRhizome         metres: the first pip's runner
//   rhizome, rhizomeGain, rhizomeYear   metres: the second pip's runner, more for each pip after, more for each year
//   rhizomeRadius, rhizomeColour        a runner's stem
//   leafLean             degrees a leaf leans out from the pip
//   leafRoll             degrees the second leaf is rolled round from the first
//   flowersFrom          the root's year its pips first flower
//   stalkRoll, stalkLean degrees the flower stalk is rolled and leans out from the pip
//   internodes           the internodes of the flower stalk
//   bells                the bells on it, one on each of its top internodes
//   bellRoll, bellTurn   degrees a bell is rolled, to one side then the other, and turned out from the stalk
//   berryEvery           every this many bells, one, the lowest first, sets a berry
//   open                 days a bell is a bud before it opens
//   fall                 days a bell hangs before it drops, or sets its berry
//   stagger              days each bell is behind the one below it
//   ripe                 the day of the year a berry is ripe
//   dieBack              the day of the year everything above the root dies
//   turns                the day of the year the leaves and their sheaths turn
//   sheath, sheathStart, sheathDays   metres: a sheath's full length; the part of it it starts at, reached in full over
//                        sheathDays days
//   sheathRadius         metres: a sheath's radius
//   green, sheathAutumn  colours of a sheath, and of a leaf's stalk; a sheath's once it turns
//   bend, bendGrow, bendDays          degrees a sheath bends over, and the more it bends over its first bendDays days
//   flop, flopDays       degrees more a sheath bends each day after it turns, for flopDays days
//   leaf, leafStart, leafDays         metres: a leaf's full length; the part of it it starts at, reached in full over
//                        leafDays days
//   leafStalkRadius      metres: a leaf's stalk's radius
//   internode, internodeStart, internodeDays   metres: a stalk internode's full length; the part of it it starts at,
//                        reached in full over internodeDays days
//   stalkRadius, stalkTaper   metres: the stalk's radius at its foot, and how much less at its top
//   stalkGreen, stalkAutumn, stalkTurns   colours of the stalk, before and after it turns on the day stalkTurns
//   archFrom             how far up the stalk it starts to arch, 0 its foot and 1 its top
//   arch, archPerBell, archPerDay, archDays   degrees the stalk arches, more for each bell it carries, and more for
//                        each day its oldest bell has hung, up to archDays days
//   bud, budGrow, budDays    metres: a bud's length when it is made, and the more it grows over budDays days
//   bell                 metres: an open bell's, and a berry's, length
//   bellStalk, bellStalkRadius, bellStalkColour   a bell's stalk; its length in metres
//   bellArch, bellKnee   degrees a bell's stalk arches, and the bell hangs at its end
//   stump, stumpRadius, stumpColour   the stump a cut leaves; its length in metres
// Its pictures: leaf, autumn, bud, bell, berry.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, table, type Grows } from '../plants3d.words.ts'

export const pips: Grows = n => {
  const size = `(${table('year', n.sizes)})`
  const stalk = [`[ /(a:${n.stalkRoll}) &(a:${n.stalkLean})`]
  for (let i = 0; i < n.internodes; i++) {
    stalk.push(`I(i:${i}, z:z)`)
    const k = i - (n.internodes - n.bells)
    if (k >= 0) stalk.push(`[ /(a:${k % 2 ? -n.bellRoll : n.bellRoll}) &(a:${n.bellTurn}) B(i:${k}, z:z) ]`)
  }
  stalk.push(']')
  const leaf = `&(a:${n.leafLean}) S(z:${size}) L(z:${size})`
  return {
    seed: 'R(yr:-1, n:0)',
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X',
    rules: [
      { of: 'R', if: 'yr != year', to: 'R(yr:year, n:0)' },
      {
        of: 'R',
        if: `day >= ${n.shootStart} + ${n.shootEvery} * n && day < ${n.shootEnd} && n < (${table('year', n.shoots)})`,
        to: `[ /(a:n * ${n.roll} + ${n.rollFrom}) &(a:${n.lie}) M(l:n == 0 ? ${n.firstRhizome} : ${n.rhizome} + ${n.rhizomeGain} * n + ${n.rhizomeYear} * year) U [ ${leaf} ] [ /(a:${n.leafRoll}) ${leaf} ] F(z:${size}, f:year >= ${n.flowersFrom} ? 1 : 0) ] R(n:n + 1)`,
      },
      { of: 'F', if: 'f == 1', to: stalk.join(' ') },
      { of: 'F', to: '' },
      { of: 'B', if: `i % ${n.berryEvery} != 0 && age >= ${n.fall} + ${n.stagger} * i`, to: '' },
      ...['M', 'U', '/', '&', 'S', 'L', 'I', 'B', 'X'].map(of => ({ of, if: `day >= ${n.dieBack}`, to: '' })),
    ],
    draw: {
      '/': { roll: 'a' },
      '&': { pitch: 'a' },
      U: { up: 180 },
      M: { stem: { length: 'l', radius: n.rhizomeRadius, colour: `'${n.rhizomeColour}'` } },
      S: {
        stem: {
          length: `z * ${n.sheath} * min(1, ${n.sheathStart} + age / ${n.sheathDays})`,
          radius: `z * ${n.sheathRadius}`,
          colour: `day >= ${n.turns} ? '${n.sheathAutumn}' : '${n.green}'`,
          bend: `${n.bend} + min(age / ${n.bendDays}, 1) * ${n.bendGrow} + (day >= ${n.turns} ? min(day - ${n.turns}, ${n.flopDays}) * ${n.flop} : 0)`,
        },
      },
      L: {
        card: {
          set: `day >= ${n.turns} ? 'autumn' : 'leaf'`,
          length: `z * ${n.leaf} * min(1, ${n.leafStart} + age / ${n.leafDays})`,
          stalk: { length: 0, radius: n.leafStalkRadius, colour: `'${n.green}'`, arch: 0 },
          knee: 0,
        },
      },
      I: {
        stem: {
          length: `z * ${n.internode} * min(1, ${n.internodeStart} + age / ${n.internodeDays})`,
          radius: `z * (${n.stalkRadius} - ${n.stalkTaper} * i / ${n.internodes})`,
          colour: `day >= ${n.stalkTurns} ? '${n.stalkAutumn}' : '${n.stalkGreen}'`,
          bend: `along < ${n.archFrom} ? 0 : (along - ${n.archFrom}) * (${n.arch} + ${n.archPerBell} * carries('B') + ${n.archPerDay} * min(oldest('B'), ${n.archDays}))`,
        },
      },
      B: {
        card: {
          set: `i % ${n.berryEvery} == 0 && age >= ${n.fall} + ${n.stagger} * i ? (day >= ${n.ripe} ? 'berry' : 'bud') : age < ${n.open} + ${n.stagger} * i ? 'bud' : 'bell'`,
          length: `z * (age < ${n.open} + ${n.stagger} * i ? ${n.bud} + ${n.budGrow} * min(1, age / ${n.budDays}) : ${n.bell})`,
          stalk: { length: `z * ${n.bellStalk}`, radius: n.bellStalkRadius, colour: `'${n.bellStalkColour}'`, arch: n.bellArch },
          knee: n.bellKnee,
        },
      },
      X: { stem: { length: n.stump, radius: n.stumpRadius, colour: `'${n.stumpColour}'` } },
    },
  }
}
