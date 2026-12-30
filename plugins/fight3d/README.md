# fight3d

A fight between bodies. A body that strikes lands blows with whatever its swing sweeps (a fist, a shin, a sword), and
is frozen for the strike's hitstop. A body struck is frozen too, shoved the way the strike went, bleeds where it was
met, and is jolted: the joints about where the blow met it are turned at once, as if time stopped and the body was
moved, and each springs back onto whatever clip it plays. Once it has recovered it walks back to where it stands. A
body may react with a reaction clip instead of the jolt, or with both. A blow big enough knocks it down: it is thrown
across the ground, lies where it lands, gets up, and only then walks back.

## Why use it

Use fight3d for hand-to-hand or melee combat where a hit should feel like a hit: the freeze, the push, the blood and
a reaction that comes from where and how hard the body was hit, not from a canned clip. The reaction is procedural, so
the same clip a foe idles, walks or attacks in is the one it is bent over, and a jab to the head, a kick to the ribs
and a sweep at the legs each bend it differently, with no clip made for any of them. It is not a ragdoll: the clips
keep the body, and the jolt is laid over them.

## How it works

fight3d has no row and draws nothing. Each fighting kind's rule calls it, and every field it keeps is on that kind's
row. It knows neither how a body is posed and moved nor how a swing is swept; each comes from the plugin that owns it.

**Mods.**

- `swing` (melee3d's, `plugins/melee3d/melee3d.fight3d.ts`): a striker's swing swept through every body melee3d
  knows. fight3d strikes with it and throws without it.
- `blood` (particle3d's, `plugins/particle3d/particle3d.fight3d.ts`): the struck kind's blood effect thrown where the
  blow met it. With none, no blood.
- `behaviors`: the words each fighting kind names, one per plugin that poses or moves it. anim delivers `anim`
  (`plugins/anim/anim.fight3d.ts`: where its joints stand, and a reaction clip) and walker delivers `walker`
  (`plugins/walker/walker.fight3d.ts`: the shove and the walk home). A word nothing delivers throws.
- The jolt is drawn by anim: fight3d hands it `bends` (`plugins/fight3d/fight3d.anim.ts`), named in
  `world.anim.mods.bends`, so anim bends the body on the server (where melee3d meets its limbs) and on the page alike.

**A Body**, the contract a word's owner writes, each part optional:

- `react(w, me, numbers, hurt)`: plays a reaction; `hurt` is `{ blow, side, weight, low }`.
- `fall(w, me, numbers, hurt)`: lays the body down for a knockdown, held where its clip ends.
- `rise(w, me, numbers, side)`: gets it up again, `side` the side the blow that felled it came from.
- `reacting(w, me, numbers)`: whether a reaction plays, so the body is not walked home through it.
- `joint(w, me, numbers, suffix)`: where a joint stands in the world, what the jolt turns it about.
- `carry(w, me, numbers, move)`: the body moved across the ground (the shove).
- `seek(w, me, numbers, at, within)`: the body walked toward a point (the walk home).

**Functions**, each called by a kind's rule:

- `strike(w, me, dt)`: the striker's swing swept; the soonest limb of each body it meets is that body's `hit`, handed
  melee3d's `Blow` with the strike's `damage` and `knock`, and the striker frozen for its `stop`.
- `wound(w, me, blow)`: a struck body's `hit`. It is frozen, shoved, bleeds, counts the blow, is jolted, and plays a
  reaction where a word gives `react`. A blow of the kind's `knockdown.from` damage or more lays it down instead.
- `freeze(w, me, dt)`: the share of the step its clips run while frozen.
- `settle(w, me, dt)`: the jolt's springs stepped, with the step's time of play, and a body that lies counted down and
  got up when it has lain its `lie`; the row's `fell` is '' again once the clip that gets it up has played.
- `shoved(w, me, dt)`: the body carried by its shove, the shove running out.
- `home(w, me)`: walked back to its `at` once recovered; true once it stands there.

**The jolt.** A blow turns each joint the struck limb names, by `gain` × the joint's give × the blow's torque about it:
where the blow met the body less where the joint stands, crossed with the blow's way × its knock. A jab to the face
tips the head and neck back; a hook to the side turns the spine; a kick to a thigh swings the hip. The turn is held
within `most`, then each joint springs back at `stiffness`, slowed by `damping`, at the share of the step the body's
clips run, so it holds while the hitstop lasts and springs once it lets go.

**The lean.** A kind's jolt may give `body`, `{ <joint suffix>: give }`: the joints a blow on *any* limb turns, by the
same torque taken about the body's feet instead of the joint. A blow on the chest leans the whole body: the hips and
spine thrown back, the head snapped, the arms flung, the knees buckling (a negative give turns a joint the other way).
A joint both a limb and `body` name takes the limb's give.

**The knockdown.** A kind may give `knockdown`: `{ from, knock, drag, lie, stop?, blood? }`. A blow of `from` damage or
more throws the body the way the blade went at `knock` m/s (in place of the blow's), the shove running out at `drag`
(it slides `knock / drag` metres), frozen for `stop`, bleeding `blood`, and its word's `fall` lays it down in a clip
that holds where it ends. It lies `lie` seconds of play, then the word's `rise` gets it up, and once that clip ends it
walks home. A blow on a body that lies is taken (frozen, shoved, bleeding, counted) and does nothing else; a blow while
it is getting up reacts, or knocks it down again. The kind names a word that gives `fall` and `rise` (anim does).

## Using it

1. Give `world.fight3d`:
   - `kinds`: each fighting kind's entry. Its own fields:
     - a striker: `stop` (s) and `strikes`, `{ <swing>: { damage?, knock, stop? } }` by the clip it strikes with; one with no
       `damage` hands a blow of 0, for a struck body that works out what it takes itself and hands `wound` that.
     - a struck body: `stop` (s), `pace` (0 to 1), `drag` (1/s), `large` (damage), `low` (the limbs a low blow lands
       on), `blood` (an effect), `home` (m), `recover` (s), `jolt`: `{ stiffness, damping, gain, most, limbs:
       { <limb>: { <joint suffix>: give } }, body?: { <joint suffix>: give } }`, the limbs melee3d's, and
       `knockdown`: `{ from (damage), knock (m/s), drag (1/s), lie (s), stop? (s), blood? }`.
     - every other field is a word, its value that word's numbers: `"anim": {}` (or `{ react }` for reaction clips,
       and `{ down, up }`, `{ front, back, left, right }` each, for the clips a knockdown lies in and gets up in),
       `"walker": {}`.
   - `mods`: `{ swing: 'melee3d', blood: 'particle3d', behaviors: ['anim', 'walker'] }`.
2. `world.anim.mods.bends: ['fight3d']`, so the jolt is drawn.
3. A struck body's prefab starts `stop: 0`, `shove: [0, 0]`, `hits: 0`, `since: 0`, `down: 0`, `fell: ''`, `jolt: {}`,
   and its `actors` entry gives its `at`.
4. In the striker's rule, after its body is posed: `strike(w, me, dt)`.
5. In the struck body's rule: `home(w, me)`, its walk, `freeze`, its clips at that share of the step, `shoved` and
   `settle` with the same time; and its `hit` act is `wound(w, me, blow)`.
6. Tune it while it plays: `yarn workshop fight3d <game>` (the fight3d workshop), or the game's `dev.html`.

`games/demo_fight3d` is the whole of it: an X Bot played by motion3d striking a foe played by anim on walker.

## Plugins it works with

- **melee3d**: `melee3d.fight3d.ts` delivers `swing`.
- **particle3d**: `particle3d.fight3d.ts` delivers `blood`.
- **anim**: `anim.fight3d.ts` delivers the word `anim`; `fight3d.anim.ts` hands anim its `bends`.
- **walker**: `walker.fight3d.ts` delivers the word `walker`.
- **motion3d**: a striker motion3d plays honours the row's `stop` itself (its Hitstop), and its fists and shins are
  melee3d's strikers (`motion3d.melee3d.ts`).
- **rpg3d**: `fight3d.rpg3d.ts` hands it `swung`, `wound`, `freeze`, `shoved` and `settle`: an ability delivered by
  `touch`, and the mobs it lands on (`games/demo_rpgroom`'s arena).
- **math**: deterministic maths.

## Keywords

fight, fighting, combat, hand-to-hand, unarmed, punch, kick, melee, hit, hitstop, freeze, knockback, shove, blood,
hit reaction, procedural hit reaction, flinch, jolt, spring, recoil, walk back, `strike`, `wound`, `settle`, `bends`,
`world.fight3d`
