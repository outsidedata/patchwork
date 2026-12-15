// rings, a growth word (`plants3d.words.ts`): a palm-like plant that puts out its fronds in a ring. It starts as a short
// trunk with a first small ring of fronds. Each year, on its flush day, it grows its trunk a ring higher and puts out a
// new ring of fronds, spaced evenly round it and the whole ring rolled round from last year's; each year's ring has more
// fronds than the last, to its most, and its fronds are larger, to full size. A frond comes up new and upright, opens
// and leans out, arches as it ages, then yellows, drops and dies, and falls after its days. The trunk thickens and goes
// from green to brown, and the frond bases on it are pushed out as it thickens. A cut leaves a stump.
//
// Its numbers:
//   step                 days a step is
//   year                 days a year is; summer, autumn, winter: the day each starts (spring at 0)
//   fronds               the fronds in each year's ring, by year from the first, the last for every year after
//   firstSize            the first ring's fronds' size, as a share of full size
//   flushDay             the day of the year a new ring comes
//   flushRoll            degrees each year's ring is rolled round from the last
//   frondSize, frondSizeGain  a ring's fronds' size, as a share of full size, and the more each year, up to full size
//   frondPitch           degrees a frond's base leans out from the trunk
//   frondLife            days a frond lives
//   trunkFirst           metres: the first piece of trunk's height
//   trunk, trunkDays     metres: each later piece's height, reached over trunkDays days
//   trunkRadius          metres: the trunk's radius when it is made
//   trunkThicken, trunkThickenDays  metres the trunk thickens, and its frond bases are pushed out, over trunkThickenDays
//                        days
//   trunkGreenDays       days a piece of trunk is green
//   trunkYoung, trunkColour  the trunk's colours, green and old
//   base, baseRadius, baseColour  metres: a frond base's length and radius, and its colour
//   newDays              days a frond is new, and grows to its full length
//   oldDays              the age a frond starts to yellow at
//   deadDays             the age a yellow frond is dead at
//   risePitch, riseRate  degrees a new frond leans out from the trunk when it comes, and the more a day while new
//   openPitch, openRate  degrees a frond leans out when it opens, and the more a day after
//   fallPitch, fall      degrees a frond leans out when it yellows, and the most it drops a degree a day after
//   rachis, rachisStart  metres: a frond's stalk's full length at full size, and the share of it a new one starts at
//   rachisRadius, rachisRadiusGain  metres: the stalk's radius, and the more at full size
//   newColour, green, yellow, dead  the stalk's colours when new, grown, yellow and dead
//   bend, bendDays       degrees a frond's stalk bends down as it ages, reached over bendDays days
//   frond, frondStart    metres: a frond's length at full size, and the share of it a new one starts at
//   frondStalk, frondStalkRadius, frondArch  a frond card's own stalk: metres long and thick, and degrees it arches
//                        down (its colour is green)
//   newKnee, knee        degrees a new frond is turned down at the stalk's end, and an older one as it bends
//   stumpLength, stumpRadius  metres: a cut's stump's length and radius (its colour is the frond base's)
// Its pictures: new, leaf, yellow, dead.
// Its states: spring, summer, autumn and winter, its seasons, each from the day its numbers give to the next
// (`seasons`); it answers to each with `state`.
import { seasons, type Grows } from '../plants3d.words.ts'

export const rings: Grows = n => {
  const size = `min(1, ${n.frondSize} + ${n.frondSizeGain} * year)`
  const frond = (roll: string, s: string) => `[ /(a:${roll}) Wp(a:${n.frondPitch}) W E I(s:${s}) F(s:${s}) ]`
  const ring = (count: number) =>
    Array.from({ length: count }, (_, i) => frond(`year * ${n.flushRoll} + ${(i * 360) / count}`, size)).join(' ')
  const first = Array.from({ length: n.fronds[0] }, (_, i) => frond(`${(i * 360) / n.fronds[0]}`, `${n.firstSize}`)).join(' ')
  const later = n.fronds.slice(1) as number[]
  return {
    seed: `K(y:0) ${first} T(y:0)`,
    step: n.step,
    year: n.year,
    states: seasons(n.year, [['spring', 0], ['summer', n.summer], ['autumn', n.autumn], ['winter', n.winter]]),
    stump: 'X',
    rules: [
      ...later.map((count, i) => ({
        of: 'T',
        if: `y != year && day >= ${n.flushDay}${i < later.length - 1 ? ` && year == ${i + 1}` : ''}`,
        to: `K(y:year) ${ring(count)} T(y:year)`,
      })),
      { of: 'F', if: `age >= ${n.frondLife}`, to: '' },
      { of: 'I', if: `age >= ${n.frondLife}`, to: '' },
      { of: 'E', if: `age >= ${n.frondLife}`, to: '' },
    ],
    draw: {
      K: {
        stem: {
          length: `y == 0 ? ${n.trunkFirst} : ${n.trunk} * min(1, age / ${n.trunkDays})`,
          radius: `${n.trunkRadius} + min(age / ${n.trunkThickenDays}, 1) * ${n.trunkThicken}`,
          colour: `age < ${n.trunkGreenDays} ? '${n.trunkYoung}' : '${n.trunkColour}'`,
        },
      },
      '/': { roll: 'a' },
      Wp: { pitch: 'a' },
      W: {
        stem: {
          length: `${n.base} + min(age / ${n.trunkThickenDays}, 1) * ${n.trunkThicken}`,
          radius: n.baseRadius,
          colour: `'${n.baseColour}'`,
        },
      },
      E: {
        pitch: `(age < ${n.newDays} ? ${n.risePitch} + age * ${n.riseRate} : age < ${n.oldDays} ? ${n.openPitch} + (age - ${n.newDays}) * ${n.openRate} : ${n.fallPitch} + min(age - ${n.oldDays}, ${n.fall})) - ${n.frondPitch}`,
      },
      I: {
        stem: {
          length: `s * ${n.rachis} * min(1, ${n.rachisStart} + age / ${n.newDays})`,
          radius: `${n.rachisRadius} + ${n.rachisRadiusGain} * s`,
          colour: `age < ${n.newDays} ? '${n.newColour}' : age < ${n.oldDays} ? '${n.green}' : age < ${n.deadDays} ? '${n.yellow}' : '${n.dead}'`,
          bend: `min(age / ${n.bendDays}, 1) * ${n.bend}`,
        },
      },
      F: {
        card: {
          set: `age < ${n.newDays} ? 'new' : age < ${n.oldDays} ? 'leaf' : age < ${n.deadDays} ? 'yellow' : 'dead'`,
          length: `s * ${n.frond} * min(1, ${n.frondStart} + age / ${n.newDays})`,
          stalk: { length: n.frondStalk, radius: n.frondStalkRadius, colour: `'${n.green}'`, arch: n.frondArch },
          knee: `age < ${n.newDays} ? ${n.newKnee} : min(age / ${n.bendDays}, 1) * ${n.knee}`,
        },
      },
      X: { stem: { length: n.stumpLength, radius: n.stumpRadius, colour: `'${n.baseColour}'` } },
    },
  }
}
