# How a stronghold solver tells motion3d what a body can do

A stronghold solver (`~/patchwork-library/stronghold`) places kit items. A kit item can carry a **space**: a shape,
the activities a body can do inside it, and the points its hands, feet or hips are held to. When a solver places that
item, a body in the game can hang, climb, sit or swing there.

The solver places the item as it places a chair. The activities are in the item's own file.

## The path, with demo_motion3d's bar

**1. The kit item names its activities.** `pro-ng/kit/demo_motion3d/barzone.spaces.json`:

```json
{ "barzone": {
  "shape": { "box": { "size": [4, 2.69, 1.4] } },
  "activities": ["bar"],
  "points": { "Bar": { "line": { "from": [-2, 2.295, 0.263], "to": [2, 2.295, 0.263] } } }
} }
```

The item's `barzone.py`, beside it, offers the space as it builds:

```python
ob['walk_shape'] = False
spaces.append({'space': 'barzone'})
```

**2. A leaf names the kit item**, so a solver can place it. `stronghold/leafs/demo_motion3d/barzone.leaf.json`:

```json
{ "kit": "demo_motion3d/barzone" }
```

**3. The solver places it.** Its spot is a line of the solver's `rules.mjs`, in the game's axes, `[x, up, z]`:

```js
{ key: 'demo_motion3d/barzone', name: 'barzone', at: [-7, 0, 17.7] },
```

and `demo_motion3d.mjs` returns it in `placed`, in the solver's axes (x east, y north, y being the game's -z), `s`
being `size('demo_motion3d/barzone')`:

```js
{ kind: item.key, config: { name: item.name, x: r4(x + s.x0), y: r4(-z + s.y0), elevation: up, width: s.width, depth: s.depth } }
```

**4. The bake writes where it stands.** `yarn bake demo_motion3d solved` writes every space of the place into
`assets/solved/demo_motion3d.art.spaces.json`, the kit item's own words with the solver's position added:

```json
"barzone": { "kind": "demo_motion3d/barzone", "space": "barzone", "shape": { "box": { "size": [4, 2.69, 1.4] } },
  "activities": ["bar"], "points": { "Bar": { "line": { "from": [-2, 2.295, 0.263], "to": [2, 2.295, 0.263] } } },
  "pos": [-7, 0, 17.7], "yaw": 0 }
```

**5. world3d hands them to motion3d.** The scene names the place, `"world3d": { "place": "demo_motion3d.art" }`, and
world3d adds itself to motion3d's `spaces` and `faces` mods.

**6. The character's motion3d file says what `bar` is.** `assets/xbot.motion3d.json` has an activity of that name, with
its motions and clips: E jumps up, the hands are held on the line, the stick moves along it, E drops.

## A space's keys

| Key | Holds |
|---|---|
| `shape` | where the activities are offered |
| `activities` | the names of activities in the character's motion3d file |
| `points` | what the body is held to, each a `point`, `line`, `spline` or `plane` |
| `priority` | which space wins where two hold the body |
| `data` | anything a motion reads: `motion3d.autoChange`, the jump pad's `launch.velocity` |

`shape` and `points` are measured from the item's zero, x across, y up, z along. The bake adds the item's place and
turn, so one item works at every spot a solver puts it.

## The zone and the thing it is for

The bar that is seen and the zone that offers it are two kit items. The bar stands at `[-7, 2.36, 18]` and the zone at
`[-7, 0, 17.7]`. The zone's line is where the wrists go, 2.295 m up and at z 17.963, just under the bar and in front of
its middle, so the hands close on it.

A solver that puts something else there (a pipe, a crane's beam) places `demo_motion3d/barzone` at the same offset from
it: 0.3 m in front, its foot 2.36 m below. The clips fix that height, so the pipe is hung to suit the zone.

An item offers one space at most.

## Walls and crates need no zone

world3d also hands motion3d the upright sides of the place's solid boxes. An activity with a `solid` entry in the
character's motion3d file is offered by any side of the right height. The X Bot has two, both played by running at the
box:

| Activity | The box's top, over the feet |
|---|---|
| `vaultover` | 0.7 to 0.9 m |
| `climbup` | 2.25 to 2.5 m |

A solver that places a crate 0.8 m high has placed a vault.

## What starts an activity

- **A key.** The motion has `press`: E at the bar, the rope, the chair.
- **Being there.** The space's `data` has `"motion3d": { "autoChange": true }`, and its motions have no `press`: the
  cold room, the crawl, the cave's torch.
- **Arriving.** The motion has `"arrive": true` in the character's motion3d file, and begins on the step the body comes
  into the space: the jump pad.

## The kit items that carry a space

All are `demo_motion3d/<item>`.

| Item | Activity | Held to | Starts by |
|---|---|---|---|
| `ledgezone` | `ledge` | line `Lip` | E |
| `barzone` | `bar` | line `Bar` | E |
| `hallzone` | `ceiling` | plane `Ceiling` | E |
| `ropezone` | `rope` | line `Rope` | E |
| `swingzone` | `swing` | point `Start` | E |
| `climbzone`, `tiltzone` | `climb` | plane `Face` | E |
| `runzone` | `wallrun` | plane `Wall` | E |
| `vaultzone` | `vault` | point `Vault` | E |
| `edgezone` | `edge` | line `Edge` | E |
| `beamzone` | `beam` | line `Beam` | E |
| `stairzone` | `stairs` | line `Flight` | E |
| `pool` | `pool` | plane `Float`, line `Lip` | E |
| `chairzone` | `chair` | point `Seat` | E |
| `deskzone` | `desk` | point `Seat` | E |
| `bedzone` | `bed` | point `Bed` | E |
| `partyzone` | `party` | the ground | E |
| `sadzone` | `sad` | the ground | E |
| `pad` | `jumppad` | the ground | arriving |
| `coldroom` | `cold` | the ground | standing still in it |
| `crawlcube` | `crawl` | the ground | being there |
| `cave` | `light_torch` | the upper half only | being there |

## Where each part is written up

- A space in a kit item: `~/patchwork-library/pro-ng/KIT.md`, "Spaces".
- Writing a solver: `~/patchwork-library/stronghold/SOLVERS.md`.
- The place in the game: `plugins/world3d/README.md`, "Spaces".
- Activities, motions and sidecars: `README.md` beside this file.
