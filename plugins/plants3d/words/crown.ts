// crown, a growth word (`plants3d.words.ts`): a strawberry's crown, the mother plant and every baby a runner sets down.
// Through the year a crown sends out leaves, each rolled round from the last, the first few quickly and then one every
// few days, slower in autumn and slower on a baby, none in winter; a leaf stands up at first and lies down as it ages,
// and a late leaf, made in autumn, is smaller, lies flat over winter, goes winter-coloured and lives on into spring. In
// spring it sends up trusses, one every few days, each a stalk with a few flowers that face up while they are open,
// then drop their petals and hang as berries, green, white and then ripe; the stalk droops under them, and truss and
// berries die when the season's fruit is done. A mother crown sends more trusses after its first year; a baby sends
// none the year it is set down. Each year the crown starts counting its trusses and runners again. A cut leaves a stump.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   roll                 degrees each truss and each leaf is rolled round from the last
//   trussRollFrom        degrees the first truss is rolled
//   trussStart, trussEnd the days of spring a crown sends up trusses between
//   trussEvery           days between one truss and the next
//   trusses              the trusses a mother crown sends up in its first, and each later, year
//   babyTrusses          the trusses a baby crown sends up each year after the one it is set down
//   trussLean            degrees a truss leans out from the crown
//   trussStalks          the stalk pieces of a truss
//   flowers              the flowers on a truss
//   flowerRoll           degrees each flower is rolled round from the last
//   flowerLean           degrees a flower leans out from its truss
//   trussDays            days a truss and its berries live
//   firstLeaves          the leaves a crown makes first, one every firstLeafEvery days
//   firstLeafEvery
//   leafEvery, babyLeafEvery   days between one leaf and the next after the first, on a mother and on a baby crown
//   late                 the day of the year from which a leaf made is a late leaf
//   lateLeafEvery        days between one leaf and the next from that day
//   sizes                how big a mother crown's leaves are in its first, and each later, year
//   babySize, babyFirstSize    how big a baby crown's leaves are, and in the year it is set down
//   lateSize             how much smaller a late leaf is
//   leafDays, lateLeafDays     days a leaf, and a late leaf, lives
//   lie, lieGrow         degrees a leaf is pitched down from upright when made, and the more as it settles
//   settleDays           days a leaf takes to settle, lying down and its stalk arching
//   winterLie            degrees a late leaf is pitched down in winter, until the day winterLieTo of next year
//   winterLieTo
//   crown, crownRadius, crownColour   the crown's stem; its length in metres
//   stump, stumpRadius, stumpColour   the stump a cut leaves; its length in metres
//   trussStalk, trussStalkDays   metres: a truss stalk piece's length, reached over trussStalkDays days
//   stalkRadius, stalkColour     metres: a truss stalk's radius, and its colour and a fruit stalk's
//   droop, droopFrom, droopMost  degrees a truss stalk droops each day from its droopFrom'th day, up to droopMost
//   flowering            days a flower is open, facing faceUp degrees more toward straight up
//   faceUp
//   green, white, ripe   the age a berry stops being green, white, and ripe
//   leafWinterTo         the day of next year until which a late leaf is winter-coloured
//   oldLeaf              days from which a leaf is autumn-coloured
//   autumnLeaf           days from which a leaf is autumn-coloured in autumn
//   leaf, leafGrowDays   metres: a leaf's length, reached over leafGrowDays days
//   leafStalk, leafStalkGrow, leafStalkDays   metres: a leaf stalk's length when made, and the more it grows over
//                        leafStalkDays days
//   leafStalkRadius, leafStalkColour
//   leafArch             degrees a leaf stalk arches once the leaf has settled
//   leafKnee             degrees a leaf is turned down at the end of its stalk, less its lie and its stalk's arch
//   flower               metres: a flower's length
//   berry, berryGrow     metres: a green berry's length, and the more it grows each day
//   whiteBerry, ripeBerry    metres: a white and a ripe berry's length
//   fruitStalk, fruitStalkRadius   metres: a flower's or berry's stalk
//   fruitArch            degrees a berry's stalk arches
//   flowerKnee, fruitKnee    degrees a flower and a berry are turned down at the end of their stalk
// Its pictures: leaf, autumn, winter, flower, green, white, ripe.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, table, type Grows } from '../plants3d.words.ts'

export const crown: Grows = n => {
  const flowers: string[] = []
  for (let i = 0; i < n.flowers; i++) flowers.push(`[ ${i ? `/(a:${i * n.flowerRoll}) ` : ''}&(a:${n.flowerLean}) W F ]`)
  const stalks = Array(n.trussStalks).fill('S').join(' ')
  const lie = `b >= ${n.late} && (day >= ${n.winter} || day < ${n.winterLieTo}) ? ${n.winterLie} : ${n.lie} + min(age / ${n.settleDays}, 1) * ${n.lieGrow}`
  return {
    seed: 'H C M(v:0, y:0, n:0, nt:0, f:0, fy:0, r:0)',
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X',
    rules: [
      { of: 'M', if: 'fy != year', to: 'M(f:0, r:0, fy:year)' },
      {
        of: 'M',
        if: `day >= ${n.trussStart} + ${n.trussEvery} * f && day < ${n.trussEnd} && f < (v == 0 ? (${table('year', n.trusses)}) : (year > y ? ${n.babyTrusses} : 0))`,
        to: `[ H /(a:f * ${n.roll} + ${n.trussRollFrom}) &(a:${n.trussLean}) ${stalks} ${flowers.join(' ')} ] M(f:f + 1)`,
      },
      {
        of: 'M',
        if: `day < ${n.winter} && age >= nt + (n < ${n.firstLeaves} ? ${n.firstLeafEvery} : day >= ${n.late} ? ${n.lateLeafEvery} : v == 0 ? ${n.leafEvery} : ${n.babyLeafEvery})`,
        to: `[ H /(a:n * ${n.roll}) E(b:day) L(b:day, z:(v == 0 ? (${table('year', n.sizes)}) : (year > y ? ${n.babySize} : ${n.babyFirstSize})) * (day >= ${n.late} ? ${n.lateSize} : 1)) ] M(n:n + 1, nt:age)`,
      },
      { of: 'L', if: `age >= (b >= ${n.late} ? ${n.lateLeafDays} : ${n.leafDays})`, to: '' },
      { of: 'S', if: `age >= ${n.trussDays}`, to: '' },
      { of: 'F', if: `age >= ${n.trussDays}`, to: '' },
    ],
    draw: {
      H: { up: 180 },
      '/': { roll: 'a' },
      '&': { pitch: 'a' },
      E: { pitch: lie },
      C: { stem: { length: n.crown, radius: n.crownRadius, colour: `'${n.crownColour}'` } },
      X: { stem: { length: n.stump, radius: n.stumpRadius, colour: `'${n.stumpColour}'` } },
      S: {
        stem: {
          length: `min(age / ${n.trussStalkDays}, 1) * ${n.trussStalk}`,
          radius: n.stalkRadius,
          colour: `'${n.stalkColour}'`,
          down: `clamp((age - ${n.droopFrom}) * ${n.droop}, 0, ${n.droopMost})`,
        },
      },
      W: { up: `age < ${n.flowering} ? ${n.faceUp} : 0` },
      L: {
        card: {
          set: `b >= ${n.late} && (day >= ${n.winter} || day < ${n.leafWinterTo}) ? 'winter' : age >= ${n.oldLeaf} || (day >= ${n.autumn} && age >= ${n.autumnLeaf}) ? 'autumn' : 'leaf'`,
          length: `z * min(age / ${n.leafGrowDays}, 1) * ${n.leaf}`,
          stalk: {
            length: `z * (${n.leafStalk} + min(age / ${n.leafStalkDays}, 1) * ${n.leafStalkGrow})`,
            radius: n.leafStalkRadius,
            colour: `'${n.leafStalkColour}'`,
            arch: `min(age / ${n.settleDays}, 1) * ${n.leafArch}`,
          },
          knee: `max(0, ${n.leafKnee} - (${lie}) - min(age / ${n.settleDays}, 1) * ${n.leafArch})`,
        },
      },
      F: {
        card: {
          set: `age < ${n.flowering} ? 'flower' : age < ${n.green} ? 'green' : age < ${n.white} ? 'white' : age < ${n.ripe} ? 'ripe' : ''`,
          length: `age < ${n.flowering} ? ${n.flower} : age < ${n.green} ? ${n.berry} + (age - ${n.flowering}) * ${n.berryGrow} : age < ${n.white} ? ${n.whiteBerry} : ${n.ripeBerry}`,
          stalk: { length: n.fruitStalk, radius: n.fruitStalkRadius, colour: `'${n.stalkColour}'`, arch: `age < ${n.flowering} ? 0 : ${n.fruitArch}` },
          knee: `age < ${n.flowering} ? ${n.flowerKnee} : ${n.fruitKnee}`,
        },
      },
    },
  }
}
