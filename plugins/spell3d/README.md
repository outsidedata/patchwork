# spell3d

A body that casts spells, each one told beat by beat in a sheet: what gathers in the hands, what bursts out, what crosses the gap,
what happens to whoever it reaches, and what stays on them. particle3d draws every piece; the sheet says when, where and on whom.

## Why use it

Use spell3d for a wizard, a priest, a wand, a scroll, or any power let go at a moment in a clip. A spell is an entry in one
data file, so another spell is another entry and no code. What a spell costs, how soon it can be cast again and who may cast
it are the game's: spell3d knows nothing of mana, cooldowns or classes.

## How it works

**The sheet**, `{ spells: { <name>: spell } }`, a `json` entry of the catalogue:

```json
"protect": {
  "key": "special", "damage": 0,
  "friend": { "range": 20, "cone": 15 },
  "story": {
    "cast": { "mgnova": {
      "gather":  { "seconds": 1.8, "on": "caster", "cues": [{ "effect": "ward_motes", "at": "LeftHand", "start": 0 }, { "effect": "ward_core", "at": "BetweenHands", "start": 0.9 }] },
      "release": { "seconds": 0.3, "on": "caster", "cues": [{ "effect": "ward_burst", "at": "BetweenHands", "start": 0 }] }
    } },
    "travel":  { "seconds": 0.4, "on": "path", "cues": [{ "effect": "ward_flight", "from": "BetweenHands", "to": "Spine2", "start": 0 }] },
    "arrive":  { "seconds": 0.45, "on": "target", "cues": [{ "effect": "ward_up", "at": "Feet", "start": 0 }] },
    "linger":  { "seconds": "worn", "on": "target", "cues": [{ "effect": "ward", "at": "Feet", "start": 0 }] }
  }
}
```

Every beat is the same thing: how many `seconds` it lasts, who it is `on`, and its `cues`, each a particle3d effect at a place on them
from its `start` to its `end`, or to the beat's end.

- The spell goes off when `gather` is over. The clip has no say: whoever writes the sheet knows the clip and writes the seconds.
- A key that plays several clips has a `gather` and a `release` for each, written out whole.
- A place is a bone by its Mixamo name (`LeftHand`, `RightHand`, `Head`, `Spine2`), `BetweenHands` or `Feet`.
- `linger` stays for as long as the game says the spell is on them.

**How it is delivered** is one more word of the spell:

| Word | Its numbers | What it does |
| --- | --- | --- |
| `bolt` | `{ flight, range, from }` | a round of that volley3d pattern, let go at what it is aimed at |
| `ring` | `{ radius }` | everyone within that many metres of the caster is hit |
| `self` | `{}` | the caster is given it |
| `friend` | `{ range, cone }` | the friend nearest the aim is given it, once it has travelled to them |

Whoever is hit has their `hit` act called, as a shot's does; whoever is given it, their `given` act. Both are handed `spell`, its name.
Another word is another plugin's: `<a>.spell3d.ts` exporting `behaviors()`, named in `world.spell3d.mods.behaviors`.

**What a rule calls**: `cast(me, w, name, more?)`, `drop(me)` and `run(me, w, dt)`, once a step after the body has been played. A body
that plays another motion has dropped its spell.

## Using it

1. Write the spell file, and give the body's motion3d file a motion for each `key`.
2. In the scene:

   ```json
   "spell3d": { "sheet": "spells", "mods": {
     "body": "motion3d", "hand": "motion3d", "aim": "chasecamera3d", "bodies": "hitscan3d", "strike": "hitscan3d", "friends": "<the game's>", "worn": "<the game's>",
     "behaviors": ["volley3d"], "landed": "volley3d", "ground": "terrain3d"
   } }
   ```

   List `volley3d`, `motion3d`, `spell3d`, then `particle3d` and `render3d`.
3. Start the caster's prefab with `"spell": { "name": null, "motion": null, "clip": null, "t": 0, "with": {}, "gone": 0, "last": null, "sent": [], "reached": [] }`.
4. In the caster's rule call `cast` when a spell is pressed, and `run` after `drive`. Give whoever a `self` or `friend` spell reaches a
   `given` act.
5. Say who is a friend and who has a spell on them now in a mod of the game's (`games/demo_spell3d/plugins/yard/yard.spell3d.ts`).

## Plugins it works with

- **motion3d**: plays the cast, and finds the bone an effect is held on (`motion3d.spell3d.ts`).
- **volley3d**: the word `bolt`, and where each bolt landed (`volley3d.spell3d.ts`).
- **hitscan3d**: who can be hit, and hitting them (`hitscan3d.spell3d.ts`).
- **chasecamera3d**: aims a spell where the player looks (`chasecamera3d.spell3d.ts`).
- **terrain3d**: the ground an effect falls to (`terrain3d.spell3d.ts`).
- **rpg3d**: a spell lingers while an effect its ability put on is active (`rpg3d.spell3d.ts`).
- **particle3d**: draws it all.

## Where to try it

`games/demo_spell3d`: a wand, two bolts, a ring, a ward, and a protection cast on a buddy who walks about.

## Keywords

spell, magic, wizard, mage, caster, cast, wand, staff, bolt, fireball, firebolt, frost, nova, ring, area of effect, aoe, ward,
buff, `cast`, `drop`, `run`, `given`, `world.spell3d`
