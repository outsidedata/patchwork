// branches, a growth word (`plants3d.words.ts`): a small tree with opposite leaves. It comes up as a seedling, a short
// stem with two seed leaves that fall in its first months. Each spring every shoot tip breaks and makes its nodes, one
// every few days until summer, each node a pair of leaves and each pair rolled round from the last; a shoot makes more
// nodes the more vigour it has, and its internodes are longer the more vigour it has and the older the plant. When a
// shoot has made its nodes it has done for the year, and from then on its vigour is less: the leader's most, a
// scaffold's less, a twig's least. From its second year the leader, while it has vigour, puts out a ring of scaffold
// branches when it has done, each rolled round and lifted out at its own angle; and a branch with vigour forks in two.
// A weak branch, once the tree is a few years old, carries a short spur at each node, turned to one side and the other
// in turn, that leafs out every spring, and on its first node a bunch of flowers that set into keys. Stems are red
// while young, then grey-green, then grey; they thicken with what they carry; the leader stands up and the branches bend
// out and down under their weight and turn up at their tips. The leaves go orange, then red, the outer ones first, and
// fall in autumn, the keys soon after; an old spur dies in winter. A cut leaves a stump, which sprouts two new shoots in
// the next spring; a pinched shoot stops.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0); shoots grow until
//                        summer, and an old spur dies at winter
//   seedling             metres: the seedling's stem's length
//   seedleafPitch        degrees the seed leaves are turned out from the stem
//   opposite             degrees between the two of a pair of leaves
//   vigour               the vigour the seedling's shoot starts with
//   nodes                how many nodes a shoot makes in a year, by its vigour: the first for vigour of nodesAt's
//   nodesAt              first or more, the next for nodesAt's next or more, ..., the last for less than all of them
//   budBreak             the day of the year shoots and spurs break, and a stump's sprouts
//   nodeDays             days between one node and the next
//   roll                 degrees each node is rolled round from the last
//   internode            metres: an internode's length with no vigour, and internodeVigour more with all of it
//   internodeVigour
//   internodeSize        the part of its length an internode is in the plant's first year, internodeSizeYearly
//   internodeSizeYearly  more each year after, up to all of it
//   spurVigour           a branch with less vigour than this makes the shortest internodes, spurInternode metres
//   spurInternode
//   leafSize             a leaf's size in the plant's first year, leafSizeYearly more each year after, up to full size
//   leafSizeYearly
//   trunkLeafPitch       degrees the leader's leaves are turned out from it
//   leafTurn, leafPitch  degrees a branch's leaves are turned out from it, and turned up
//   flowerVigour         a branch with less vigour than this flowers, from the plant's flowerYear year
//   flowerYear
//   spurTurn             degrees a spur is turned out from its branch, to one side and the other in turn
//   keysTurn, keysPitch  degrees a bunch of keys is turned out and turned up
//   branchYear           the plant's year from which the leader puts out scaffolds
//   branchVigour         a shoot with less vigour than this puts out no scaffolds or forks
//   scaffoldRolls        degrees each scaffold is rolled round, scaffoldPitches lifted out, and the vigour each starts
//   scaffoldPitches      with, scaffoldVigours, one for each scaffold
//   scaffoldVigours
//   trunkTwist           degrees the leader is rolled round after its scaffolds, less the rolls of its nodes
//   fades                the part of its vigour a shoot keeps each year it has done: the leader's, a scaffold's, a
//                        twig's
//   forkTurn             degrees each of a fork's two shoots is turned out
//   forkVigour           the part of a branch's vigour each of its fork's shoots starts with
//   leafFall             the day of the year the leaves fall
//   keysFall             the day of the year the keys fall
//   spurLife             days a spur lives
//   spurLeafPitch        degrees a spur's leaves are turned up
//   spurLeafOrder        the order of a spur's leaves, for when they colour
//   spurLeaf             a spur's leaves' size
//   seedleafLife         days the seed leaves last
//   stumpWait            days after a cut before a stump sprouts
//   sproutUntil          the day of the year after which a stump does not sprout
//   sproutTurn           degrees each of a stump's two sprouts is turned out
//   sproutVigour         the vigour a stump's sprouts start with
//   internodeDays        days an internode takes to grow to its length, from internodeStart, the part of it it starts at
//   internodeStart
//   twig                 metres: a stem's radius carrying nothing
//   thicken              metres more a stem's radius is for what it carries, as the internodes it carries, and one,
//   thickenPower         to the power thickenPower
//   shootAge, barkAge    days a stem is a young shoot, and has young bark
//   shoot, bark, oldBark colours of a young shoot, young bark and old bark
//   trunkUp              degrees the leader stands up
//   scaffoldBend         degrees a scaffold bends down for each internode it carries, up to scaffoldBendMax
//   scaffoldBendMax
//   twigBendStart        degrees a twig bends down, and twigBend more for each internode it carries, up to twigBendMax
//   twigBend
//   twigBendMax
//   scaffoldRiseStart    degrees a scaffold turns up, and scaffoldRise more out at its tip
//   scaffoldRise
//   twigRise             degrees a twig turns up out at its tip
//   orange, red          the day of the year the leader's leaves go orange, and red
//   colourEarlier        days earlier the leaves of each order out from the leader colour
//   leafYoung            days a leaf is a young one
//   leaf, leafStart, leafDays    metres: a leaf's length at full size; the part of it a leaf opens at, and the days it
//                                takes to reach full size
//   leafStalk, leafStalkStart, leafStalkDays   the same for a leaf's stalk
//   leafStalkRadius, leafStalkColour, leafArch   a leaf's stalk's radius (metres), colour, and degrees it arches down
//   leafKnee             degrees a leaf is turned down at its stalk's end
//   flowering            days a bunch is in flower
//   keysBrown            the day of the year the keys go brown
//   flower, keys         metres: a bunch's length in flower, and in keys
//   keysStalk, keysStalkRadius, keysStalkColour, keysArch   a bunch's stalk: metres long, metres round, colour, and
//                                                           degrees it arches down
//   keysKnee             degrees a bunch hangs at its stalk's end
//   seedleaf, seedleafStart, seedleafDays   metres: a seed leaf's length at full size; the part of it it opens at, and
//                                           the days it takes to reach full size
//   seedleafStalk, seedleafStalkRadius, seedleafStalkColour   a seed leaf's stalk: metres long, metres round, colour
//   seedleafKnee         degrees a seed leaf is turned down at its stalk's end
//   stumpLength, stumpRadius, stumpColour   the stump
// Its pictures: seedleaf, young, leaf, orange, red, flower, samara, samara_brown.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, table, type Grows } from '../plants3d.words.ts'

// `by >= a ? x : by >= b ? y : z`: the first value whose threshold `by` is at or above, the last for below them all.
const atLeast = (by: string, at: number[], values: number[]): string =>
  at.map((a, i) => `${by} >= ${a} ? ${values[i]} : `).join('') + String(values[values.length - 1])

export const branches: Grows = n => {
  const nodes = `(${atLeast('v', n.nodesAt, n.nodes)})`
  const grows = `year > b && day >= ${n.budBreak} + ${n.nodeDays} * k && day < ${n.summer} && k < ${nodes}`
  const done = `year > b && k >= ${nodes} && z != year`
  const sized = `min(1, ${n.internodeSize} + ${n.internodeSizeYearly} * year)`
  const vigorous = `${n.internode} + ${n.internodeVigour} * v`
  const leafSize = `min(1, ${n.leafSize} + ${n.leafSizeYearly} * year)`
  const trunk = `I(o:o, s:(${vigorous}) * ${sized}) [ Lr(a:0) Lp(a:${n.trunkLeafPitch}) L(o:o, z:${leafSize}) ] [ Lr(a:${n.opposite}) Lp(a:${n.trunkLeafPitch}) L(o:o, z:${leafSize}) ] /(a:${n.roll}) A(k:k + 1)`
  const branch = `I(o:o, s:(v < ${n.spurVigour} ? ${n.spurInternode} : ${vigorous}) * ${sized}) [ Lt(a:${n.leafTurn}) Lp(a:${n.leafPitch}) L(o:o, z:${leafSize}) ] [ Lt(a:-${n.leafTurn}) Lp(a:${n.leafPitch}) L(o:o, z:${leafSize}) ] [ St(a:k % 2 == 0 ? ${n.spurTurn} : -${n.spurTurn}) S(y:year) ]`
  const keys = `[ Kt(a:${n.keysTurn}) Kp(a:${n.keysPitch}) K ]`
  const scaffolds = n.scaffoldRolls.map((roll: number, i: number) =>
    `[ /(a:${roll}) &(a:${n.scaffoldPitches[i]}) A(o:1, v:${n.scaffoldVigours[i]}, b:year, yr:year, k:0, z:year) ]`).join(' ')
  // The part of its vigour a shoot of order 1 or more keeps: `fades` from its second.
  const branchFade = n.fades.slice(1, -1).map((f: number, i: number) => `o == ${i + 1} ? ${f} : `).join('') + String(n.fades[n.fades.length - 1])
  const fork = (turn: string) => `[ ${turn}(a:${n.forkTurn}) A(o:o + 1, v:v * ${n.forkVigour}, b:year, yr:year, k:0, z:year) ]`
  const sprout = (turn: string) => `[ ${turn}(a:${n.sproutTurn}) A(o:1, v:${n.sproutVigour}, b:-1, yr:year, k:0, z:year - 1) ]`
  const leafFall = `day >= ${n.leafFall}`
  const keysFall = `day >= ${n.keysFall}`
  const spurDies = `day >= ${n.winter} && age >= ${n.spurLife}`
  const seedleafFalls = `age >= ${n.seedleafLife}`
  return {
    seed: `I(o:0, s:${n.seedling}) [ Cr(a:0) Cp(a:${n.seedleafPitch}) C ] [ Cr(a:${n.opposite}) Cp(a:${n.seedleafPitch}) C ] A(o:0, v:${n.vigour}, b:-1, yr:-1, k:0, z:-1)`,
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X(s:0)',
    tips: { A: '' },
    rules: [
      { of: 'A', if: 'yr != year', to: 'A(yr:year, k:0)' },
      { of: 'A', if: `o == 0 && ${grows}`, to: trunk },
      { of: 'A', if: `o >= 1 && v < ${n.flowerVigour} && year >= ${n.flowerYear} && k == 0 && ${grows}`, to: `${branch} ${keys} A(k:k + 1)` },
      { of: 'A', if: `o >= 1 && ${grows}`, to: `${branch} A(k:k + 1)` },
      {
        of: 'A',
        if: `o == 0 && year >= ${n.branchYear} && ${done} && v >= ${n.branchVigour}`,
        to: `${scaffolds} /(a:${n.trunkTwist} - ${n.roll} * ${nodes}) A(o:o, v:v * ${n.fades[0]}, b:b, yr:yr, k:k, z:year)`,
      },
      {
        of: 'A',
        if: `o >= 1 && ${done} && v >= ${n.branchVigour}`,
        to: `${fork('+')} ${fork('-')} A(o:o, v:v * (${branchFade}), b:b, yr:yr, k:k, z:year)`,
      },
      { of: 'A', if: done, to: `A(v:v * (${table('o', n.fades)}), z:year)` },
      { of: 'L', if: leafFall, to: '' },
      { of: 'Lr', if: leafFall, to: '' },
      { of: 'Lp', if: leafFall, to: '' },
      { of: 'Lt', if: leafFall, to: '' },
      { of: 'K', if: keysFall, to: '' },
      { of: 'Kt', if: keysFall, to: '' },
      { of: 'Kp', if: keysFall, to: '' },
      { of: 'S', if: spurDies, to: '' },
      { of: 'St', if: spurDies, to: '' },
      {
        of: 'S',
        if: `year > y && day >= ${n.budBreak}`,
        to: `S(y:year) [ Lr(a:0) Lp(a:${n.spurLeafPitch}) L(o:${n.spurLeafOrder}, z:${n.spurLeaf}) ] [ Lr(a:${n.opposite}) Lp(a:${n.spurLeafPitch}) L(o:${n.spurLeafOrder}, z:${n.spurLeaf}) ]`,
      },
      { of: 'C', if: seedleafFalls, to: '' },
      { of: 'Cr', if: seedleafFalls, to: '' },
      { of: 'Cp', if: seedleafFalls, to: '' },
      {
        of: 'X',
        if: `s == 0 && age >= ${n.stumpWait} && day >= ${n.budBreak} && day < ${n.sproutUntil}`,
        to: `X(s:1) ${sprout('+')} ${sprout('-')}`,
      },
    ],
    draw: {
      I: {
        stem: {
          length: `s * clamp(age / ${n.internodeDays}, ${n.internodeStart}, 1)`,
          radius: `${n.twig} + ${n.thicken} * pow(carries('I') + 1, ${n.thickenPower})`,
          colour: `age < ${n.shootAge} ? '${n.shoot}' : age < ${n.barkAge} ? '${n.bark}' : '${n.oldBark}'`,
          up: `o == 0 ? ${n.trunkUp} : 0`,
          bend: `o == 0 ? 0 : o == 1 ? min(${n.scaffoldBendMax}, ${n.scaffoldBend} * carries('I')) : min(${n.twigBendMax}, ${n.twigBendStart} + ${n.twigBend} * carries('I'))`,
          rise: `o == 0 ? 0 : o == 1 ? ${n.scaffoldRiseStart} + along * along * ${n.scaffoldRise} : along * along * ${n.twigRise}`,
        },
      },
      '/': { roll: 'a' },
      '&': { pitch: 'a' },
      '+': { turn: 'a' },
      '-': { turn: '-a' },
      Lr: { roll: 'a' },
      St: { turn: 'a' },
      Lp: { pitch: 'a' },
      Lt: { turn: 'a' },
      Kt: { turn: 'a' },
      Kp: { pitch: 'a' },
      Cr: { roll: 'a' },
      Cp: { pitch: 'a' },
      L: {
        card: {
          set: `day >= ${n.red} - ${n.colourEarlier} * o ? 'red' : day >= ${n.orange} - ${n.colourEarlier} * o ? 'orange' : age < ${n.leafYoung} ? 'young' : 'leaf'`,
          length: `z * ${n.leaf} * min(1, ${n.leafStart} + age / ${n.leafDays})`,
          stalk: {
            length: `z * ${n.leafStalk} * min(1, ${n.leafStalkStart} + age / ${n.leafStalkDays})`,
            radius: n.leafStalkRadius,
            colour: `'${n.leafStalkColour}'`,
            arch: n.leafArch,
          },
          knee: n.leafKnee,
        },
      },
      K: {
        card: {
          set: `age < ${n.flowering} ? 'flower' : day < ${n.keysBrown} ? 'samara' : 'samara_brown'`,
          length: `age < ${n.flowering} ? ${n.flower} : ${n.keys}`,
          stalk: { length: n.keysStalk, radius: n.keysStalkRadius, colour: `'${n.keysStalkColour}'`, arch: n.keysArch },
          knee: n.keysKnee,
        },
      },
      C: {
        card: {
          set: "'seedleaf'",
          length: `${n.seedleaf} * min(1, ${n.seedleafStart} + age / ${n.seedleafDays})`,
          stalk: { length: n.seedleafStalk, radius: n.seedleafStalkRadius, colour: `'${n.seedleafStalkColour}'`, arch: 0 },
          knee: n.seedleafKnee,
        },
      },
      X: { stem: { length: n.stumpLength, radius: n.stumpRadius, colour: `'${n.stumpColour}'` } },
    },
  }
}
