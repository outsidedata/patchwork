---
name: starting-a-game
description: Use when starting a new game in core or a clone of it, from `yarn new-game <name>` (with `--look 3d`, `--seats`, `--scene`, `--port`, `--width`, `--height`, `--dry-run`) to the first thing of its own playing. Triggers on "make a new game", "new game", "start a game", "set up a game folder", "what is this file in my game for" (`<game>.scene.json`, `<scene>.scene.json`, `<scene>.sim.ts`, `start.sim.ts`, `player.sim.ts`, `assets/<game>.json`, `index.html`, `client.html`, `<game>.server.ts`), where a new game's first numbers go, giving a scene a seed, adding the game's first kind of its own, its first texture or model (`assets/cc0-textures.json`, `assets/<game>.bake.ts`, `yarn bake <game>`, never a fetch script of its own or jpgs in `assets/`), writing a `dev.html` testbed, serving the game with `yarn dev`, playing it in one tab, and running it on node against its server with `client.html`.
---

# Starting a game

Everything named here works: drawing, light, shadow, physics, models, keys, sound. Do not test
whether it does, and do not read the engine, a plugin's source or another game to find out. Make the
folder, follow the steps, look at the picture, then build what was asked for.

For a 3D game, in this order:

1. `yarn new-game <name> --look 3d --width 1280 --height 720` (Making it).
2. Fold the body into the player row (the section of that name). It is a whole game, given file by
   file: a title, driving, physics, a score, a clock, particles, time up and play again. Copy all of
   it, run its test, and only then change it into the game asked for.
3. Write the basic `dev.html` (`using-the-dev-page`, The basic page), run `yarn dev`, and look at
   the page (`good-webviews`). Do this before adding anything else.
4. Add one thing at a time from the table below. After each, run the game's test, then look again.

The game's test opens its page. A mistake in a look or in the order of `plugins` stops the page on its
first frame and leaves it black, and a test of the rules alone passes all the same. So a black page is
never looked into in the browser first: run the test, and it names the file and the line.

Asked only for a new game or an empty shell, do An empty shell and stop.

## The words

- **row**: one thing in the game, as data: `{ id, kind, data }`. A crate is a row; ten crates are ten.
- **kind**: a sort of row. Its rule is `<kind>.sim.ts`.
- **prefab**: the fields a new row of a kind starts with. Only what changes while the game runs.
- **definition**: a kind's numbers that never change, in `assets/<game>.json`.
- **actor**: a row the scene file puts there when it loads.
- **act**: a message from a player's keys to a row, `move` say.
- **`world.<plugin>`**: a plugin's fixed numbers, in the scene file.
- **physics**: `box3d`. A kind listed in `world.box3d.kinds` is a solid body. It falls, collides and
  is pushed, and `box3d` writes its `pos` and `rot`. A rule drives it by writing `vel` and `spin`.

## What to load for each piece

Load a piece's skill when you reach that piece, not before, and always then. Before a plugin goes in
`plugins`, read the Using it part of `plugins/<plugin>/README.md`: it says what the plugin is listed
before and after.

Each piece is a plugin's, and is never made by hand in its place. Words on the screen are `ui`'s, never
HTML elements. Sparks, smoke and bursts are `particle3d`'s, never meshes moved in a look. `ui` is flat
words and buttons over the game; `ui3d` is models hanging in the air, and is not where a score goes.

| the game needs | load |
|---|---|
| keys, mouse, gamepad, a second player | `input-and-seats` |
| another sort of thing with a rule | `designing-a-kind` |
| walls, ramps, a level | `building-a-level`, `using-shapes3d` |
| more physics, or a body that walks | `using-3d-physics` |
| people | `people-in-a-scene` |
| a car | `plugins/box3dvehicle/README.md` |
| light, sky, camera, materials | `writing-the-look` |
| many lamps | `using-lights3d` |
| smoke, sparks, dust | `tuning-particles` |
| sound | `sound` |
| score, clock, messages, menus | `building-the-hud` |
| win, lose, play again | `session-flow` |
| a title screen, a second level | `scene-flow` |
| models and textures from files | `bringing-in-art` |
| a test that it plays | `proving-a-game` |

## Making it

From the repo's root, `yarn new-game <name> [options]` (`scripts/new-game.ts`) writes `games/<name>/`.
`yarn new-game --help` lists every option with its default and rule:

| option | default | rule |
|---|---|---|
| `--scene <s>` | `main` (`play` for a game named `main`) | lower-case letters, digits and dashes, not the game's name |
| `--width <px>`, `--height <px>` | 960, 540 | whole pixels, 1 to 8192 |
| `--seats <n>` | 1 | 1 to 16; one `start` actor per seat |
| `--port <p>` | the highest a game in `games/` serves on, plus 1, or 9001 | 1024 to 65535, no other game's |
| `--look 2d\|3d` | `2d` | `2d`: render2d, a square in the canvas's pixels. `3d`: render3d with a camera prefab, a `ground` actor drawing the floor and light, a box body moving on x/z in metres; every number in the scene file or `assets/<game>.json` |
| `--dry-run` | off | check everything, list the files and port, write nothing |

`yarn new-game <name>` with no options writes the same game it always has. It prints the files, the
port, and how to play, serve and test the game. It refuses, writing nothing, a bad option, an option
given twice, a name that is not a lower-case letter then letters, digits and underscores, `start`,
`player` or `body` (and `ground` for `3d`; the new game's kinds), the name of a plugin or an addon
(`plugins/<name>`, `addons/<name>`), a game that is there, and a port another game uses. The header of
`scripts/new-game.ts` lists the files.

Name the game after the game, never after a kind it will have: `<game>.sim.ts` is the manager's, and
a kind's rule is `<kind>.sim.ts`, so a kind named as its game would be the manager's file.

The game folder is yours: in a clone of core it is committed to your repo like any other file
(`README.md`, Your repo).

## An empty shell

An empty shell is exactly what `yarn new-game <name>` writes, plus the basic `dev.html`
(`using-the-dev-page`, The basic page), and nothing else. Asked for a new game, an empty shell or a
simple shell, run `yarn new-game <name>`, write the basic `dev.html` with the game's name in place of `<game>`, and
stop. No other file is changed, added or deleted, nothing is folded, and no test, typecheck or server
is run.

## Fold the body into the player row

The starter's `player` row spawns a second row, `body`, and passes its keys on to it. No game keeps
that: the `player` row is the thing the player moves. So `body` goes, and its `pos`, `move` and
definition become `player`'s. In 3D the starter's `ground` goes too, since `shapes3d` makes ground that
is both drawn and solid.

Below is the whole of it for a game named `mygame`: a tractor on a field, pushing as many hay bales as
it can into a yard before the clock runs out. Run from the repo's root, with your game's name:

```bash
cd games/mygame && rm body.sim.ts body.client.ts ground.client.ts ground.sim.ts
```

`main.scene.json`:

```json
{
  "world": {
    "defs": "mygame",
    "seed": 1,
    "loader": { "assets": {
      "mygame": { "type": "json", "url": "/games/mygame/assets/mygame.json", "preload": true },
      "effects": { "type": "json", "url": "/games/mygame/assets/effects.json", "preload": true },
      "tractor": { "type": "json", "url": "/games/mygame/assets/tractor.json", "preload": true },
      "bale": { "type": "json", "url": "/games/mygame/assets/bale.json", "preload": true }
    } },
    "shapes3d": { "kinds": {
      "field": { "shape": { "box": { "size": [200, 1, 200] } }, "look": { "colour": "#8fae5d", "roughness": 1 } }
    } },
    "box3d": {
      "subStepCount": 4,
      "static": [],
      "kinds": {
        "player": {
          "type": "dynamic", "enableSleep": false,
          "motionLocks": { "angularX": true, "angularZ": true },
          "shapes": [{ "box": [0.8, 0.7, 1.2], "density": 600, "baseMaterial": { "friction": 0.1 } }]
        },
        "bale": {
          "type": "dynamic",
          "shapes": [{ "box": [0.6, 0.6, 0.6], "density": 80, "baseMaterial": { "friction": 0.5 } }]
        }
      },
      "mods": { "fixed": ["shapes3d"] }
    },
    "solids": { "kinds": { "player": "tractor", "bale": "bale" }, "mods": { "models": "shapes3d" } },
    "particle3d": { "effects": "effects", "hold": 0.5 },
    "ui": {
      "panels": {
        "hud": { "anchor": "top-left", "at": [24, 20], "size": [400, 80] },
        "card": { "anchor": "center", "size": [800, 260] }
      },
      "styles": {
        "big": { "fontFamily": "sans-serif", "fontSize": 72, "fontWeight": "700", "fill": 16777215, "stroke": { "color": 2763306, "width": 8, "join": "round" } },
        "small": { "fontFamily": "sans-serif", "fontSize": 28, "fill": 16777215, "stroke": { "color": 2763306, "width": 5, "join": "round" } }
      }
    }
  },
  "plugins": ["loader", "scenemanager", "player", "box3d", "solids", "environment3d", "particle3d", "render3d", "chasecamera3d", "ui", "stats"],
  "seats": 1,
  "prefabs": {
    "engine": { "dt": 0.016666666666666666, "width": 1280, "height": 720 },
    "scenemanager": { "out": {} },
    "loader": {},
    "box3d": {},
    "render3d": {
      "camera": { "fov": 55, "near": 0.1, "far": 400, "at": [0, 9, 14], "look": [0, 0, 0] },
      "pixelRatio": 1, "tone": "neutral", "shadows": "soft", "background": "#b9d4ea"
    },
    "environment3d": {
      "sun": {
        "at": [-40, 60, 30], "color": "#fff1dc", "power": 3,
        "shadow": { "map": 4096, "half": 50, "near": 1, "far": 200, "distance": 100, "bias": -0.0005, "normalBias": 0.05 }
      },
      "sky": { "color": "#cfe0f2", "ground": "#8a8a70", "power": 1.5 }
    },
    "start": { "slot": 0, "pos": [0, 0.7, 0], "rot": [0, 1, 0, 0] },
    "player": {
      "seat": 0, "stood": false, "move": [0, 0],
      "pos": [0, 0.7, 0], "rot": [0, 1, 0, 0], "vel": [0, 0, 0], "spin": [0, 0, 0], "awake": true,
      "lift": 1, "look": { "yaw": 3.14159, "pitch": 0.45, "dist": 14 }
    },
    "field": { "pos": [0, -1, 0], "yaw": 0 },
    "yard": { "pos": [0, 0.02, -20] },
    "round": { "state": "title", "score": 0, "left": 0 },
    "particle3d": { "next": 0, "live": [] },
    "bale": { "pos": [0, 0.6, 0], "rot": [0, 0, 0, 1], "vel": [0, 0, 0], "spin": [0, 0, 0], "awake": true }
  },
  "actors": [
    { "is": "scenemanager" },
    { "is": "loader" },
    { "is": "box3d" },
    { "is": "field" },
    { "is": "yard" },
    { "is": "round" },
    { "is": "particle3d" },
    { "is": "start", "slot": 0, "pos": [0, 0.7, 0] },
    { "is": "bale", "pos": [0, 0.6, -6] },
    { "is": "bale", "pos": [-3, 0.6, -8] },
    { "is": "bale", "pos": [3, 0.6, -8] }
  ]
}
```

`main.sim.ts`:

```ts
// The kinds of main and the main.scene.json file next to this one.
import type { Kind, Scene, Sim } from '#engine/engine.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { loader } from '#plugins/loader/loader.sim.ts'
import { box3d } from '#plugins/box3d/box3d.sim.ts'
import { particle3d } from '#plugins/particle3d/particle3d.sim.ts'
import { player } from './player.sim.ts'
import { start } from './start.sim.ts'
import { bale } from './bale.sim.ts'
import { round } from './round.sim.ts'
import file from './main.scene.json' with { type: 'json' }

// Things with no rule of their own: they stand still.
const field: Kind = {}
const yard: Kind = {}

export const sim: Sim = { scenemanager, loader, box3d, particle3d, player, start, field, yard, bale, round }

export const scene = file as Scene
```

`player.sim.ts`:

```ts
// The tractor a seat drives: a box3d body. `move` is the way its keys point, x along x and y along z.
// Each step of a round it is given its definition's `speed` that way and turned to face it. It goes no
// further from the middle of the field than the field's `reach`.
import type { Kind } from '#engine/engine.ts'
import { def } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'

export const player: Kind = {
  before(me, _dt, w) {
    if (!me.data.stood) {
      const start = w.find('start', s => s.data.slot === me.data.seat)
      Object.assign(me.data, { pos: [...start.data.pos], rot: [...start.data.rot], stood: true })
    }
    const { speed, turn } = def(w, me.kind)
    const { reach } = def(w, 'field')
    const held = (way: number, at: number) => (Math.abs(at) > reach && way * at > 0 ? 0 : way)
    const move = w.find('round').data.state === 'play' ? me.data.move : [0, 0]
    const x = held(move[0], me.data.pos[0]), z = held(move[1], me.data.pos[2])
    me.data.vel = [x * speed, me.data.vel[1], z * speed]
    let off = 0
    if (x || z) {
      off = math.atan2(x, z) - 2 * math.atan2(me.data.rot[1], me.data.rot[3])
      off = math.atan2(math.sin(off), math.cos(off))
    }
    me.data.spin = [0, off * turn, 0]
  },
  acts: {
    // From the page: two numbers, kept to a unit's length at most.
    move(me, _w, _seat, x: unknown, y: unknown) {
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return
      const len = math.hypot(x, y)
      me.data.move = len > 1 ? [x / len, y / len] : [x, y]
    },
    start(_me, w, seat) { w.call(w.find('round'), 'start', seat) },
  },
}
```

`round.sim.ts`, the title, the clock and the score, one row for the whole scene:

```ts
// The round: `state` is title, play or over. In play the clock, `left`, runs down in seconds, and at
// nothing the round is over. `start` begins one from either of the others, with the tractor back on
// its start.
import type { Kind } from '#engine/engine.ts'
import { def } from '#plugins/loader/loader.sim.ts'

export const round: Kind = {
  before(me, dt) {
    if (me.data.state !== 'play') return
    me.data.left -= dt
    if (me.data.left <= 0) Object.assign(me.data, { left: 0, state: 'over' })
  },
  acts: {
    start(me, w) {
      if (me.data.state === 'play') return
      Object.assign(me.data, { state: 'play', score: 0, left: def(w, me.kind).seconds })
      for (const p of w.all('player')) p.data.stood = false
    },
  },
}
```

`round.client.ts`, everything written on the screen:

```ts
// The words of the round's `state`, each a line of `screens` in the definition: which panel and style,
// where on the panel its middle or its left edge stands, and what it says. A field of the row named in
// braces is filled in. `show` is called for a line on every frame the line is wanted, and the frame it
// is not, the ui takes the line away.
import type * as PIXI from 'pixi.js'
import type { Row } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import { def } from '#plugins/loader/loader.sim.ts'

type Line = { panel: string; style: string; at: [number, number]; anchor: [number, number]; text: string }

export function setup() {}

export function tick(row: Row, plugins: Plugins) {
  const { ui } = plugins
  const { Text } = ui.PIXI as typeof PIXI
  const lines: Record<string, Line> = def(plugins.wire, row.kind).screens[row.data.state]
  for (const [name, l] of Object.entries(lines)) {
    const t = ui.show(l.panel, name, () => new Text({ text: '', style: ui.style(l.style) }))
    t.anchor.set(...l.anchor)
    t.position.set(...l.at)
    t.text = l.text.replace(/\{(\w+)\}/g, (_, field) => `${Math.ceil(row.data[field])}`)
  }
}

export function remove() {}
```

`bale.sim.ts`:

```ts
// A hay bale: a box3d body. In the yard during a round it scores and bursts into straw. Scored, or pushed
// past the field's `reach`, it stands again somewhere in `out`, the least and the most x and z of its
// definition.
import type { Kind } from '#engine/engine.ts'
import { def } from '#plugins/loader/loader.sim.ts'
import { emit } from '#plugins/particle3d/particle3d.sim.ts'

export const bale: Kind = {
  before(me, _dt, w) {
    const round = w.find('round')
    if (round.data.state !== 'play') return
    const yard = w.find('yard')
    const { half } = def(w, 'yard')
    const [x, y, z] = me.data.pos
    const scored = Math.abs(x - yard.data.pos[0]) < half && Math.abs(z - yard.data.pos[2]) < half
    const lost = Math.max(Math.abs(x), Math.abs(z)) > def(w, 'field').reach
    if (!scored && !lost) return
    if (scored) {
      round.data.score += 1
      emit(w, 'straw', [x, y, z])
    }
    const { out, lift } = def(w, me.kind)
    const [[x0, z0], [x1, z1]] = out
    Object.assign(me.data, {
      pos: [x0 + w.die() * (x1 - x0), lift, z0 + w.die() * (z1 - z0)],
      rot: [0, 0, 0, 1], vel: [0, 0, 0], spin: [0, 0, 0], awake: true,
    })
  },
}
```

`yard.client.ts`, a look that draws its own mesh, for a thing no plugin draws:

```ts
// The yard: a flat square of ground, `half` metres from its middle to its edge.
import type * as THREE from 'three'
import type { Row } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import { def } from '#plugins/loader/loader.sim.ts'

let mesh: THREE.Mesh

export function setup(row: Row, plugins: Plugins) {
  const { THREE: T, scene, dress } = plugins.render3d
  const { half, colour } = def(plugins.wire, row.kind)
  mesh = new T.Mesh(new T.PlaneGeometry(half * 2, half * 2), dress(new T.MeshStandardMaterial({ color: colour, roughness: 1 })))
  mesh.rotation.x = -Math.PI / 2
  mesh.receiveShadow = true
  mesh.position.set(...(row.data.pos as [number, number, number]))
  scene.add(mesh)
}

export function tick() {}

export function remove(plugins: Plugins) {
  plugins.render3d.scene.remove(mesh)
  mesh.geometry.dispose()
}
```

`player.client.ts`:

```ts
// The seat's keys and camera. solids draws the tractor (`world.solids.kinds.player`).
import type { Row } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import type { Binds } from '#plugins/player/player.plugin.ts'

let ours = false

export function setup(row: Row, plugins: Plugins) {
  ours = row.data.mine === true
  if (!ours) return
  plugins.player.bind({
    press: { ' ': ['start'] },
    stick: [
      { keys: ['a', 'd', 'w', 's'], send: (x, y) => ['move', x, y] },
      { keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], send: (x, y) => ['move', x, y] },
    ],
  } satisfies Binds)
  plugins.chasecamera3d.follow(row.id)
}

export function tick() {}

export function remove(plugins: Plugins) {
  if (ours) plugins.player.unbind()
}
```

`assets/mygame.json`:

```json
{
  "player": { "speed": 7, "turn": 8 },
  "field": { "reach": 30 },
  "yard": { "half": 5, "colour": "#b08a5a" },
  "bale": { "out": [[-10, -13], [10, -5]], "lift": 0.6 },
  "round": {
    "seconds": 60,
    "screens": {
      "title": {
        "name": { "panel": "card", "style": "big", "at": [400, 70], "anchor": [0.5, 0.5], "text": "MYGAME" },
        "keys": { "panel": "card", "style": "small", "at": [400, 150], "anchor": [0.5, 0.5], "text": "WASD or arrows to drive" },
        "go": { "panel": "card", "style": "small", "at": [400, 200], "anchor": [0.5, 0.5], "text": "Space to start" }
      },
      "play": {
        "score": { "panel": "hud", "style": "small", "at": [0, 0], "anchor": [0, 0], "text": "Bales {score}" },
        "clock": { "panel": "hud", "style": "small", "at": [0, 40], "anchor": [0, 0], "text": "Time {left}" }
      },
      "over": {
        "name": { "panel": "card", "style": "big", "at": [400, 70], "anchor": [0.5, 0.5], "text": "TIME UP" },
        "score": { "panel": "card", "style": "small", "at": [400, 150], "anchor": [0.5, 0.5], "text": "Bales {score}" },
        "go": { "panel": "card", "style": "small", "at": [400, 200], "anchor": [0.5, 0.5], "text": "Space to play again" }
      }
    }
  }
}
```

`assets/effects.json`, one effect of two layers, bits of straw and the dust with them (every field is in
`plugins/particle3d/README.md`):

```json
{
  "cap": 600,
  "effects": {
    "straw": [
      { "n": [40, 50], "life": [0.6, 1.1], "size": [0.08, 0.18], "speed": [4, 8], "dir": [0, 1, 0], "spread": 0.9, "g": -12, "drag": 0.8, "tint": 15253596 },
      { "n": [8, 10], "life": [0.6, 1], "shape": "puff", "size": [0.8, 1.4], "speed": [1, 2.5], "dir": [0, 1, 0], "spread": 1.4, "tint": 13940119, "a0": 0.5, "a1": 0 }
    ]
  }
}
```

`assets/tractor.json`, the model. Its front is +z, and its origin is the middle of the body's box. A
part runs along `axis` from `from` to `to`; a loft's `a` is `[middle, middle, half, half]` across the
other two axes, and a prism's `at` and `r` are its middle and its two radii. The other two axes are
always in the order x, y, z: along `x` they are y then z, along `y` x then z, along `z` x then y.

```json
{
  "nodes": { "body": { "at": [0, 0, 0] } },
  "paints": {
    "red": { "colour": "#c8412f", "roughness": 0.5 },
    "dark": { "colour": "#2b2b2e", "roughness": 0.9 },
    "glass": { "colour": "#9fc3d4", "roughness": 0.2 },
    "lamp": { "colour": "#ffe9a8", "roughness": 0.4 },
    "rim": { "colour": "#e3c04a", "roughness": 0.6 }
  },
  "parts": [
    { "node": "body", "paint": "red", "loft": { "axis": "z", "from": -0.2, "to": 1.15, "a": [0, 0.05, 0.38, 0.35] } },
    { "node": "body", "paint": "red", "loft": { "axis": "z", "from": -1.1, "to": -0.2, "a": [0, 0, 0.5, 0.3] } },
    { "node": "body", "paint": "glass", "loft": { "axis": "y", "from": 0.3, "to": 1.05, "a": [0, -0.65, 0.42, 0.4] } },
    { "node": "body", "paint": "red", "loft": { "axis": "y", "from": 1.05, "to": 1.15, "a": [0, -0.65, 0.52, 0.5] } },
    { "node": "body", "paint": "dark", "prism": { "axis": "y", "from": 0.4, "to": 1, "at": [0.2, 0.6], "r": [0.06, 0.06], "sides": 8 } },
    { "node": "body", "paint": "lamp", "loft": { "axis": "z", "from": 1.15, "to": 1.2, "a": [0, 0.15, 0.3, 0.08] } },
    { "node": "body", "paint": "dark", "prism": { "axis": "x", "from": 0.5, "to": 0.8, "at": [-0.15, -0.6], "r": [0.55, 0.55], "sides": 16 } },
    { "node": "body", "paint": "dark", "prism": { "axis": "x", "from": -0.8, "to": -0.5, "at": [-0.15, -0.6], "r": [0.55, 0.55], "sides": 16 } },
    { "node": "body", "paint": "dark", "prism": { "axis": "x", "from": 0.45, "to": 0.7, "at": [-0.35, 0.75], "r": [0.35, 0.35], "sides": 14 } },
    { "node": "body", "paint": "dark", "prism": { "axis": "x", "from": -0.7, "to": -0.45, "at": [-0.35, 0.75], "r": [0.35, 0.35], "sides": 14 } },
    { "node": "body", "paint": "rim", "prism": { "axis": "x", "from": 0.8, "to": 0.83, "at": [-0.15, -0.6], "r": [0.28, 0.28], "sides": 12 } },
    { "node": "body", "paint": "rim", "prism": { "axis": "x", "from": -0.83, "to": -0.8, "at": [-0.15, -0.6], "r": [0.28, 0.28], "sides": 12 } }
  ]
}
```

`assets/bale.json`:

```json
{
  "nodes": { "body": { "at": [0, 0, 0] } },
  "paints": { "straw": { "colour": "#d9b85c", "roughness": 1 }, "twine": { "colour": "#8a5a2b", "roughness": 1 } },
  "parts": [
    { "node": "body", "paint": "straw", "loft": { "axis": "y", "from": -0.58, "to": 0.58, "a": [0, 0, 0.58, 0.58] } },
    { "node": "body", "paint": "twine", "loft": { "axis": "x", "from": -0.32, "to": -0.24, "a": [0, 0, 0.6, 0.6] } },
    { "node": "body", "paint": "twine", "loft": { "axis": "x", "from": 0.24, "to": 0.32, "a": [0, 0, 0.6, 0.6] } }
  ]
}
```

The starter's `mygame.sim.test.ts` boots the rules alone and asks for the `body` row. This takes its
place. It opens the page as `index.html` does and plays a round on it:

```ts
// mygame's page, played in node: the title is up, Space's act starts a round, driving puts a bale in the
// yard, the clock runs out, and the next round starts from nothing. An error in any look or plugin of the
// page fails this with its file and line.
import { expect, test } from 'vitest'
import { boot, type Scene } from '#engine/engine.ts'
import { accept, link, load, manager, view } from '#addons/scenemanager/scenemanager.addon.ts'
import { loopback } from '#addons/loopback/loopback.addon.ts'
import { sim } from './mygame.sim.ts'
import file from './mygame.scene.json' with { type: 'json' }

// The page binds its keys, and node has none.
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}

test('the page plays a round from the title to time up, and again', async () => {
  const truth = boot(file as Scene, sim)
  const room = (await load(truth, import.meta.url)).get('main')!
  const page = view(link(loopback(accept(manager(truth)))), file as Scene, import.meta.url, () => {})
  const run = async (steps: number) => {
    for (let i = 0; i < steps; i++) {
      page.input()
      truth.step(file.prefabs.engine.dt)
      await page.frame()
    }
  }
  const round = () => room.rows.find(r => r.kind === 'round')!.data
  // The words the ui is showing on a panel now.
  const words = (panel: string) => page.client!.plugins.ui.panel(panel).children.map((t: { text: string }) => t.text)
  await run(20)
  const { player } = page.client!.plugins
  expect(words('card')).toContain('MYGAME')

  player.start()
  await run(2)
  expect(round().state).toBe('play')
  expect(words('card')).toEqual([])
  expect(words('hud')).toContain('Bales 0')

  player.move(0, -1)
  for (let i = 0; i < 300 && round().score === 0; i++) await run(1)
  await run(2)
  expect(words('hud')).toContain('Bales 1')
  expect(page.client!.plugins.particle3d.count).toBeGreaterThan(0)

  // Driven one way for longer than it takes to reach the edge, the tractor stops there.
  player.move(1, 0)
  await run(400)
  const [x] = room.rows.find(r => r.kind === 'player')!.data.pos
  expect(x).toBeGreaterThan(29)
  expect(x).toBeLessThan(31)

  round().left = 0.01
  await run(3)
  expect(round().state).toBe('over')
  expect(words('card')).toContain('Bales 1')

  player.start()
  await run(2)
  expect(words('hud')).toContain('Bales 0')
  page.close()
})
```

`yarn vitest run games/mygame` passes. The page shows the title over a red tractor seen from behind on a
green field, three bales ahead and the yard behind them, everything with a shadow. Space starts the
clock, W drives the middle bale into the yard, and it bursts into straw and the score goes up.

As the game changes, this test changes with it: it always opens the page, reaches every state of the
round, and reads the words each one shows. A look that needs something else node has not, `window` say,
takes it from `globalThis`.

Making it into another game, work these out and do not copy them:

- A `shapes3d` box stands on its `pos`: `pos` y = the height its top is at, less its thickness. A
  `box3d` body's `pos` is its middle, and its `box` is half sizes: on ground at 0, y = half its height.
- A box's model is as big as its body: a loft's halves are the body's halves.
- What pushes is wider than what it pushes, or it slips past the corners.
- `particle3d` is listed before `render3d`, and `ui` after it. A plugin with a row, `particle3d` say, is
  in `sim`, in `prefabs` and in `actors` as well as in `plugins`.
- The `card` panel is not `modal`: a modal takes every key, so Space would never reach the game. Buttons
  need one (`building-the-hud`).
- A title or a menu that is a scene of its own, or a second level, is `scene-flow`'s. One field, `round`'s
  `state`, is enough for a game of one scene.
- The sun's shadow box is centred on the camera. `shadow.half` is at least `look.dist` plus the
  distance across what must have a shadow; `distance` is twice that, `far` four times.
- `render3d`'s and `environment3d`'s numbers are in `prefabs`. In `world` they do nothing.
- `shapes3d` is not listed in `plugins`: it has no browser half, and the page fails to load. The same
  goes for `walker`, `math`, `nav`, `cover3d`, `fight3d`, `flyer3d`, `swimmer3d`, `kinematics3d`,
  `mapgen` and `persist`.
- A rule takes `sin`, `cos`, `atan2` and `hypot` from `math`, never from `Math`.
- Asked for a number of things, count the `actors` you wrote.
- Whatever the player can drive, throw or push has an edge it stops at or comes back from: `reach` here.

With no physics, leave out `box3d` everywhere, and have `tick(me, dt, w)` write `pos` itself.

In 2D the fold is the same and smaller: delete `body.sim.ts` and `body.client.ts`; put `pos` and `move`
on the `player` prefab and `body`'s definition under `player`; `player.sim.ts` gets the `stood` lines
above and `body.sim.ts`'s `tick` and `move`; `player.client.ts` keeps its keys and gets
`body.client.ts`'s drawing; `body` leaves `main.sim.ts` and `prefabs`. `round.sim.ts`,
`round.client.ts`, the `round` definition and `world.ui` are the same in 2D, and so is the test, with
what your game does in place of the bales.

## What the folder holds

- `<game>.scene.json`, the manager: `scenes` (each scene's name to `{ file, suspend }`), `entry` (the
  scene a player enters), `port` (no two games share one), and the step, `dt`. Its `world` and
  `prefabs` are under every scene's own, so what every scene uses is written once here. Its own
  `seats` is read by nothing; each scene's counts.
- `<game>.sim.ts`: `export const sim: Sim = { scenemanager }` and nothing else.
- `main.scene.json`, the scene: `world`, `plugins`, `seats`, `prefabs`, `actors`. A scene file never
  writes `world.scenemanager`.
- `main.sim.ts`: every kind the scene makes rows of, listed in `sim`, and the scene file as `scene`.
- `start.sim.ts`: where a seat starts, one `start` actor per slot. No rule, no look.
- `player.sim.ts`, `player.client.ts`: the thing a seat plays, and its keys. `body.sim.ts` and
  `body.client.ts` are there until the fold above.
- `assets/<game>.json`: the definitions. A rule reads one with `def(w, me.kind)`, a look with
  `def(plugins.wire, row.kind)`, both from `plugins/loader/loader.sim.ts`.
- `index.html`, `client.html`, `<game>.server.ts`: the pages (below).
- `<game>.sim.test.ts`: the game booted as its page boots it.

It writes no `dev.html`, no `world.seed` and no `world.render2d`; each is added when it is needed.

## Names

A file in a game folder is named after a kind, a scene or the game. The page loads a row's look as
`<kind>.client.ts` beside it (`engine/browser.ts`): a look named anything else is never loaded, and a
file named after a plugin is loaded as the look of that plugin's row, so a `loader.client.ts` in the
folder is set up on the loader's row. A kind's rule is `<kind>.sim.ts`, which the scene's
`<scene>.sim.ts` imports. `assets/` holds the data
files and the art; `plugins/<name>/` and `addons/<name>/` hold the game's own,
laid out and named as the top-level ones are.

## Where the first numbers go

No number is written in code. Ask of each one, in order:

- It changes while the game runs: a field of its kind's prefab, `prefabs.<kind>`. An `actors` entry
  writes its own over it for the one row it makes.
- It never changes and is a kind's: its definition, in `assets/<game>.json`. Never on the row, which is
  sent to every seat every step.
- It is the whole scene's: a field of the scene file's `world`; the manager's `world` when every scene
  shares it. A rule cannot see a prefab, so what a rule needs about the field goes here or in a
  definition.
- It is a plugin's: `world.<plugin>`, or the plugin's prefab where its README says so.
- It is big, a level say: a data file of its own in `assets/`.
- It is where a seat starts: a `start` actor. Never `world.spawns` or a list in a definition.

Every file the game reads is an entry of `world.loader.assets`, its url the path from the repo's root,
`/games/<game>/assets/<file>`. Nothing else fetches a file.

A rule rolls `w.die()`, never `Math.random`. It is seeded from the scene's `world.seed`, 0 without one.

## The first thing of its own

A kind of its own that the seat sees and that starts from the scene file is, in this order (here a
coin that jumps somewhere new when the seat's thing reaches it):

1. Its prefab in the scene file, the fields that change and nothing else:
   `prefabs.coin: { "pos": [0, 0], "taken": 0 }`.
2. Its `actors` entry, the row the scene boots with, standing where the scene says:
   `{ "is": "coin", "pos": [640, 270] }`.
3. Its definition in `assets/<game>.json`: `coin: { "reach": 24, "size": 16, "colour": "#5ad1e8",
   "bounds": [[16, 16], [944, 524]] }`.
4. Its rule, `coin.sim.ts`, exporting `export const coin: Kind = { … }`, reading every fixed number
   with `def(w, me.kind)`.
5. Its look, `coin.client.ts`, exporting `setup`, `tick` and `remove`, drawing on
   `plugins.render2d.stage` with its definition's `size` and `colour` read with
   `def(plugins.wire, row.kind)`.
6. Its import and its name in `main.sim.ts`'s `sim`. A scene whose `actors` name a kind its `sim`
   does not list fails to load with `no code for kind coin`; one with no prefab for it, with `no prefab
   for coin`.
7. A `world.seed` in the scene file, when its rule rolls the die.

The seat sees it without anything more: in a scene with no `security` block and no `vision`, every
seat is sent every row, the other seats' `player` rows without their `mine`
(`addons/player/player.addon.ts`).

## Its first art, and its bake

The first texture or model a game draws comes in the way it will ship, from the start: there is no
"for now" file that is fixed at the commit. The rule is `bringing-in-art` (Where a file and its entry
go) and the check is `committing-a-game`; what a new game sets up for it is:

- **Textures from cc0-textures.com** (a ground, a wall, a floor) are named in
  `games/<game>/assets/cc0-textures.json`, `{ folder, sizes, sets: { <name>: { set, maps } } }`, each
  `set` a name in the library's list (`textures/cc0-textures.json` in `PATCHWORK_LIBRARY`), each map
  `color`, `normal` or `roughness` (the header of `scripts/cc0.ts`). `yarn bake <game>` downloads the
  set into the library once and cuts each map to `assets/<folder>/<name>-<map>-<size>.webp`, which the
  scene's catalogue names and the game commits. A set not in the library's list is swapped for one
  that is. The game never fetches a set itself: no script of its own that downloads a zip and writes
  jpgs or pngs into `assets/`, and no full-size map copied in.
- **A model a script builds** (a Blender script of the game's, in `assets/<model>/`) is run by the
  game's `assets/<game>.bake.ts`: `blender` into the bake's `scratch`, then `pack` into the glb the
  catalogue names, so the game commits the script and the packed glb, never Blender's raw export
  (`scripts/bake.ts`, its header).
- **Art a script draws from nothing** (a sprite sheet, a sound from a recipe) is that script, kept
  beside what it writes, and what it writes; it reads nothing from the library.

`yarn bake <game>` then `node .claude/skills/committing-a-game/scripts/raw.mjs games/<game>` says
there is no raw file before the game is committed the first time.

## The pages

- `index.html`: the whole game in one tab, one seat. A second tab is a second game.
- `client.html`: one seat on `<game>.server.ts`, over a socket on the manager's `port`.
- `<game>.server.ts`: the game on node.
- `dev.html`: the game's own testbed (below).

The first three are written by `gameFiles` in `scripts/new-game.ts`, and are never edited to change how
a game plays: that goes in the scene file, a data file, a rule or a plugin. The one choice is
`client.html`'s: it is written to draw the server's packets (`view`), and a game that runs its scene
ahead wraps `predict` there instead (`going-multiplayer`).

## The testbed: `dev.html`

`dev.html` is where the game is played to find something out: panels, readouts, bots, shortcuts. All of
it is `using-the-dev-page`'s. It changes the page's own copy of the scene, never a file, and nothing in
the game imports it or asks whether it is running. What it finds out is then written into the files.

## Opening and playing

`yarn dev`, from the repo's root, serves every game: `localhost:5173/games/<game>/index.html`,
`dev.html` and `client.html`. `yarn dev --port <n>` uses another port. A change to a file is there on
the next reload.

`yarn serve <game>` does the same and runs the game's server beside it, for `client.html`; one tab is
one seat. Stop it when you are done: it holds its port.

A scene has `"seats": 1`, so a second `client.html` is refused (`no seat free: 1 declared`). For a
second, raise `seats` and add `{ "is": "start", "slot": 1, "pos": [...] }`; the rest is
`input-and-seats`'. Of two tabs in one window only the front one plays.

## What goes wrong

| what you see | what it is |
|---|---|
| `no code for kind <kind>` | it is not in `sim` in `main.sim.ts` |
| `no prefab for <kind>` | it is not in the scene's `prefabs`; `start` and `box3d` need one too |
| the page fails to load after a plugin is listed | that plugin has no browser half (the fold, above) |
| `loader could not read /games/...` on node | the server was not started from the repo's root |
| a thing is not drawn, and no error | its row has neither `rot` nor `yaw`, or its `pos` is in the ground |
| a body ignores its `vel` | its `world.box3d.kinds` entry has no `"type": "dynamic"` |
| light or camera numbers change nothing | they are in `world`, and belong in `prefabs` |
| a look is never loaded | its file is not named `<kind>.client.ts` |
| the page is black | a look or a plugin threw on the first frame, and the page stopped. Run the game's test: it names the file and the line |
| the test passes, and Chrome's own `--headless --screenshot` is black | the picture is wrong, not the game. Look with `good-webviews`, which drives a real Chrome and prints the page's errors |
| `ui has not ticked yet` | `ui.show` was called in `setup`. It goes in `tick` |
| words show for a frame and go, or never show, and no error | `ui.show` was called once. It is called again on every frame the words are wanted |
| `particle3d is listed after render3d` | it goes before `render3d` in `plugins` |
| an effect shows some of the times it is thrown, and no error | `world.particle3d` has no `hold`, so a frame that takes two steps misses it |
| `Cannot read properties of undefined` from `render3d.camera` in `setup` | the camera is made on the first tick. Read it in `tick` |
