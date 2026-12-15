// shuttlecock, a growth word (`plants3d.words.ts`): a fern that grows from a crown. Each spring the crown sends up its
// fronds one after another, each rolled round from the last and leaning out from the middle, so they stand in a ring
// like a shuttlecock; a frond comes up curled tight and unrolls from its foot to its tip, and as it does its stem
// lengthens and its pinnae open, longest a little above the middle. An older crown thickens and sends up more and
// bigger fronds. In late summer, from its second year on, a few fertile fronds come up in the middle, stiff and short,
// green and then brown; they stand through the winter and drop in the next spring. In autumn the fronds turn yellow,
// then brown, and sag; at winter they die back to a stub at the crown, which rots away. A cut leaves a stump.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0); fronds die at winter
//   crown                metres: the crown's radius in its first year
//   crownGrow            metres the crown's radius grows a year, for `crownYears` years
//   crownYears
//   crownTip             metres: the radius of the crown's top
//   crownLength          metres: the length of the crown and of its top
//   crownColour          the crown's colour
//   sizes                the size of a frond, fertile or not, in each year of the plant's life, the last for every
//                        year after
//   fronds               how many fronds the crown sends up in each year, the last for every year after
//   frondFirst           the day of the year the first frond comes up
//   frondEvery           days between one frond and the next
//   frondUntil           the day of the year after which no frond comes up
//   frondRoll            degrees each frond is rolled round from the last, frondRollStart the first's
//   frondRollStart
//   frondLean            degrees a frond leans out, and frondLeanStep more for each of frondLeanSteps fronds in turn
//   frondLeanStep
//   frondLeanSteps
//   frondShrink          the part of its size a frond is smaller for each frond that came up before it that year
//   pieces               the pieces a frond is made of, from its foot to its tip
//   stipePieces          the pieces at a frond's foot that carry no pinnae
//   stipe, piece         metres: the length of a piece at the foot, and of every other piece, at full size
//   pieceStart           a piece's length when it is made, a part of its full length, and pieceGrow the part more
//   pieceGrow            it grows as it unrolls
//   unroll               days each piece unrolls after the one below it
//   pieceFrom, pieceDays   days after it is made a piece starts to lengthen, and the days it takes
//   rachisRadius         metres: a frond's stem's radius at its foot, rachisTaper less at its tip
//   rachisTaper
//   youngRadius          metres more a piece is when it is made, lost as it unrolls
//   youngFrom, youngDays   days after it is made a piece starts to thin, and the days it takes
//   rachisBend           degrees each piece is bent back from the one below it, and rachisArch more out at the tip
//   rachisArch
//   curl, curlTip        degrees each piece is curled in before it unrolls, at the foot, and more at the tip
//   uncurlFrom, uncurlDays days after it is made a piece starts to unroll, and the days it takes
//   turns, withers       the day of the year the fronds turn yellow, and brown
//   sagDays              days the fronds sag for after they go brown
//   rachisSag            degrees each piece bends back for each day of sagging
//   green, turned, withered   colours of a frond's stem: green, yellow, brown
//   pinnaTurn            degrees a pinna is turned out from the frond's stem
//   pinna                metres: a pinna's length at full size
//   widest               how far up a frond its longest pinnae are, a part of its length; aboveWidest, the part of
//   aboveWidest          its length above them
//   pinnaBase            a pinna's length at the frond's foot, a part of the longest, and pinnaRise the part more
//   pinnaRise            up to the longest
//   pinnaTipShrink       the part of the longest a pinna is shorter at the tip
//   pinnaFrom, pinnaDays days after a piece is made its pinnae start to open, and the days they take
//   pinnaStalkRadius, pinnaStalk   a pinna's stalk's radius (metres) and colour
//   pinnaKnee            degrees a pinna is turned down, and pinnaSag more for each day of sagging
//   pinnaSag
//   fertiles             how many fertile fronds the crown sends up in each year, the last for every year after
//   fertileFirst         the day of the year the first fertile frond comes up
//   fertileEvery         days between one fertile frond and the next
//   fertileUntil         the day of the year after which no fertile frond comes up
//   fertileRoll          degrees each fertile frond is rolled round from the last, fertileRollStart the first's
//   fertileRollStart
//   fertileLean          degrees a fertile frond leans out
//   fertilePieces        the pieces a fertile frond is made of
//   fertileEach          the pieces a fertile frond makes at each step
//   fertileTurn          degrees a fertile frond's pinnules are turned out from its stem
//   fertileKeep          days a fertile frond stands; after them it drops from fertileShed, the day of the year, on
//   fertileShed
//   fertileBend          degrees each fertile piece is bent from the one below it once open
//   fertileCurl          degrees each fertile piece is curled in when it is made, unrolled over fertileUncurlDays
//   fertileUncurlDays
//   fertilePiece         metres: a fertile piece's length at full size
//   fertilePieceStart    a fertile piece's length when it is made, a part of its full length, and its full length
//   fertilePieceDays     reached after fertilePieceDays days
//   fertileRadius        metres: a fertile frond's stem's radius at its foot, fertileTaper the part less at its tip
//   fertileTaper
//   fertileBrowns        days a fertile frond's stem stays green
//   fertileGreen, fertileBrown   colours of a fertile frond's stem, green and brown; its pinnules' stalks are green
//   pinnule              metres: a pinnule's length at full size
//   pinnuleFrom          the first fertile piece that carries pinnules
//   pinnuleFullTo        the first piece whose pinnules are shorter, pinnuleTaper pieces before they are gone
//   pinnuleTaper
//   pinnuleDays          days a pinnule takes to reach full size
//   pinnuleStalkRadius   metres: a pinnule's stalk's radius
//   sporesBrown          days a pinnule stays green
//   stumpKeep            days the stub a frond leaves, or a cut leaves, stands before it rots away
//   stumpLength, stumpRadius, stumpColour   the stub
// Its pictures: pinna, autumn, fertile, fertile_brown.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, table, type Grows } from '../plants3d.words.ts'

export const shuttlecock: Grows = n => {
  const size = `(${table('year', n.sizes)})`
  const dead = `day >= ${n.winter}`
  const shed = `age > ${n.fertileKeep} && day >= ${n.fertileShed} && day < ${n.winter}`
  const sag = `(day >= ${n.withers} && day < ${n.winter} ? min(day - ${n.withers}, ${n.sagDays}) : 0)`
  const along = `i / ${n.pieces}`
  const open = (from: number, days: number) => `clamp((age - ${from} - ${n.unroll} * i) / ${days}, 0, 1)`
  const frond = Array.from({ length: n.pieces }, (_, i) =>
    `E(i:${i}) I(i:${i}, z:z) [ +(a:${n.pinnaTurn}) P(i:${i}, z:z) ] [ -(a:${n.pinnaTurn}) P(i:${i}, z:z) ]`).join(' ')
  const fertile = Array.from({ length: n.fertileEach }, (_, j) =>
    `G(i:i + ${j}) J(i:i + ${j}, z:z) [ S(a:${n.fertileTurn}) D(i:i + ${j}, z:z) ] [ S(a:-${n.fertileTurn}) D(i:i + ${j}, z:z) ]`).join(' ')
  return {
    seed: 'C(k:0) C(k:1) K(yr:-1, n:0, f:0)',
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X(s:0)',
    rules: [
      { of: 'K', if: 'yr != year', to: 'K(yr:year, n:0, f:0)' },
      {
        of: 'K',
        if: `day >= ${n.frondFirst} + ${n.frondEvery} * n && day < ${n.frondUntil} && n < (${table('year', n.fronds)})`,
        to: `[ O(a:n * ${n.frondRoll} + ${n.frondRollStart}) V(a:${n.frondLean} + ${n.frondLeanStep} * (n % ${n.frondLeanSteps})) F(i:0, z:${size} * (1 - ${n.frondShrink} * n)) ] K(n:n + 1)`,
      },
      {
        of: 'K',
        if: `day >= ${n.fertileFirst} + ${n.fertileEvery} * f && day < ${n.fertileUntil} && f < (${table('year', n.fertiles)})`,
        to: `[ Y(a:f * ${n.fertileRoll} + ${n.fertileRollStart}) Z(a:${n.fertileLean}) Q(i:0, z:${size}) ] K(f:f + 1)`,
      },
      { of: 'F', if: dead, to: '' },
      { of: 'F', to: frond },
      { of: 'Q', if: `i >= ${n.fertilePieces} || (${shed})`, to: '' },
      { of: 'Q', to: `${fertile} Q(i:i + ${n.fertileEach})` },
      { of: 'I', if: `${dead} && i == 0`, to: 'X(s:1)' },
      { of: 'I', if: dead, to: '' },
      { of: 'E', if: dead, to: '' },
      { of: 'P', if: dead, to: '' },
      { of: '+', if: dead, to: '' },
      { of: '-', if: dead, to: '' },
      { of: 'S', if: shed, to: '' },
      { of: 'G', if: shed, to: '' },
      { of: 'J', if: shed, to: '' },
      { of: 'D', if: shed, to: '' },
      { of: 'Y', if: shed, to: '' },
      { of: 'Z', if: shed, to: '' },
      { of: 'X', if: `age > ${n.stumpKeep}`, to: '' },
    ],
    draw: {
      C: {
        stem: {
          length: n.crownLength,
          radius: `k == 0 ? min(year, ${n.crownYears}) * ${n.crownGrow} + ${n.crown} : ${n.crownTip}`,
          colour: `'${n.crownColour}'`,
        },
      },
      O: { roll: 'a' },
      V: { pitch: 'a' },
      Y: { roll: 'a' },
      Z: { pitch: 'a' },
      '+': { turn: 'a' },
      '-': { turn: '-a' },
      E: {
        pitch: `${n.rachisBend} + ${n.rachisArch} * ${along} * ${along} + ${sag} * ${n.rachisSag} - (${n.curl} + ${n.curlTip} * ${along}) * (1 - ${open(n.uncurlFrom, n.uncurlDays)})`,
      },
      I: {
        stem: {
          length: `z * (i < ${n.stipePieces} ? ${n.stipe} : ${n.piece}) * (${n.pieceStart} + ${n.pieceGrow} * ${open(n.pieceFrom, n.pieceDays)})`,
          radius: `z * (${n.rachisRadius} - ${n.rachisTaper} * ${along}) + z * ${n.youngRadius} * (1 - ${open(n.youngFrom, n.youngDays)})`,
          colour: `day >= ${n.withers} ? '${n.withered}' : day >= ${n.turns} ? '${n.turned}' : '${n.green}'`,
        },
      },
      P: {
        card: {
          set: `day >= ${n.turns} ? 'autumn' : 'pinna'`,
          length: `z * ${n.pinna} * (i < ${n.stipePieces} ? 0 : ${along} < ${n.widest} ? ${n.pinnaBase} + ${n.pinnaRise} * ${along} / ${n.widest} : 1 - ${n.pinnaTipShrink} * (${along} - ${n.widest}) / ${n.aboveWidest}) * ${open(n.pinnaFrom, n.pinnaDays)}`,
          stalk: { length: 0, radius: n.pinnaStalkRadius, colour: `'${n.pinnaStalk}'`, arch: 0 },
          knee: `${n.pinnaKnee} + ${sag} * ${n.pinnaSag}`,
          face: "'turtle'",
        },
      },
      G: { pitch: `${n.fertileBend} - ${n.fertileCurl} * clamp(1 - age / ${n.fertileUncurlDays}, 0, 1)` },
      J: {
        stem: {
          length: `z * ${n.fertilePiece} * min(1, ${n.fertilePieceStart} + age / ${n.fertilePieceDays})`,
          radius: `z * ${n.fertileRadius} * (1 - ${n.fertileTaper} * i / ${n.fertilePieces})`,
          colour: `age < ${n.fertileBrowns} ? '${n.fertileGreen}' : '${n.fertileBrown}'`,
        },
      },
      D: {
        card: {
          set: `age < ${n.sporesBrown} ? 'fertile' : 'fertile_brown'`,
          length: `z * ${n.pinnule} * (i < ${n.pinnuleFrom} ? 0 : i < ${n.pinnuleFullTo} ? 1 : 1 - (i - ${n.pinnuleFullTo}) / ${n.pinnuleTaper}) * min(1, age / ${n.pinnuleDays})`,
          stalk: { length: 0, radius: n.pinnuleStalkRadius, colour: `'${n.fertileGreen}'`, arch: 0 },
          knee: 0,
          face: "'turtle'",
        },
      },
      X: { stem: { length: n.stumpLength, radius: n.stumpRadius, colour: `'${n.stumpColour}'` } },
      S: { turn: 'a' },
    },
  }
}
