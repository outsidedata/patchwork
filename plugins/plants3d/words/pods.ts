// pods, a growth word (`plants3d.words.ts`): a test plant's fruit, no real one's, given with `shoot`, whose flowers it
// sets. A flower `setDays` old becomes a fruit. Each step a fruit grows by `share` of what the whole plant has, its
// pieces of stem, over every flower and fruit on it, so a plant carrying fewer grows each one bigger, up to `largest`.
// A fruit never shrinks.
//
// The states it answers to:
//   stressed    a fruit grows `stressed` of what it would
//   dead        its fruit are gone
//
// Its numbers:
//   setDays              days old a flower is when it becomes a fruit (fewer than shoot's flowerDays)
//   smallest, largest    metres: a fruit's length when it sets, and the most it grows to
//   share                metres a fruit grows each day for each piece of stem the plant has per flower and fruit
//   stressed             the share of its growth a fruit makes while the plant is stressed
//   fruitStalk, fruitStalkRadius, fruitStalkColour, fruitArch, fruitKnee   a fruit's stalk: metres long and round, its
//                        colour, degrees it arches down; and degrees the fruit hangs at its end
// Its pictures: fruit.
import type { Grows } from '../plants3d.words.ts'

export const pods: Grows = n => ({
  rules: [
    { of: 'W', if: `age >= ${n.setDays} && !state('dead')`, to: `P(z:${n.smallest})` },
    { of: 'P', if: "state('dead')", to: '' },
    {
      of: 'P',
      to: `P(z:min(${n.largest}, z + ${n.share} * step * whole('I') / (whole('W') + whole('P')) * (state('stressed') ? ${n.stressed} : 1)))`,
    },
  ],
  draw: {
    P: {
      card: {
        set: "'fruit'",
        length: 'z',
        stalk: { length: n.fruitStalk, radius: n.fruitStalkRadius, colour: `'${n.fruitStalkColour}'`, arch: n.fruitArch },
        knee: n.fruitKnee,
      },
    },
  },
})
