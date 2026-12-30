# motion3d: the combat lift

Hand-to-hand combat for an action game: fists, elbows, knees and feet, a fighter that blocks, dodges, staggers and
goes down. The library has the clips for it (below); weapons come after, on what hand-to-hand settled. The fight is a
contract between three kinds of body, each animated by its own plugin, all meeting through melee3d. Paladin
(`games/paladin`, on anim) already plays a fight; its design and its numbers are the starting point. Paladin and its
plugins are not changed.

## The three kinds of body

| | motion3d | walker + anim | crowd3d |
|---|---|---|---|
| Who | the hero; a boss; another hero in PvP. Very few, ideally one | a real enemy: one that fights, blocks, takes several blows | everyone else: a brawler in a crowd, a thug in a mob |
| Moves by | motion3d: buffer, warp, inertial blending, gait, starts, stops | walker, with anim's acts, as paladin's fighters do | crowd3d, posed on the GPU |
| Thinks with | the seat; a boss's own rule | npc3d with melee3d's `fight` | crowd3d's own |
| What a strike meets | limbs, between bones of motion3d's pose | limbs, between bones of anim's pose | the whole body, one volume from where it stands |
| Struck | fight3d's jolt over whatever it plays, or a hit motion by the blow's direction, height and weight; ragdoll3d | fight3d's jolt, or reaction clips by way and weight; ragdoll3d | falls down, or runs |

Every pairing works: motion3d on motion3d (a boss, PvP), motion3d on walker, walker on motion3d, walker on walker, and
either on crowd3d.

## The contract

1. **One blow.** Paladin's `Blow` (`part, point, dir, speed, damage, knock, by`) moves into melee3d as the one shape
   every body's `hit` is handed, whatever animates it. A crowd3d body's blow names no limb.
2. **One body list.** melee3d's sweep, clash and contact code stays as it is. What it sweeps and meets comes from a
   mod of each plugin that animates a body, a word each kind names, delivered in `world.melee3d.mods.behaviors`:
   - `anim.melee3d.ts` (`anim`): strikers from the rig's `grips`, limbs from the posed skeleton.
   - `motion3d.melee3d.ts` (`motion3d`): strikers between bones of motion3d's own `posed` (a fist from the forearm
     to the hand, a shin from the knee to the foot), limbs between the same bones. A carried prop's `guard` and `tip`
     empties are a striker the same way, for when weapons come back.
   - `crowd3d.melee3d.ts` (`crowd3d`): no strikers; one volume a person, from its place.
   Each gives `blades`, `limbs`, `limp` and `swinging`. A striker is a blade to melee3d: two ends swept from step to
   step.
3. **One active window.** Whether a body strikes now, and with what, is its plugin's to say through the same mod.
   anim: a clip with a `hit` marker, as `liveOf` reads it. motion3d: the `blow` window open in the row's `windows`,
   about the baked `strike`, landed by the striker of the limb the clip strikes by (the right fist of a cross, the
   left shin of a roundhouse). Only that striker sweeps; a fist resting at the guard meets nothing.
4. **One telegraph.** `fight`'s `threat` asks the mod `swinging(row)`: the clip and the seconds to its strike. An enemy
   reads a hero's wind-up the way it reads another fighter's, and blocks or slips it. motion3d knows nothing of npc3d.
5. **One hitstop.** A blow that lands sets `stop` on both rows. anim slows its act by the row's `rate` (paladin's
   `paced`); motion3d's `drive` holds the body, the upper half and the layers for it; the page draws both the same.
6. **One guard and parry.** A body's `guard` and `guardFor` are read by every striker. A strike meeting a raised guard
   plays the striker's recoil, or its stagger and frozen for `stop` when the guard rose within the guard's `parry`
   seconds.

## The moveset

All of it is in `~/troupe-collection/packs/mixamo-motions` and `Boxing` (`assets/MOVES.md` lists the rest). The rig
already has jab, cross, hook, uppercut, roundhouse, hurricane kick, flying kick, MMA kick, center block, head hit,
the steps, the rolls, the deaths and the get ups.

- **Stance.** `Fight Idle`, `Mma Idle`, `Bouncing Fight Idle`, `Boxing` (2)–(10); `Standing Idle To Fight Idle`,
  `Fight Idle To Standing Idle`. Raising the fists is the unarmed draw, dropping them its sheathe.
- **Light chain.** `Lead Jab`, `Cross Punch`, `Hook Punch`, `Jab Cross`, `Body Jab Cross`, `Jab To Elbow Punch`,
  `Uppercut Jab`, `Punch To Elbow Combo`.
- **Heavy and finishers.** `Uppercut`, `Elbow Uppercut Combo`, `Knee Jabs To Uppercut`, `Flying Knee Punch Combo`,
  `Roundhouse Kick`, `Side Kick`, `Mma Kick` (2)–(6), `Hurricane Kick`, `Leg Sweep` (2)–(4), `Headbutt`, `Illegal
  Knee`.
- **Guard.** `Center Block`, `Left Block`, `Right Block`, `Inward Block`, `Outward Block`, `Body Block`; `Standing
  Block Start`, `Standing Block Idle`, `Standing Block End`, `Standing Block React Large`; `Blocking Attack` the
  counter off a parry.
- **Dodges.** `Standing Dodge Forward/Backward/Left/Right`, `Dodging` (2) (3), `Dodging Back`, `Dodging Right`,
  `Evading A Threat`; Boxing `Left Pivot`, `Right Pivot`, `Short Step Forward`, `Step Backward`.
- **Hit reactions by way and weight.** Flinch: `Standing React Small From Front/Back/Left/Right`, `Light Hit To
  Head`. Stagger: `Standing React Large From Front/Back/Left/Right`, `Medium Hit To Head`, `Big Hit To Head`, `Hit
  To Body`, `Kidney Hit`, `Stomach Hit`, `Hit On Legs`, `Receiving An Uppercut`. Knockdown: `Knocked Down`,
  `Livershot Knockdown`, `Sweep Fall`, `Shoulder Hit And Fall`, `Knocked Out`; up again by `Getting Up` (2)–(4),
  `Kip Up`.
- **Two bodies.** `Fist Fight A` / `B`, `Shoulder Throw, Aggressor` / `Victim`, `Double Leg Takedown - Attacker` /
  `Victim`, `Grab And Slam`, `Knock Off Assailant`, `Getting Thrown`: one body plays one half, the other body is held
  to it and plays the other.

## motion3d's own part

What the hero, a boss and PvP need of motion3d:

- **Strikers.** The body's kind names its strikers in `world.melee3d.kinds.<kind>.motion3d.strikers`, each a limb a
  clip's strike is read by (`handL`, `handR`, `footL`, `footR`) and the two bones it runs between: `fistL` and
  `fistR` from the forearm to the knuckles, so an elbow lands too, and `shinL` and `shinR` from the knee to the
  toes, so a knee lands too. A strike lands with the striker of the limb its clip strikes by: measured by the bake,
  or named in the rig's `strike`.
- **Hit reactions.** States a blow sets for the struck body's next step: the blow's way about its facing (`front`,
  `back`, `left`, `right`), its height (`high`, `body`, `low`) and its weight (`flinch`, `stagger`, `knockdown`).
  Each reaction is a motion on `press: "hit"` whose `when` reads them. A body knocked out is handed to ragdoll3d.
- **Guard and parry.** The guard a held motion: its start, its loop that `yields`, its end its `then`, its side
  (`center`, `left`, `right`) by the stick. It sets `guard` and `guardFor`. Recoil and the parry's stagger are
  motions of the striker.
- **Dodges.** One-shots keyed by the stick's way about the target, each with an `iframes` window; melee3d meets no
  limb of a body whose window is open.
- **Stamina.** A motion's `cost`; a motion whose cost is more than the body has does not play. Spent by dodges,
  strikes, sprints and blocked blows, given back in the gears.
- **Lock-on.** `locked` a state: the body faces its `target`, walks it on `mix: "way"` as the rifle strafe does,
  turns on the spot to it, and lets go of it at range or when it falls.
- **Hitstop.** `stop` held by `drive`, the server's `posed` and the page.
- **Paired moves.** A throw or takedown that lands holds the victim to the attacker's root for its length, each body
  playing its own half, then lets go.

## The stages

What a blow does once it lands (both bodies frozen, the struck one shoved, bleeding, jolted and walking back) is
fight3d's (`plugins/fight3d`), which sweeps through melee3d and reaches each body through its plugin's mod. Each stage
is a scene of its own in `games/demo_fight3d`, reached from its `dev.html` and tuned in the fight3d workshop (`yarn
workshop fight3d demo_fight3d`), every number of it on the panel. The user plays it before the next begins; what is hard to undo is settled only once the stage it rests on has
been played. A stage is committed when the user has played it and said it is right, and its tests are pinned then.

1. **A punch that feels right.** The hero against a standing anim dummy: melee3d's motion3d mod with strikers from
   bone pairs, each strike's window naming its striker, hitstop on both bodies, sparks and cues, the dummy's flinch
   and ragdoll. Played for: the weight of a jab against a cross against a roundhouse, the freeze, the fist meeting
   where the eye says it does. Settles: whether capsule limbs are fine enough, the strikers, and the hitstop.
2. **Something that fights back.** The hero against one walker fighter: the one `Blow`, melee3d's body list, the
   telegraph through the mod, guard and parry on both sides, the hero's hit reactions by way, height and weight.
   Played for: reading its wind-up, blocking left and right, parrying into `Blocking Attack`, being staggered and
   knocked down and getting up. Settles: the blow's shape, the reaction states, the parry window.
3. **Defence and lock-on.** The same fighter, then three: dodges and pivots with i-frames, stamina, lock-on as a state
   with its strafe and its switch. Played for: slipping a hook, running dry, circling, a crowd taking turns. Settles:
   the lock-on's camera and walk, and stamina.
4. **motion3d on motion3d.** A second X Bot as a boss with its own rule, then two seats. Played for: trading blows,
   parry and stagger both ways, dodge fair in PvP. Then the paired moves: the throw and the takedown landing on the
   other body.
5. **The crowd.** The hero through a crowd3d mob, each one struck falling or running.
6. **Weapons.** The sword and shield and the greatsword on what 1 to 5 settled: the carried prop's guard and tip a
   striker, a weapon an activity of the motion3d file with its draw and sheathe, a combat sheet beside item3d's
   (per weapon its strikes' damage, knock, reach and stamina; per shield its guard; per armour what it takes off a
   blow), equipping on the server.

## Proof

Each step is proven in a test and on screen in `games/demo_fight3d`'s `dev.html`, a station for each:

- the hero against a walker fighter: a chain lands, the fighter blocks and parries it, the fighter's punch lands on
  the hero, the hero dodges through one, both freeze on the blow;
- a strike lands only with the striker its window names: a cross's right fist, a roundhouse's foot;
- two motion3d bodies trading blows: parry, stagger, a blow from each side reacting by its way, a throw landing;
- the hero through a crowd3d mob: each one struck falls or runs.
