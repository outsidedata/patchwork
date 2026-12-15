// clump, a growth word (`plants3d.words.ts`): a climbing aroid that grows as a clump of shoots from a crown. In spring
// and summer the crown sends up a new shoot every so many days, each rolled round from the last and leaning further out,
// until it has made its shoots. A shoot makes a leaf at a time, slower in autumn and slower again in winter: at each node
// an internode, sagging as it ages, a leaf stalk of a few pieces that spreads out and droops, and the leaf at its end,
// rolled up when it opens, young on a young shoot and a full leaf further up, each leaf larger than the last up to its
// largest; each node rolled round from the last. Leaves and stalks die after their days. From some of the older nodes,
// in spring and summer, an aerial root grows down a piece at a time. Where a shoot is cut close above a node, that
// node's bud breaks after its days into a new shoot. A cut leaves a stump; a pinched shoot stops.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   crownReady           days counted on the crown when it is planted, so it sends up its first shoot at once
//   shootDays            days between the crown's shoots
//   shoots               the shoots the crown makes
//   shootRoll, shootRollStart  degrees a shoot is rolled round: shootRoll times its count, and shootRollStart more
//   firstTurn            degrees the first shoot is turned out from upright
//   shootTurn, shootTurnGain   degrees each later shoot is turned out, and the more for each shoot before it
//   shootLeaf            the leaf count each shoot starts at, by the shoot's count, the last for every later one
//   leafReady            days counted on a new shoot, so it makes its first leaf at once
//   leafEvery, leafEveryAutumn, leafEveryWinter  days between a shoot's leaves in spring and summer, autumn, winter
//   internodeStart       metres: an internode's length when it is made
//   internode, internodeGain, internodeMax  metres: an internode's full length, the more for each leaf up the shoot,
//                        and the most it is
//   radius, radiusGain, radiusMax  metres: an internode's radius, the more for each leaf up, and the most it is
//   internodeDays        days an internode takes to grow to full length
//   thicken              metres an internode thickens a day
//   petioleTurn          degrees a leaf stalk is turned out from the shoot
//   petioleSpread, petioleSpreadDays  degrees more it turns out as it ages, one a petioleSpreadDays days, up to
//                        petioleSpread
//   petiolePieces        the pieces a leaf stalk is made of
//   petioleStart         metres: a piece's length when it is made
//   petiole, petioleGain, petioleMax  metres: a piece's full length, the more for each leaf up, and the most it is
//   petioleRadius, petioleRadiusGain, petioleRadiusMax  metres: a piece's radius, the more for each leaf up, the most
//   petioleDays          days a piece takes to grow to full length
//   leafLife             days a leaf and its stalk live
//   leafRoll             degrees each node is rolled round from the last
//   rootFrom, rootEvery  the first leaf that puts out an aerial root, and one in every rootEvery leaves from there
//   rootAge              days a node must be old to put out a root
//   rootRoll, rootTurn   degrees a root is rolled round and turned out
//   rootStart            metres: a root piece's length when it is made
//   rootPiece            metres: a root piece's full length
//   rootPieces           the pieces a root grows after its first
//   rootGrow             metres a root piece grows a day
//   cutNear              a node's bud breaks when a cut is within this many modules above it and no shoot tip is
//   budDays              days a bud takes to break
//   budRoll, budTurn     degrees a broken bud's shoot is rolled and turned out
//   crownLength, crownRadius, crownColour  metres: the crown's height and radius, and its colour
//   woodAge              days an internode is green before it goes woody
//   wood, green          colours of woody and green internodes
//   sag, sagDays         degrees an internode is turned down as it ages, one a sagDays days, up to sag
//   rise, riseDays       degrees a young internode is turned up, for its first riseDays days
//   petioleColour        the leaf stalk's colour
//   petioleSag, petioleSagDays  degrees a stalk piece is turned down as it ages, one a petioleSagDays days, up to
//                        petioleSag
//   petioleRise, petioleRiseDays, petioleRiseMin  degrees a stalk piece is turned up when it is made, one less a
//                        petioleRiseDays days, down to petioleRiseMin
//   rootRadius, rootColour, rootDown  a root's radius, metres, its colour, and degrees it is turned down
//   rolledDays           days a leaf is rolled up
//   youngLeaves          the leaves up a shoot that are young ones
//   rolledSize           a rolled leaf's length, as a share of its open length
//   leaf, leafGain, leafMax  metres: a leaf's length, the more for each leaf up, and the most it is
//   leafOpen, leafOpenDays  a leaf's length when it opens, as a share of its full length, reached over leafOpenDays days
//   leafStalk, leafStalkRadius, leafArch  a leaf's own stalk: metres long and thick, and degrees it arches down
//   rolledKnee, leafKnee  degrees a rolled leaf and an open one are turned down at the stalk's end
// Its pictures: rolled, young, leaf.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, type Grows } from '../plants3d.words.ts'
import { table } from '../plants3d.words.ts'

export const clump: Grows = n => {
  const piece = `J(l:${n.petioleStart}, f:min(${n.petioleMax}, ${n.petiole} + ${n.petioleGain} * n), r:min(${n.petioleRadiusMax}, ${n.petioleRadius} + ${n.petioleRadiusGain} * n))`
  const petiole = Array.from({ length: n.petiolePieces }, () => piece).join(' ')
  return {
    seed: `C(m:0, k:${n.crownReady})`,
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X',
    tips: { A: '' },
    rules: [
      {
        of: 'C',
        if: `k >= ${n.shootDays} && m < ${n.shoots} && (state('spring') || state('summer'))`,
        to: `[ /(a:${n.shootRoll} * m + ${n.shootRollStart}) +(a:m == 0 ? ${n.firstTurn} : ${n.shootTurn} + ${n.shootTurnGain} * m) A(n:${table('m', n.shootLeaf)}, k:${n.leafReady}) ] C(m:m + 1, k:0)`,
      },
      { of: 'C', to: 'C(k:k + step)' },
      {
        of: 'A',
        if: `k >= (state('winter') ? ${n.leafEveryWinter} : state('autumn') ? ${n.leafEveryAutumn} : ${n.leafEvery})`,
        to: `I(l:${n.internodeStart}, full:min(${n.internodeMax}, ${n.internode} + ${n.internodeGain} * n), r:min(${n.radiusMax}, ${n.radius} + ${n.radiusGain} * n)) [ T(a:${n.petioleTurn}) ${petiole} P(n:n) ] [ G(n:n) ] B(n:n) /(a:${n.leafRoll}) A(n:n + 1, k:0)`,
      },
      { of: 'A', to: 'A(k:k + step)' },
      { of: 'I', to: `I(l:min(full, l + full * step / ${n.internodeDays}), r:r + ${n.thicken} * step)` },
      { of: 'J', if: `age > ${n.leafLife}`, to: '' },
      { of: 'J', to: `J(l:min(f, l + f * step / ${n.petioleDays}))` },
      { of: 'P', if: `age > ${n.leafLife}`, to: '' },
      {
        of: 'G',
        if: `n >= ${n.rootFrom} && n % ${n.rootEvery} == 0 && age > ${n.rootAge} && (state('spring') || state('summer'))`,
        to: `/(a:${n.rootRoll}) +(a:${n.rootTurn}) R(l:${n.rootStart}, i:0)`,
      },
      { of: 'R', if: `last('R') && l >= ${n.rootPiece} && i < ${n.rootPieces}`, to: `R(l:${n.rootPiece}) R(l:${n.rootStart}, i:i + 1)` },
      { of: 'R', if: `last('R') && l < ${n.rootPiece} && (state('spring') || state('summer'))`, to: `R(l:l + ${n.rootGrow} * step)` },
      { of: 'B', if: `ahead('X', ${n.cutNear}) && count('A') == 0`, to: 'W(n:n, k:0)' },
      { of: 'W', if: `k >= ${n.budDays}`, to: `[ /(a:${n.budRoll}) +(a:${n.budTurn}) A(n:n + 1, k:${n.leafReady}) ]` },
      { of: 'W', to: 'W(k:k + step)' },
    ],
    draw: {
      C: { stem: { length: n.crownLength, radius: n.crownRadius, colour: `'${n.crownColour}'` } },
      I: {
        stem: {
          length: 'l',
          radius: 'r',
          colour: `age > ${n.woodAge} ? '${n.wood}' : '${n.green}'`,
          down: `min(${n.sag}, age / ${n.sagDays})`,
          up: `age < ${n.riseDays} ? ${n.rise} : 0`,
        },
      },
      J: {
        stem: {
          length: 'l',
          radius: 'r',
          colour: `'${n.petioleColour}'`,
          down: `min(${n.petioleSag}, age / ${n.petioleSagDays})`,
          up: `max(${n.petioleRiseMin}, ${n.petioleRise} - age / ${n.petioleRiseDays})`,
        },
      },
      R: { stem: { length: 'l', radius: n.rootRadius, colour: `'${n.rootColour}'`, down: n.rootDown } },
      '+': { turn: 'a' },
      '/': { roll: 'a' },
      P: {
        card: {
          set: `age < ${n.rolledDays} ? 'rolled' : n < ${n.youngLeaves} ? 'young' : 'leaf'`,
          length: `(age < ${n.rolledDays} ? ${n.rolledSize} : 1) * min(${n.leafMax}, ${n.leaf} + ${n.leafGain} * n) * min(1, ${n.leafOpen} + age / ${n.leafOpenDays})`,
          stalk: { length: n.leafStalk, radius: n.leafStalkRadius, colour: `'${n.petioleColour}'`, arch: n.leafArch },
          knee: `age < ${n.rolledDays} ? ${n.rolledKnee} : ${n.leafKnee}`,
        },
      },
      T: { turn: `a + min(${n.petioleSpread}, age / ${n.petioleSpreadDays})` },
    },
  }
}
