---
name: using-plants3d
description: Use in core, or any clone of it, before writing or changing a plant in a plant sheet or anything in plants3d (`plugins/plants3d/`, `games/demo_plants3d/`), before saying a plant is done or that plants3d can make a plant, and before saying where any number about a plant comes from. Triggers on "plant", "leaf", "stem", "grow", "prune", "plants3d", "monstera", "real plant", "measurements".
---

# Using plants3d

A plant is its entry in the game's plant sheet: its pictures and its words, each word with plain numbers.
Nothing else is written for a plant: no rule, no expression, no shape. A growth word (`plugins/plants3d/words/`,
`canes`, `bulb`, `crown`, `runners`, ...) is the code that makes one way of growing out of its numbers: the
rules that say what each part becomes as it ages, and how each part is drawn. A job word (`cut`, `pluck`,
`pinch`, `tie`) is one thing that can be done to a plant's parts; the sheet's `jobs` lists them, and every
plant takes every one its parts can take. A game's plugin adds a word or replaces one with a words mod
(`world.plants3d.mods.words`). The headers of `plugins/plants3d/plants3d.sim.ts` and `plants3d.words.ts`
say every field, and each word's file says its numbers.

To change how a plant looks or grows, change its numbers. A plant that grows a way no word grows is a new
growth word: everything below about rules and draw entries is how a growth word is written.

## Start from the plant, not from rules

Every plant Claude has made has come out as one stem with leaves hung off it, whatever the plant was. A
monstera written that way was a grapevine with monstera leaves, because Claude started from the vine's
rules, and from the textbook L-system shape (a branching stem with a leaf at each node), instead of from
the plant. Every time:

1. **Before any rule, write down in words what gives the whole plant its shape**, young and old. A
   monstera is a clump of stems buried in long leaf stalks, each stalk upright when new and leaning out
   as it ages, so the leaves make the shape.
2. **Write that plant's rules from that description alone.** Never start from another plant's rules.
3. **Never call a plant done, or say plants3d can make a plant, until it has been drawn** in `dev.html`
   (`?scene=main&plant=<name>&age=<days>`) young and old, through its seasons (its states) and after a cut, and it matches the
   description. Running and passing a test is not done.

## There is no data about real plants

No flora, paper, table, dataset or measured photograph will give a plant's numbers: how long, how thick,
how fast, which angle, which day. None will ever be found. Never search for one, ask the user for one, or
wait on one. Every number in a sheet is chosen by whoever writes it, by eye, and changed until the drawn
plant looks right. Never write that a number came from a real plant, and never treat a chosen number as
a problem. Chosen is not random: each number is one value in the sheet, never a range rolled by dice.

## Make it twice

Draw version 1, then look at it as if someone else made it: write down every way it doesn't match the
description, fix them, and draw version 2. The plant is done only when version 2 is.

## Curved stems

Every stem is a curve. A stem entry's `bend` (toward the ground), `rise` (toward the sky), `pitch`, `turn`
and `roll` (about the turtle, as the turn entries do) turn it at each point along it: each is the degrees it
would turn over the whole stem were it that much everywhere, and an expression of `along`, 0 at the foot of
the whole stem (every piece of it on one axis) and 1 at its tip. `"bend": "along * along * 60"` is straight
at the foot and droops at the tip. A stem with none of them is a curve that does not turn, drawn as it was
before. Every piece is drawn as `world.plants3d.stems.steps` points, and what follows a piece starts on its
tip, heading the way it ends.

- **A stem can bend under what it carries.** In a draw entry `carries(s)` is how many modules of `s` a part
  carries (everything past it on its axis and the branches off that), and `oldest(s)` the age of the oldest.
  The lily of the valley's flower stalk is `"bend": "along < 0.35 ? 0 : (along - 0.35) * (220 + 25 *
  carries('B') + 6 * min(oldest('B'), 60))"`: straight below, arching over above, deeper as its bells
  open and its berries ripen.
- **Use one curved stem where a plant used many short pieces with a turn at each joint.** Corners at the
  joints are what a curve replaces.
- **The ground rule is a piece's end.** A piece that would end in the ground ends on it and heads on level;
  the points before its end are only drawn held out of it. Leveling at every point lifted whole stems that
  start at the ground thicker than a step is long (the amaryllis bulb) and laid the lily's stalks flat.

## Growing on shapes

A scene that names shapes3d in `world.plants3d.mods` (`solids`, `seen`, `behaviors`) keeps every plant out of its
shapes: a stem that would go into one is put on its surface and heads along it, a stalk lies on it, a card lies along
it. A plant grows on them only as its sheet says:

- **`cling`** on a stem entry, metres: each point within that far of a shape's surface is put on it and heads along
  it, so the stem stays on the shape. `0` holds nothing.
- **`seek`** on a stem entry, a curve turn as `bend` is: it turns the stem toward the nearest point of the nearest
  shape.
- `cling` and every curve field are worked out at each point, and read **`gap`**, how far the point is from the
  nearest shape (Infinity with none), and **`climb`**, how steeply the stem heads up there, 1 up, 0 level, −1 down.
- **`{ "sense": {} }`** as a symbol's draw entry writes `gap` on its module before each step, so the rules can grow
  differently near a shape. The plant is drawn before every step to sense it, so sensing costs a draw a step.

The grapevine in the demo's trellis scene is the one that does it: its shoot tip `A` senses, a node made within
0.15 m of support does not droop (`d`), its stems seek within 0.5 m and cling within 3 cm, and let go heading down
(`climb < -0.2`), so it climbs its post, arches over the top and hangs, and next year's shoots drape the post and
wires. What it taught:

- **A stem that clings while heading down follows a post over its top and all the way back down the far side.**
  The grapevine lets go when `climb < -0.2`, so it hangs over the top as a real vine does.
- **A shoot held up by support does not grow longer for it.** Letting a held shoot grow 32 nodes laid its end on the
  ground past the post, and next year's buds broke there.
- **The seeking reach decides what a shoot finds.** At 0.3 m next year's shoots, breaking at the cane's end, missed
  the wire and fell to the ground; at 0.5 m one finds the post and wire.

## Growing a plant offline

A plant need not start from its seed in the game. `yarn grow-plant <scene.json> <plant> <age> <out.json>` grows it
outside the game: it reads the scene's plant sheet and atlas, the one plant actor of `<plant>` (grown where it
stands), and the shapes it meets off the scene's actors, and writes `{ plant, age, next, str, counts }`, the grown string and
the plant's counts as plain json. The scene lists the file in its catalogue as a `json` entry, `preload`ed, and the plant row names it as
`grown` with `age` and `planted` at the file's age. The game then grows nothing at that age, and grows on from the
file as from any plant: G grows it, P prunes it, R replants it at `planted`. A tend before the file's age throws.

- **Grow it against the same shapes the game has.** A plant that senses (the grapevine) is grown offline among the
  scene's shapes; the script reads them from the scene file, so grow it from the scene it will be loaded in.
- **Grow it again when its numbers or its words change.** The file holds the string the rules made; a sheet changed
  after it was written does not change what is already in it, only how it grows on.
- demo_plants3d's grapevine is `assets/grown/grapevine_480.json`, grown to 480 days.

## What earlier plants taught

- **Look from above.** A side view hides a flat plant. The pokeweed's forks all lay in one plane, and
  that only showed from above.
- **A turn on the stem adds up; a turn in a branch doesn't.** A `/` written on the stem turns everything
  after it, so turns for each leaf add up along the stem and swing the forks with them. Put each leaf's
  own turn inside its branch: `[ /(a:n * 137) &(a:60) L ]`.
- **A card heading exactly straight up can't arch or droop.** Stalk `arch` and card `knee` bend toward
  straight down, and from straight up there is no side to bend to, so the card stays upright. Never turn
  a part all the way to straight up if it must droop later. The pokeweed's young strings were turned fully
  upright, so its ripe strings never hung; its `U` now turns them `up` only `clamp(40 - age, 0, 40)`
  degrees, less as they age, so they rise when young and the `arch` and `knee` can hang them when ripe.
- **A branch whose modules all die goes, brackets and all, but only if its turns die too.** Each step
  takes out every `[ ]` left empty. A turn (`+`, `/`, `&`) left in a branch keeps it alive for the rest
  of the plant's life, so give a dying part's turns their own death rule. When two parts live
  differently (the fern's green fronds die in autumn, its spore fronds stand all winter), give each its
  own turn symbols (`+ -` for one, `S` for the other) so one's turns can die without bending the other.
- **A rule for "next spring" needs a day range as well as an age.** `age > 200 && day >= 50` also holds
  in the autumn of the year the part was made; `day < 270` was needed too, so it held only next spring.
- **A compound leaf is made whole and unrolls by position.** A fern frond laid two pieces at a time
  from its tip was a long bare stalk with a tiny hook on top. Laid all at once, rolled up, with each
  piece's coil, length and leaflets opening at `age - 0.36 * i` (its place `i` up the frond), the
  fiddlehead starts fat and gets smaller as it unrolls from the foot. A coil whose pieces all bend the
  same is a ring lapping over itself, not a spiral; bend the pieces more toward the tip.
- **A leaflet lies in the plane of its leaf: `face: 'turtle'`.** A card faces the sky unless told
  otherwise, which is right for a leaf held out to the light and wrong for a fern's leaflets, which
  were edge-on from the side and flat only from above. `face: 'turtle'` turns a card's face to where
  the turtle's up points, the leaf's own face.
- **A card drawn other than its numbers say is a bug in plants3d, and is fixed there.** The strawberry's
  leaves stood up in Vs because a card's width and length were scaled to its size and the rise of its
  `fold` was not, so on a 12 cm leaf a fold of 0.12 lifted each half about 45°. `plants3d.plugin.ts` now
  scales the fold with the card's width and the curl with its length. A plant tuned before that fix was
  tuned against folds far steeper than its sheet says. When a part looks wrong though its numbers are
  right, look at eye level, read the card meshes' matrices, and fix the plugin.
- **An interval is rounded up to the next step.** With `step: 3`, `age >= nt + 7` makes a leaf every 9
  days, not 7. Write intervals the step divides.
- **A module takes only the first of its rules that holds each step.** A crown whose flower rule holds
  makes no leaf that step; count what the plant really made, never what the rules seem to say.
- **Parts that stop changing all end up alike.** Strawberry leaves that reached full stalk and lean at 60
  days all sat on one ring round the crown. Keep a part changing (leaning, lengthening) for its whole life
  if the plant is shaped by old and young parts lying in different places.
- **A turn can age with the part it turns.** A turn module is made in the same step as the leaf after it,
  so it has the leaf's `age`, and its `pitch` can be an expression of that age. The strawberry's `E` leans
  each leaf further out as it ages: `8 + min(age / 90, 1) * 62`.
- **A card can't see the turns before it.** To hold a leaf flat to the sky at the end of a leaning,
  arching stalk, its `knee` has to undo the lean and the arch, so the knee repeats their expressions:
  `max(0, 92 - <lean> - <arch>)`. Change one and change the other with it.
- **A part that withers but leaves what grew past it in place keeps its length.** Taking a runner's pieces
  out of the string would pull every baby on it back to the mother. The strawberry's dead runner pieces
  stay, drawn at `radius` 0, so each baby stays where it was set down.
- **A side bud needs its own symbol.** The first module of a rule's `to` with the replaced module's symbol
  is that module grown on, keeping its numbers. The spruce's branch tip `B` wrote its two side buds before
  the tip, so they would have been the tip grown on; they are `Q`, which becomes a new `B` the next step.
- **Flat sprays seen edge-on read as bare.** The spruce's sprays laid in their branch's plane (`face:
  'turtle'`) were full from above and thin lines at eye level. `crossed: 2` on the spray sets stands a
  second copy across each, so a branch reads as foliage from every side.
- **Check the description against what its jobs can do.** A cut takes the next stem piece on the axis
  of the stem piece it is given at, and everything past it. A strawberry leaf has no stem piece past it, so a leaf
  can't be cut off; it is plucked instead.

## What the hand can do

A plant is a map the player acts on. Everything a player does to a plant is a line in its sheet or a row
of the scene, and the row keeps it all, so the plant is the same wherever and however often it is drawn.

- **Jobs are words.** The sheet's `jobs` lists each job word every plant takes. Each is given at a kind of
  part, as the plant draws it, so it can only land on a part the plant grows: a cut at a stem piece takes
  away the next stem piece on its axis and everything past it, and leaves the plant's stump there; a pluck at a card takes
  that leaf, flower or fruit; a pinch at a stem piece turns the growing tip on its axis into what the
  plant's growth word says (the grapevine's branches in two, the others stop), and is refused where that
  word names no tips (`bulb`, `shuttlecock`, `pips`, `rings`, `crown`); a tie at a stem piece holds it to
  a shape within the tie's `cling` and takes away its `down`, but not its `bend`.
- **A row's `tends` is every job given**, `{ job, id, age }`, applied after the step at that age. A game
  gives one with `tend(me, w, job, id)`, and asks first with `refusal`, which says why one can't be given.
- **The page hands the map.** `parts(row)` is every drawn part that can take a job and where it is,
  `affects(row, job, id)` what the job would take or change, and `glow(row, ids, look)` draws them over.
  The demo draws a handle on each part, holds the one nearest the mouse on the canvas, and glows what it
  would do: nothing is a mystery and nothing needs aim.
- **A cutting is a plant row.** `taken: { from, job, id }` grows it on from the piece that cut took away
  from the plant `from` was; `rot` lies it on its side. It is spawned, carried and put down like any row.
- **Shapes change over time.** A row's `met` keeps each shape it has met as it stood at each age; `stood`
  writes one when a game puts in, moves or takes away a shape, so a stake put in at 60 days does not reach
  back into the days before it. `moved(me, w, to)` moves a plant with its past. A game calls them; plants3d
  never looks for what changed.
- **The ground is the scene's**, `world.plants3d.ground`. A plant rooted above it in a pot (a shapes3d
  cylinder whose top is its soil) can hang over the rim: the strawberry's runner bends where `gap` says it
  is off a shape, and on open ground, with no shape near, it lies as it always did.

## What a plant is given

A plant starts perfect and resilient: given nothing, or anything, it grows as its words say. The game is in
charge of the conditions; plants3d knows none of them by name, so a game can give water, nitrogen, light, or
psychic crystals.

- **A condition is a name and a number.** `give(me, name, value)` keeps it on the row's `got`, `{ name, age,
  value }`, from the plant's age on. At each step a condition is the last value given at or before that age.
  Store items, weather, pots are the game's: plants3d sees only the conditions they come to.
- **Weaknesses are the sheet's**, a top-level table every plant shares: `{ got, from?, to?, below?, above?,
  recover }`. A plant lists the ones it has. Each keeps a count: up by `below` or `above` each step its
  condition is given outside `[from, to)`, down by `recover` (never below 0) each step inside or not given.
  `total` is their sum, so weaknesses compound. A words mod's `reckon` takes the place of plants3d's.
- **States are names with triggers.** A plant's `states` (its sheet's, and its words' seasons) are each
  `{ day: [from, to] }`, `{ got, from?, to? }`, `{ count, from?, to? }` or a list of them, any one of which
  holds. A plant is in every state whose trigger holds, any number at once. Seasons are states of the day
  of the year; a word's `year` is days.
- **Words answer to states by name.** An expression reads `state('name')`, 1 or 0, and `whole('S')`, how many
  modules of `S` the whole plant has. A growth word's header lists the states it answers to; the sheet says
  when a plant is in them. `shoot` and `pods` are the test words that answer to the decline states (pale,
  yellowing, dropping, withering, sagging, stopped, dead), dormant, flowering and stressed.
- **Counts carry.** A grown file and `layout` carry the plant's `counts`; a cutting starts with its parent's.
  `layout` and the page's `states(row)` give the states the plant is in.

The needs scene of demo_plants3d (`dev.html?scene=needs`) has test plants for the weaknesses and
for every state above but `dormant`, which no plant in the sheet has, and `needs.sim.test.ts` proves how
they are worn down, come back, flower and fruit. A words mod's `reckon` is proven in
`plugins/plants3d/plants3d.states.test.ts`.

## Badges over a plant

A player sees what a plant is going through from round 3D badges hung over it, never from words: one for every
state it is in and every weakness whose count is above 0, side by side, turned to the camera. Thirsty and
overwatered at once shows both.

- **The badges are kit items**, the library's `pro-ng/kit/icons/plants/` (one per name, each a disc with its
  symbol), baked by the bake's `items` tool from the game's items sheet (`Radius` is their size) and drawn by
  item3d. A new state or weakness gets its badge made there, added to the items sheet and to the scene's list.
- **The scene says which badge is which name**: `world.plants3d.badges` `{ items: { <name>: <item> }, over,
  spacing, across }`, the row in `items`' order, `across` the badges in a line before the next line starts
  above it (it has no default), and `world.plants3d.mods.badges: 'item3d'` (`item3d.plants3d.ts`). The
  scene lists supershader3d and item3d before plants3d. plants3d knows no name; a name not in `items` shows
  nothing.
- demo_plants3d's needs scene has all twenty: its bake (`assets/demo_plants3d.bake.ts`) builds them and writes
  them into the scene's catalogue and `world.item3d.items`.

## The pictures

A plant's pictures are made by the library's `pro-ng/generated/make.mjs`, one call a picture, into
`~/patchwork-cache/generated/<file>_<letter>.png`, where `yarn bake <game>` reads them. Write each
prompt after an existing plant's (`<file>.job.json` beside each picture holds what it was made from),
lay the pictures out on one contact sheet and look at them before baking: the strawberry's first leaves
came out blue-teal from the words "a slightly blue cast", and were made again.

## Looking at it

`dev.html?scene=main&plant=<name>&age=<days>`, then set the seat's `player` row on `window.__scenes.get('main')`
(`pos` near the ground, `look { yaw, pitch, dist }`) to frame a small plant; the start frames a plant a
metre tall. Shoot from the side, from above and at eye level. Whether a job, a cutting, a stake or a move
does what it should is never checked in Chrome: boot the scene on node, drive a seat through its acts and read
the rows, as `games/demo_plants3d/player.sim.test.ts` does, in under a second.
