// stalk, a growth word (`plants3d.words.ts`): an annual that grows one tall stalk topped by one big flower head, and
// sows itself. On the sowing day its seed comes up: a stalk standing straight up from a turn of its own, two seed
// leaves at its foot, then a node each step, the first few nodes in opposite pairs of leaves, each pair crossed on the
// last, and the rest one leaf to a node, each rolled round from the last by the golden angle. The stalk's pieces are
// short at the foot, longest low in the middle and shorter again at the top, thick at the foot and thinner up it;
// leaves are small low down, biggest a little way up and small again at the top, held out flatter the higher they
// are. When it has made its nodes it makes its head: a neck of a few pieces that nods over as the flower opens and
// droops further as it goes to seed, the back of the head, its bracts, its face and the flower on it, which swells as
// a bud, opens, fades and goes to seed. Each leaf yellows at a day of its own, later the higher it is and never
// sooner than a while after it opened, and dies a fortnight after; the stalk and the head dry and brown from late
// summer, and the seed leaves wither. On the day it dies the whole plant goes, and it drops its seeds round where it
// stood, each come up next year as a smaller plant. A cut leaves a stump that sprouts a short
// side shoot that year; a shoot pinched stops.
//
// Its numbers:
//   step                     days a step is
//   year                     days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   size, turn               the first plant's size (1 full) and degrees it is turned round
//   dies                     the day of the year the plant dies and drops its seeds
//   dropRoll, dropDistance, dropFacing   for each seed it drops, degrees round from the plant, metres out from it,
//                            and degrees its plant is turned round
//   dropPitch                degrees a seed is thrown out from straight up
//   seedlingSize             a dropped seed's plant's size
//   sow                      the day of the year a seed comes up
//   firstUp                  degrees the stalk's first piece turns toward straight up
//   seedLeaves               the seed leaves, in a ring
//   seedLeafPitch            degrees each seed leaf is turned out
//   nodes, pairs             the nodes the stalk makes, and how many of the first carry a pair of leaves
//   stemUp                   degrees each piece of the stalk after the first turns toward straight up
//   pairRoll                 degrees each pair is rolled round from the last
//   pairAcross               degrees a pair's second leaf is rolled round from its first
//   spiralRoll               degrees each single leaf is rolled round from the last
//   leafPitch, leafPitchLess degrees a leaf at the foot is turned out, and the less at the top
//   yellowDay, yellowLater   the day of the year a leaf at the foot yellows, and the days later at the top
//   leafLife                 the fewest days after it opens that a leaf yellows
//   neckNodes                the pieces of the neck
//   facePitch, faceFlip      degrees the head's bracts and flower are tipped out to the side, then flipped to face out
//   bractsOffset, flowerOffset   how far out the bracts and the flower stand, as a part of the head's size
//   sproutDays, sproutUntil  days a stump waits before it sprouts, and the day of the year after which it does not
//   sproutRoll, sproutPitch  degrees the sprout is rolled and turned out
//   sproutNodes, sproutPairs, sproutUp, sproutSize   the sprout's nodes, pairs, its pieces' turn up, and its size
//   seedLeafDays             days the seed leaves live
//   dropColour               colour of a dropped seed's throw (drawn with no radius)
//   internode                metres: a stalk piece's length at the foot
//   internodeGain, gainTo    metres longer it gets, reached a part gainTo of the way up
//   internodeLoss, lossFrom, lossOver  metres shorter it gets, from a part lossFrom of the way up over a part lossOver
//   internodeStart, internodeDays   a piece's length when made, as a part of its length, and the days to reach it
//   radius, radiusTaper      metres: a stalk piece's radius at the foot, and the less at the top
//   radiusStart, radiusGrow, radiusDays   a piece's radius when made, as a part, the part it grows, over radiusDays
//   fadeDay, brownDay        the day of the year the stalk fades, and browns
//   green, faded, brown      colours of the stalk green, fading and brown
//   neck, neckStart, neckDays  metres: a neck piece's length; its length when made, as a part, and days to reach it
//   neckRadius               metres: a neck piece's radius, at size 1
//   dryDay, dryAge           the day of the year the head dries, or its age when it does sooner
//   nodFrom, nodDays, nodRate   the age the neck starts to nod as the flower opens, the days it nods, degrees a day
//   droopFrom, droopDays, droopRate   the age it starts to droop as it seeds, the days it droops, degrees a day
//   headBud, budGrow, budDays   metres: a head's size when made, and the more it grows a day for its first budDays days
//   headOpen, headGrow, head metres: its size after those days, the more a day after, and the most it gets
//   opens                    the age the flower opens, and the back and face of the head take their open shape
//   backLength, backRadius   the back of the head's length and radius while a bud, as parts of the head's size
//   back, backGrow, backDays metres: the back's length once open, and the more over backDays days
//   faceLength, budRadius    the face's length and radius while a bud, as parts of the head's size
//   face, faceGrow, faceRadius   metres: the face's length once open, and the more as parts of the head's size; its
//                            radius once open, as a part
//   headGreen, headDry       colours of the head green and dry
//   bracts                   the bracts' size, as a part of the head's
//   cardStalkRadius          metres: the bracts' and the flower's stalk's radius
//   fades, seeds             the age the flower fades, and is gone to seed
//   seedLeaf, seedLeafStart, seedLeafGrowDays   metres: a seed leaf's length; when made, as a part; days to reach it
//   seedLeafStalk, seedLeafStalkRadius, seedLeafStalkColour, seedLeafKnee   a seed leaf's stalk, and degrees the
//                            seed leaf is turned down at its end
//   deadAfter, deadDay       days after it yellows a leaf is dead, and the day of the year every leaf is
//   leaf, leafGain, leafLoss metres: a leaf's length at the foot, longer by leafGain reached a part leafGainTo up,
//   leafGainTo, leafLossFrom, leafLossOver   shorter by leafLoss from a part leafLossFrom up over a part leafLossOver
//   leafStart, leafDays      a leaf's length when made, as a part of its length, and the days to reach it
//   deadShrink               a dead leaf's length, as a part
//   leafStalk, leafStalkGain, leafStalkLoss, leafStalkStart   the same for a leaf's stalk
//   leafStalkRadius          metres: a leaf stalk's radius, at size 1
//   deadColour               colour of a dead leaf's stalk
//   leafArch, deadArch       degrees a leaf's stalk arches, and a dead one's
//   leafKnee, kneeArch, deadKnee   degrees a leaf is turned down at its stalk's end: leafKnee less its pitch and
//                            kneeArch (never below none), and a dead one's
// Its pictures: seedleaf, leaf, yellow, dead, bud, bloom, fading, seeds, bracts, bracts_dry.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, type Grows } from '../plants3d.words.ts'

export const stalk: Grows = n => {
  const dies = `day >= ${n.dies}`
  const pitch = `${n.leafPitch} - ${n.leafPitchLess} * n / top`
  const leaf = (roll: string) =>
    `[ /(a:${roll}) &(a:${pitch}) L(f:n / top, e:${pitch}, z:z, d:max(${n.yellowDay} + ${n.yellowLater} * n / top, day + ${n.leafLife})) ]`
  const node = `I(n:n, f:n / top, z:z, u:n == 0 ? ${n.firstUp} : c)`
  const head = `(age < ${n.budDays} ? ${n.headBud} + ${n.budGrow} * age : min(${n.head}, ${n.headOpen} + ${n.headGrow} * (age - ${n.budDays})))`
  const dry = `(day >= ${n.dryDay} || age >= ${n.dryAge})`
  const dead = `(day >= d + ${n.deadAfter} || day >= ${n.deadDay})`
  const drop = (n.dropRoll as number[]).map((roll, i) =>
    `[ V(a:${roll}) W(a:${n.dropPitch}) S(l:${n.dropDistance[i]}) G(v:1, sent:year, k:1, z:${n.seedlingSize}, r:${n.dropFacing[i]}) ]`)
  const seedLeaves = Array.from({ length: n.seedLeaves }, (_, k) => `[ Cr(a:${k * 360 / n.seedLeaves}) Cp(a:${n.seedLeafPitch}) C ]`)
  const headCard = (set: string, length: string) => ({
    card: { set, length, stalk: { length: 0, radius: n.cardStalkRadius, colour: `'${n.headGreen}'`, arch: 0 }, knee: 0, face: "'turtle'" },
  })
  return {
    seed: `G(v:0, sent:-1, k:0, z:${n.size}, r:${n.turn})`,
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X(s:0)',
    tips: { A: '' },
    rules: [
      { of: 'G', if: `${dies} && k == 0`, to: `G(k:1) ${drop.join(' ')}` },
      {
        of: 'G',
        if: `sent < year && day >= ${n.sow} && (v == 1 || year == 0)`,
        to: `G(sent:year) [ Y(a:r) I(n:0, f:0, z:z, u:${n.firstUp}) ${seedLeaves.join(' ')} A(n:1, top:${n.nodes}, p:${n.pairs}, c:${n.stemUp}, z:z) ]`,
      },
      { of: 'A', if: dies, to: '' },
      {
        of: 'A',
        if: 'n >= top',
        to: `${Array.from({ length: n.neckNodes }, () => 'K(z:z)').join(' ')} Q(z:z) [ Hp(a:${n.facePitch}) O(z:z, w:${n.bractsOffset}) Hp(a:${n.faceFlip}) B(z:z) ] R(z:z) [ Hp(a:${n.facePitch}) O(z:z, w:${n.flowerOffset}) Hp(a:${n.faceFlip}) F(z:z) ]`,
      },
      { of: 'A', if: 'n < p', to: `${node} ${leaf(`n * ${n.pairRoll}`)} ${leaf(`n * ${n.pairRoll} + ${n.pairAcross}`)} A(n:n + 1)` },
      { of: 'A', to: `${node} ${leaf(`n * ${n.spiralRoll}`)} A(n:n + 1)` },
      { of: 'X', if: dies, to: '' },
      {
        of: 'X',
        if: `s == 0 && age >= ${n.sproutDays} && day < ${n.sproutUntil}`,
        to: `X(s:1) [ /(a:${n.sproutRoll}) &(a:${n.sproutPitch}) A(n:0, top:${n.sproutNodes}, p:${n.sproutPairs}, c:${n.sproutUp}, z:${n.sproutSize}) ]`,
      },
      ...['I', 'L', '/', '&', 'Y', 'K', 'Q', 'R', 'B', 'F', 'Hp', 'O'].map(of => ({ of, if: dies, to: '' })),
      ...['C', 'Cr', 'Cp'].map(of => ({ of, if: `age >= ${n.seedLeafDays} || ${dies}`, to: '' })),
    ],
    draw: {
      Y: { roll: 'a' },
      '/': { roll: 'a' },
      '&': { pitch: 'a' },
      Cr: { roll: 'a' },
      Cp: { pitch: 'a' },
      V: { roll: 'a' },
      W: { pitch: 'a' },
      Hp: { pitch: 'a' },
      S: { stem: { length: 'l', radius: 0, colour: `'${n.dropColour}'` } },
      I: {
        stem: {
          length: `z * (${n.internode} + ${n.internodeGain} * clamp(f / ${n.gainTo}, 0, 1) - ${n.internodeLoss} * clamp((f - ${n.lossFrom}) / ${n.lossOver}, 0, 1)) * min(1, ${n.internodeStart} + age / ${n.internodeDays})`,
          radius: `z * (${n.radius} - ${n.radiusTaper} * f) * (${n.radiusStart} + ${n.radiusGrow} * min(age / ${n.radiusDays}, 1))`,
          colour: `day >= ${n.brownDay} ? '${n.brown}' : day >= ${n.fadeDay} ? '${n.faded}' : '${n.green}'`,
          up: 'u',
        },
      },
      K: {
        stem: {
          length: `z * ${n.neck} * min(1, ${n.neckStart} + age / ${n.neckDays})`,
          radius: `z * ${n.neckRadius}`,
          colour: `${dry} ? '${n.brown}' : '${n.green}'`,
          down: `((age < ${n.nodFrom} ? 0 : min(age - ${n.nodFrom}, ${n.nodDays}) * ${n.nodRate}) + (age < ${n.droopFrom} ? 0 : min(age - ${n.droopFrom}, ${n.droopDays}) * ${n.droopRate})) / ${n.neckNodes}`,
        },
      },
      Q: {
        stem: {
          length: `age < ${n.opens} ? ${n.backLength} * z * ${head} : z * (${n.back} + ${n.backGrow} * min(age / ${n.backDays}, 1))`,
          radius: `${n.backRadius} * z * ${head}`,
          colour: `${dry} ? '${n.headDry}' : '${n.headGreen}'`,
        },
      },
      R: {
        stem: {
          length: `age < ${n.opens} ? ${n.faceLength} * z * ${head} : z * ${n.face} + ${n.faceGrow} * z * ${head}`,
          radius: `(age < ${n.opens} ? ${n.budRadius} : ${n.faceRadius}) * z * ${head}`,
          colour: `${dry} ? '${n.headDry}' : '${n.headGreen}'`,
        },
      },
      O: { stem: { length: `w * z * ${head}`, radius: 0, colour: `'${n.headGreen}'` } },
      B: headCard(`${dry} ? 'bracts_dry' : 'bracts'`, `${n.bracts} * z * ${head}`),
      F: headCard(`age < ${n.opens} ? 'bud' : age < ${n.fades} ? 'bloom' : age < ${n.seeds} ? 'fading' : 'seeds'`, `z * ${head}`),
      C: {
        card: {
          set: "'seedleaf'",
          length: `${n.seedLeaf} * min(1, ${n.seedLeafStart} + age / ${n.seedLeafGrowDays})`,
          stalk: { length: n.seedLeafStalk, radius: n.seedLeafStalkRadius, colour: `'${n.seedLeafStalkColour}'`, arch: 0 },
          knee: n.seedLeafKnee,
        },
      },
      L: {
        card: {
          set: `${dead} ? 'dead' : day >= d ? 'yellow' : 'leaf'`,
          length: `z * (${n.leaf} + ${n.leafGain} * clamp(f / ${n.leafGainTo}, 0, 1) - ${n.leafLoss} * clamp((f - ${n.leafLossFrom}) / ${n.leafLossOver}, 0, 1)) * min(1, ${n.leafStart} + age / ${n.leafDays}) * (${dead} ? ${n.deadShrink} : 1)`,
          stalk: {
            length: `z * (${n.leafStalk} + ${n.leafStalkGain} * clamp(f / ${n.leafGainTo}, 0, 1) - ${n.leafStalkLoss} * clamp((f - ${n.leafLossFrom}) / ${n.leafLossOver}, 0, 1)) * min(1, ${n.leafStalkStart} + age / ${n.leafDays})`,
            radius: `z * ${n.leafStalkRadius}`,
            colour: `${dead} ? '${n.deadColour}' : '${n.green}'`,
            arch: `${dead} ? ${n.deadArch} : ${n.leafArch}`,
          },
          knee: `${dead} ? ${n.deadKnee} : max(0, ${n.leafKnee} - e - ${n.kneeArch})`,
        },
      },
    },
  }
}
