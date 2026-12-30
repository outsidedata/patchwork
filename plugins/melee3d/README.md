# melee3d

Swords and other blades held in a body's hands, swung through the world by the clips its body plays. It
knows where each blade and each limb stands on a step, follows a blade's path through a swing, and
hands back every limb and every other blade the swing met: where, which way it moved, and how fast.
It does not know how a body is posed: the plugin that poses each kind of body hands it the body's
blades, limbs and swing through a mod, so an anim body and a motion3d body fight each other by the one
sweep. Its npc3d mod gives an NPC a whole sword fight.

A weapon can be **arcade** instead: whoever is in front and in reach is hit, and nothing is followed.

## Why use it

Use melee3d for a fight with fists and feet, swords, axes, clubs or knives, where the hit is decided by
the swinging blade and not by a range check: a cut or a punch lands on the limb it passed through, two
blades that cross meet each other, a blade or a fist resting on a body does nothing, and a hand cut off
takes its sword with it. A sword is a line from the hand, as long as
its entry says; a fist is the forearm to the knuckles. The blades are the bodies' own, posed on the server from the
same fields their plugin draws them from, so the server decides every blow from where the page shows
the sword or the fist: a motion3d hero against walker and anim enemies, two motion3d bodies in a duel,
or anim bodies among themselves.

## How it works

**The weapons file**, `{ weapons: { <name>: weapon } }`, the `json` entry `world.melee3d.sheet` names. A row fights with one
while it carries `melee: { name }`:

```json
{ "weapons": {
  "fists": { "strikers": { "fistR": { "limb": "handR", "from": "RightForeArm", "to": "RightHandMiddle4" } } },
  "axe": { "length": 0.7 },
  "sword": { "length": 0.84, "arcade": { "reach": { "*": 1.9, "sskick": 2.5 }, "part": "torso", "up": 1.2 } }
} }
```

- **`length`** is how long it is, in metres. A sword is a straight line that long, from the hand, the way it is held. Nothing
  is read from its model, so any model will do. An axe, a club and a knife are the same.
- **`strikers`**, for fists and feet, are the limbs that strike.
- **Exact**, with no `arcade`: the sword, or the striking limb, is followed through the swing, as below, and hits what it
  touches.
- **Arcade**: on the step the swing strikes, everyone in front and within its `reach` is hit, by the swing's name or `*` for
  any other. No limb or blade is looked at. The hit is said to be on the limb `part`, `up` metres over the feet, so whatever
  takes a blow (fight3d, rpg3d) takes it the same.

An arcade weapon needs `world.melee3d.mods.bodies: 'hitscan3d'`, and a scene with no exact one leaves out `limbs`, `spacing`,
`edge` and `clash`. A row with no `melee` is exact.

**Bodies, by word.** Each kind of `world.melee3d.kinds` names the one word of the plugin that poses
it, with that word's numbers: `{ "player": { "motion3d": { … } }, "foe": { "anim": {} } }`. The plugin
that owns the word delivers it in `<a>.melee3d.ts` beside itself, exporting `behaviors()`, and the
scene names it in `world.melee3d.mods.behaviors`. A word is a `Body`, the contract its owner writes:

- `hand(from, me, numbers)`: the hand it holds a weapon in, `{ at, way }`, where it is and the way what it holds points; none
  for an empty hand or a body lying limp.
- `blades(from, me, numbers)`: every blade of the body's own, a fist or a shin, `{ blade, guard, tip }`, both ends in
  the world, metres; none for a body lying limp.
- `limbs(from, me, numbers, limbs)`: every limb the body still has, `{ limb, a, b, radius }`, posed,
  `limbs` being `world.melee3d.limbs`; none for a body lying limp, nor a limb the row's `off`
  (dismember3d's) lists.
- `limp(from, me, numbers)`: whether it lies limp, which no swing meets.
- `swinging(from, me, numbers)`: the swing it is in, or null: `{ swing, open, strike }`, the swing's
  name, whether its blade lands blows on this step, and the seconds until its strike (a telegraph a
  body watching it reads).

A kind that names a word nothing delivers throws, naming the kind, the word and
`world.melee3d.mods.behaviors`.

Two words are delivered:

- **`anim`** (`plugins/anim/anim.melee3d.ts`): the body as anim's `posed` draws it. Its hand is the joint its rig's `holds`
  gives for the weapon, held while the row's stance draws it (the rig's `show`, or no `show`) and while that joint is not
  lost. Its swing is a clip with a `hit` marker, on the upper channel while a gesture there has weight, else the act: open the
  whole clip, its strike the marker less the playhead. No numbers of its own.
- **`motion3d`** (`plugins/motion3d/motion3d.melee3d.ts`): the body as motion3d's `posed` draws it, turned, tilted and placed
  as its page sets it. Its hand is where its carry holds what it carries this step (motion3d's `carrying`). A weapon's
  `strikers`, `{ <striker>: { limb, from, to } }`, are its own limbs that strike: the one swept is the striker of the clip it
  swings with, the one whose `limb` (`handL`, `handR`, `footL`, `footR`) is the limb motion3d reads that clip's strike by
  (`blowOf`), from the bone `from` to the bone `to`, a fist from the forearm to the knuckles, a shin from the knee to the
  toes. Its swing is a clip with a `blow` window (the rig's markers), the upper half's while it has weight, else the body's:
  open inside the window, its strike motion3d's measured strike less the playhead.

**Server half (`melee3d.sim.ts`).** It has no row and no rule of its own; a kind's rule calls it.

- `blades(from, me)`, `limbs(from, me)`, `limp(from, me)`, `swinging(from, me)`: the row's body's, by
  its kind's word. `known(from)` is every row of `kinds`.
- `swing(w, me, dt)`: called each step of the body's rule, once its body is posed. Where each blade
  stands now goes on the row's `edges`. The swing is the body's `swinging`, and lands only while it is
  open: with none open nothing is met and `struck` is emptied; a new name starts a new swing with
  nothing struck. In a swing, each blade is followed from where it stood at the end of the last step to
  where it stands now, as points along it from guard to tip at most `spacing` apart, each moving in a
  straight line. A path that passes within a limb's radius meets that limb of another known body that
  is not limp; one that passes within `clash` of another body's blade meets that blade. A point moving
  slower than `edge` meets nothing. Each limb and blade is met once a swing, at the soonest point that
  reached it. It hands back what it met, soonest first: `{ what, id, part, point, dir, speed, u, blade }`,
  where `what` is `limb` or `blade`, `part` the limb or the other body's blade, `point` where the path
  came nearest, `dir` the unit direction it moved, `speed` in m/s, `u` how far through the step (0 to
  1), and `blade` the name of the swinging blade.
- `Blow`, `{ what: 'blade', part, point, dir, speed, damage, knock, by }`: the one blow every body's
  `hit` act is handed for a blade's contact, whichever plugin poses the struck body.

What to do with a contact is the rule's: hurt the body, cut the limb (dismember3d), stop the swing on a
blade, play a sound. A hand-to-hand fight's whole answer to a blow (both bodies frozen, the struck one shoved,
bleeding, reacting and walking back) is fight3d's, which sweeps through melee3d's `swing`.

**Browser half (`melee3d.plugin.ts`).** A look for checking a fight. With `world.melee3d.show`, it
draws every blade each known body holds as a rod from guard to tip, over everything else, so you see
where the server puts a blade beside the sword the model draws. With `show.limbs` it also draws each
limb as a line from bone to bone, and with `show.struck` a limb a swing in play has met in that
colour. With no `show` it draws nothing. It asks the same mods the server does, off the page's rows,
and draws through render3d's scene.

**npc3d's sword fight (`melee3d.npc3d.ts`).** The behaviour `fight`, for an NPC on npc3d's walker body
that holds a blade. Its foes are the rows of the kinds its `at` list names that it has noticed, that
stand with `health` left, and whose team is not its own (the row's `team`, else its definition's,
else ''). Each step it picks a foe (turning to a nearer one), closes on it or, if enough of its team
already are, waits its turn on a ring round it; raises its guard against a swing it sees coming; and
attacks with a chain of strikes or a heavy one. With no blade (the hand cut off) it backs away; kneeling
in its crawl stance (a leg cut off) it crawls at its foe and does nothing else. A foe's swing is read
through melee3d's `swinging`, whichever plugin poses the foe, and is judged coming while its strike is
still to come. Its strike chain reads the `chain` and `cancel` markers of its own clips; a clip with no
`cancel` marker holds the body until it ends.

Its settings, under the key in the NPC's `behaviors` (metres, seconds, degrees):

| Setting | What it is |
| --- | --- |
| `weight` | its score while it has a foe or its guard is up; 0 otherwise |
| `at` | the list of its definition's that names the kinds it fights |
| `speed` | `{ walk, run }`, m/s |
| `near` | within this of its foe it walks and faces it; further, it runs |
| `reach` | it strikes within this of its foe |
| `face` | it strikes when facing its foe within this many degrees |
| `ring`, `slots` | the radius of the ring a waiting NPC stands on round a foe, and the bearings on it, degrees from the way the foe faces, taken in turn |
| `attackers` | how many of a team engage one foe at once: the nearest, then by id |
| `retarget` | it turns to another foe standing nearer than this share of its foe's distance |
| `wait` | `[lo, hi]` seconds, rolled, between its attacks, counted down only while it is free |
| `chain`, `most` | the clips of its strike chain in order, and the most strikes one chain throws |
| `heavy`, `heavyOdds` | the clip of its heavy strike, and the odds it throws it instead of a chain |
| `sees` | metres within which a foe's swing, facing it within 60°, is judged |
| `guardOdds`, `react` | the odds its guard rises against a swing it judges, and `[lo, hi]` seconds of reaction before it does |
| `block` | `[start, hold, end]`, the clips of its guard |
| `unarmed` | with no blade it backs away at its walk until this far off |
| `crawl` | `{ stance, speed }`: kneeling in that stance of its rig, it crawls at that speed toward its foe |

Its row carries `target`, `wait`, `chain`, `queued`, `guard`, `guardFor`, `read`, `wary` and
`ticked`; a prefab starts them `null`, `null`, `0`, `null`, `false`, `0`, `null`, `null` and `null`.

## Using it

1. Write the weapons file, and give each body that fights `melee: { name }`. An anim body's rig says which joint holds the
   weapon and which way it points (`holds`); a motion3d body's carry says it already.
2. Give `world.melee3d`:
   - `kinds`: `{ <kind>: { <word>: numbers } }`, each kind by the word of the plugin that poses it.
   - `limbs`: `{ <limb>: { from, to, radius } }`, each limb a capsule of `radius` metres round the line
     from bone `from` to bone `to`, named as dismember3d names its segments (`head`, `torso`, `armL`, …).
   - `spacing`: metres, the most between two points of a blade whose paths a swing follows.
   - `edge`: m/s, the slowest a point of a blade moves and still lands a blow.
   - `clash`: metres, how near a point's path passes another blade to meet it.
   - `show` (optional): `{ colour, radius, limbs?, struck? }` for the page's rods and lines.
   - `mods`: `{ behaviors: ['anim', 'motion3d'] }`, the plugins whose words `kinds` names.
3. Start each swinging body's prefab with `edges: {}`, `swing: null`, `struck: []`.
4. In the body's rule, after its body is posed: `swing(w, me, dt)`, and act on each contact it hands
   back, a limb's by calling the struck body's `hit` with a `Blow`.
5. To draw the rods and lines, list `melee3d` in the scene's `plugins` and give `world.melee3d.show`.
6. For NPCs that fight on their own: `world.npc3d.mods: { behaviors: 'melee3d' }`, a key `fight` (or
   one whose `as` is `fight`) in the NPC's `behaviors` with the settings above, and the fight's fields on
   the NPC's prefab.

## Plugins it works with

- **anim**: `anim.melee3d.ts` delivers the word `anim`, a body anim poses (`posed`), its hand from the rig's `holds`.
- **motion3d**: `motion3d.melee3d.ts` delivers the word `motion3d`, a body motion3d poses, its hand from what it carries, and
  the fist or shin its swing strikes by.
- **npc3d**: `melee3d.npc3d.ts` hands it the behaviour `fight`, for NPCs on its walker body.
- **fight3d**: `melee3d.fight3d.ts` hands it `swing`, so fight3d lands a blow on each limb a striker's swing
  meets, freezes both bodies and has the struck one shoved, bleed and react (`world.fight3d.mods.swing:
  'melee3d'`).
- **hitscan3d**: `hitscan3d.melee3d.ts` hands it every body an arcade weapon can reach.
- **rpg3d**: `melee3d.rpg3d.ts` hands it `swung`: a hero's sword, in a scene with no fight3d.
- **dismember3d**: a limb on a row's `off` is gone, and a blade hanging from it with it.
- **render3d**: the page half draws through its scene.
- **math**: deterministic maths.

## Keywords

melee, arcade, reach, weapons file, sword, sword fight, blade, axe, knife, club, swing, slash, cut, strike, combo, chain, heavy
attack, block, guard, clash, blade contact, hit detection, hitbox, hurtbox, limbs, dismemberment, hand
cut off, NPC combat, surround, take turns, motion3d, anim, telegraph, `blades`, `limbs`, `swing`,
`swinging`, `Blow`, `fight`, `world.melee3d`
