# closeup3d

Walking up to someone or something in a 3D scene and using it: the camera eases from the play camera into the
thing's own view. closeup3d is a toolkit of three tools: the camera ease, the box on the screen, and the prompt over
the thing. What a use does (a talk, a menu, anything drawn in the box) is the game's, and the game ends a use when it
decides. closeup3d has no opinion about any of it.

## Why use it

Use closeup3d for anything where the player stands still, the camera frames the thing, and the game's own screen takes
over: talking to a barmaid, working a shrine. It is not a cutscene. No cast is directed and nothing runs on a timeline.

## How it works

**Server half (`closeup3d.sim.ts`)** has no row. The seat's own row carries `closeup3d: { near, open }`. Its
rule calls `step` every step and `use` on its use key, and skips its stick and camera while `busy`. `open.t` goes
0 → 1 over the offer's `ease` seconds, and back to 0 after the game calls `leave`. A use also ends by itself once the
thing's row is gone or the thing is further from the seat than the offer's `reach`. `leave` with no use open does
nothing, and `using` is the id of the thing in use until the use starts easing out.

**Browser half (`closeup3d.plugin.ts`)** claims render3d's camera while a use is open and places it between the pose it
took and the view, by the offer's `curve` of the row's `t`. It pins the prompt over the nearest thing. `box(plugins,
key, make)` draws the box on a modal ui panel with the game's content in it.

## The settings, `world.closeup3d`

- `offers`: `[{ reach, ground, prompt, lift, view: { pos, look, fov }, ease, curve, ...words }]`. `view` is in
  the thing's own frame: [right, up, ahead]. `ground: true` measures `reach` across the ground, so height does not
  count; left out, it counts.
- `look`: `{ panel, promptPanel, key, prompt, box: { fill, alpha, radius, pad, gap } }`.
  These are the ui panels and styles it draws with.
- `mods.behaviors`: the plugins delivering words.

## Words

closeup3d knows no word of its own. A plugin delivers words in `<a>.closeup3d.ts`, exporting `behaviors()`,
where each word is any of `rows`, `place`, `offered`, `held`, `open`, `close` and `freed`:

- `rows` picks the offer's things and `place` says where one stands.
- `offered(row, w, n, by)` says whether a thing is on offer to one seat. A thing a word turns down shows that seat no
  prompt and its use key does not use it. A word that gives none offers its things to every seat.
- `open` and `close` are each seat's own: a seat uses the thing, and that seat's use is over.
- `held` and `freed` are the thing's: the first seat uses it, and the last seat using it has left. Two seats may use
  one thing, and it is let go once.

The words core delivers:

- **world3d** (`world3d.closeup3d.ts`) delivers `landmark: [<landmark>, ...]`: the place's people whose
  chain takes in those landmarks.
- **npc3d** (`npc3d.closeup3d.ts`) delivers `npc: { attend, leave, face }`: the NPC stands where its body
  stands. Used, it starts its definition's `attend` key, and the last seat using it gone, its `leave` key.
- **rpg3d** (`rpg3d.closeup3d.ts`) delivers `speaker: {}`: the people rpg3d's talk rules name, each on offer to a
  hero it has something to say to. Used, it says hello; the talk and its shop are rpg3d's own windows. rpg3d's hero is
  the seat, through `world.rpg3d.mods` (`closeup3d.rpg3d.ts`).
- A game delivers what a use does. demo_closeup3d's tavern delivers `dialogue: <menu>`: its `open` starts the game's
  own menu, drawn in the box, with its own acts `choose` and `back`, and the game calls `leave` when the talk is over.

closeup3d's own mod for npc3d, `closeup3d.npc3d.ts`, delivers the behaviour `attend`: stand where you are,
on a clip or on the one you play now. A definition names it as a key, as in
`"listen": { "as": "attend", "commit": true, "clip": "talking" }`.

## Using it

1. List `closeup3d` after `render3d`, `chasecamera3d` and `ui`. Give `world.ui` a modal, sized panel for the
   box, a panel for the prompt, and `keys`.
2. Name `world3d`, `npc3d` and the game's plugin in `world.closeup3d.mods.behaviors`, and `closeup3d` in
   `world.npc3d.mods.behaviors`.
3. The seat's prefab gives `closeup3d: { near: null, open: null }`. Its rule calls it as above.

## Keywords

talk to NPC, interact, use key, camera ease, close-up, box, prompt
camera, quest giver, `use`, `step`, `busy`, `leave`, `world.closeup3d`
