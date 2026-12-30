# flight3d

Fixed-wing flight: an aeroplane as forces and moments, a linearised stability-derivative airframe
with a stalling lift polar, thrust that falls with altitude and propeller speed, engine torque and
gyroscopic precession, control surfaces that slew at their rates, takeoff, landing and crashes, and a swept check so a fast
plane never passes through a ridge. The page draws each plane's model with its ailerons, elevator,
rudder, airbrakes, gear and propeller moving as flown. It draws the instruments to fly by too: a nav
ball, with one line in the scene (Nav ball, below), and a head-up display (Instruments, below).

It flies helicopters too (`flight3d.heli.ts`): a single main rotor and a tail rotor, each a blade-element
momentum disc, with the rotor's own speed driven by a governed turboshaft through a freewheel, so an
engine cut autorotates; the disc flapping back with speed and lagging the stick; ground effect; the
vortex ring in a steep powered descent; blades that stall when the rotor runs down; a fin and an
elevator; skids; and a stability aid that holds attitude and heading, which a player switches off.

And it flies rockets (`flight3d.rocket.ts`): one stands on its tail, is launched, goes up on its throttle, and flies the way it
points (Rockets, below).

## Why use it

Use flight3d for a flight game: a dogfight, a biplane, a jet, a bush plane, a racing plane, a
flight school. A plane is designed from a sheet of what was bought (thrust, wing area, span,
derivatives), and its mass is priced from its parts, so a designer trades power, wing and structure
against each other. It holds no library and no memory between steps: everything a plane is doing is
on its row, so the server, a predicting page and a replay fly the identical plane.

## How it works

**Server half (`flight3d.sim.ts`).** A plane is one row (of kind `flight3d`, or of the kinds
`world.flight3d.kinds` lists, such as a seat's own `player`). It carries `type`, `pos`, `rot` (body
to world quaternion), `vel`, `spin`, the surfaces `aileron`, `elevator`, `rudder`, the stick
`pitch`, `roll`, `yaw` (−1 to 1), `throttle` and `throttling`, `airbrake`, `gear` and
`gearDown` (the gear, only drawn) and `crashed`. A rule writes `type`, the
stick, `throttling`, `airbrake` and `gearDown`, and a VTOL plane's `angling`; flight3d writes the rest.

Each step: the surfaces slew toward the stick; the lever moves; the air's and engine's forces and
moments are worked out (`aero`); the angular velocity then the
attitude, and the velocity then the position, are stepped semi-implicitly (a circling turn does not
spiral out); and the path flown is checked against the ground every `sweep` metres.

- The aerodynamics are written in the aviation frame (x forward, y right, z down, rates p, q, r),
  so every derivative keeps a textbook's sign: roll `clDeltaA`, `clP`; pitch `cm0`, `cmAlpha`, `cmQ`,
  `cmDeltaE`; yaw `cnBeta`, `cnR`, `cnDeltaR`; lift `clAlpha` to `alphaStall` and past it
  `clPostStall`, blended over `stallBlend`; drag `cd0`, `oswald`, `cdFlatPlate`, `brakeCd`.
- A weight hung below the wing, `pendulum` metres (a wingsuit's person), rolls a banked
  plane back level by its weight times `pendulum` times the sine of the bank. Left out, it is 0.
- Thrust is `maxThrust` times the lever, falling with the air's density (`e^(−y/scaleHeight)`), and a
  propeller's also falls as `propSpeed`/speed above `propSpeed`. `engineTorque` rolls the airframe
  against the prop, and the spinning engine's angular momentum precesses the nose when it turns.
- The gear is only drawn: it travels toward `gearDown` over the plane's `gear.retract` seconds. A plane on the ground
  has it down.
- A plane that meets the ground too hard crashes there; any slower and it lands (Takeoff and landing, below).

A helicopter is a row whose `type` is in `world.flight3d.helicopters`; `step` flies it with
`stepHeli`. It carries a plane's fields (the stick is the cyclic and the pedals, `throttling` moves the
collective) and its own: `collective`, `rotor` (rad/s), `flapFore` and `flapSide` (the disc's tilt),
`engine`, `spool`, `aid`, `heading`, `trimFore`, `trimSide`. A rule writes `engine` and `aid`.
`readyHeli(p, f, collective)` sets one ready to fly. Its entry is `{ rotor, tail, engine, body, fin,
elevator, aid, look }`, and its mass is priced from `body.structureMass`, the engine's power over
`materials.powerDensity` and the blades' area times `materials.bladeDensity`; `flight3d.heli.ts`'s
header gives every field. Helpers: `rotors(p, f, h, ground?)` (the step's forces, the rotors' thrust,
torque and power, for a HUD), `heliOf`, `isHelicopter`, `levelPower`, `hoverPower`, `heliTopSpeed`,
`hoverCeiling`, `powerAt`, `attitude`.

Helpers: `windAngles(p, air)` (`{ aoa, slip, speed }` for a HUD), `aero`, `step(p, f, dt, ground?, rise?)`
(for a kind that flies its own row), `price`, `massOf`, `topSpeed`, `stallSpeed`, `thrustOf`,
`densityAt`, `fromHeading`, `fromAttitude`, `noseOf`, `rotate`, `unrotate`, `groundOf`, `riseAt`.

**Browser half (`flight3d.plugin.ts`).** Every plane row is drawn from the loader model its
`look.model` names, in flight3d's body frame (+X the right wing, +Y up, −Z the nose), with a node for
each moving part on its hinge, found by name: `aileron_left…`, `aileron_right…`, `elevator`,
`rudder`, `airbrake…`, `gear_<n>`, `prop`. Each frame every part is turned
by the angle on the row; the propeller turns `look.spin` rad/s at full throttle. A helicopter's model has `disc`
(the main rotor's head, tilted by `flapFore` and `flapSide`), `rotor` under it (turned at the row's
`rotor`) and `tail_rotor` (at `rotor` times the tail rotor's `ratio`).

**Hover (`flight3d.hover.ts`).** A plane whose entry has a `hover` has two modes and a button between them, for a man
with a jetpack. In hover he stands upright in the air, goes gently where the stick asks, stops when it is let go, and
stands on the ground when he comes down to it. In original mode he is flown exactly as any plane is. `switchMode(p, f)`
is the button: out of hover the lever goes full and he is pushed up to flying speed; into hover he is slowed and brought
upright from whatever he was doing. The two are mixed through the switch, so nothing jumps.

- `hover` on the plane: `ahead`, `back`, `side`, `climb`, `sink` (m/s at full stick), `answer` (1/s), `brake` (m/s², the
  most it pushes), `turn` (rad/s), `righting` (rad/s), `lean` (rad), `lever` and `leverUp` (0 to 1), `stand` (m, his
  middle over his feet), `land` (m/s, the fastest sink he lands from), `into` (s, the way in), and `launch: { seconds,
  speed, pitch, push }`, the way out.
- The stick in hover: `pitch` forward and back, `roll` turns, `yaw` slides left and right, `throttling` up and down.
- On the row: `hovering`, the mode; `hover`, 0 to 1, how far into it he is; `heading`, the way he faces.
- `readyHover(p, f, heading)` starts him hovering. `hoverShare(p)` is how much of him hover flies, for a camera to go over
  with him; `sightOf(p)` the attitude he looks along, for a HUD; `hoverPush` what hover pushes him by; `hoverOf(f, type)`
  a plane's hover.

## Using it

A plane from the library's pro-ng kit is brought in by name: its flight sheet, beside it in the library, holds
everything it flies by. `KIT-PLANES.md` says where everything about a plane is kept, and the three steps to fly it.

1. List `flight3d` after `loader` and before `render3d` in `plugins`.
2. Give `world.flight3d`: `gravity`, `air: { density, scaleHeight, calm }`, `materials:
   { engineDensity, wingDensity, structureDrag }`, `planes: { <name>: { airframe, gear: { retract, stand, sit }, look, engines, tips } }`,
   `overspeed`, `sweep`, `landing`, `mods: { ground }`, and `kinds` if the planes are rows of another kind;
   and `helicopters` for any helicopters, with `materials.powerDensity` and `bladeDensity`.
3. Spawn a row with `type` and a starting `pos`, `rot`, and have the seat's input write the stick,
   `throttling`, `airbrake` and `gearDown`.
4. Model each plane in Blender in the body frame with its moving parts as named, hinged nodes, and
   catalogue the glb as a loader `model`.

## Takeoff and landing

How hard a plane comes into the ground is all that decides it: faster than `hard` it crashes, and otherwise it stays on
the ground. There, the throttle held down brakes it to a stop, and the throttle pushed up rolls it along until it is
fast enough for its wing to lift it off. A scene asks for it with:

```json
"flight3d": { "landing": { "hard": 20, "brake": 12, "settle": 1 } }
```

- `hard`: m/s, the fastest the plane and the ground may close and the plane still land.
- `brake`: m/s², how hard the throttle held down brakes it on the ground.
- `settle`: rad/s, how fast its wings and nose come level on the ground.

and each plane that lands says how it stands, on its `gear` beside `retract`: `stand`, metres from its middle down to the
ground on its wheels, and `sit`, radians nose up it sits parked (0 but for a plane that sits on its tail). flight's bake
writes both (`KIT-PLANES.md`). With no `landing`, or no `stand`, a plane crashes on any touch of the ground.
`flight3d.landing.ts` is all of it. Try it in `/games/flight/dev.html?scene=damage`.

## Parachute

A parachute pitches, yaws and rolls right round on the stick, like any plane, and turns about its canopy: in a roll the canopy
stays on its path and the person swings round it. Its weight acts in the canopy, so it does not roll it upright. Let go of
the stick and it keeps its bank.

A plane is a parachute when `flight3d.parachutes.json` has the model it is drawn from (its `look.model`). Its entry there is:

- `pivot`: metres from the person's middle, its `pos`, up to the middle of the canopy.
- `airframe`: the numbers it flies by, in place of the same numbers in the scene. The scene's `airframe` gives the rest.

`vel` on its row is how the canopy moves. Try it in `/games/flight/dev.html?scene=parachute`.

## VTOL

Any plane takes off and lands straight up and down on its engine with one switch on its entry in the scene:

```json
"planes": { "fa18c": { "airframe": { ... }, "vtol": true } }
```

Its engine then has an angle, 0 to 90 degrees. At 0 it pushes the plane along its nose, as every plane's does. At 90 it points down
and pushes the plane straight up, and it holds any angle between. A rule writes `angling` on the plane's row, −1 to 1, which way the
engine is being turned (+ is down); flight3d keeps the `angle`, and the nav ball shows it (`ENG 75°`).

It is the same plane at every angle, with the same weight, wing, drag and momentum. Only the way its engine pushes changes. At 90
degrees, throttle up and it rises over the same spot. Bring the angle down and it gathers speed forward until its wing carries it,
and at 0 it flies as it does without the switch.

While the engine is turned down a flight computer turns the plane, since there is little air over its surfaces to do it. Let the stick go and
the plane is level; push it and the plane tips that way, so its engine pushes it that way. The computer never works the lever, brakes the
plane or holds its height: what speed it has it keeps, and the throttle is the engine's push. It is not the autopilot (below).

Its numbers are the scene's, one set for all its VTOL planes:

```json
"flight3d": { "vtol": { "turn": 30, "lean": 25, "yaw": 45, "righting": 3, "lift": 1.3 } }
```

- `turn`: degrees a second the engine turns.
- `lean`: degrees full stick tips the plane.
- `yaw`: degrees a second full rudder turns it.
- `righting`: 1/s, how quickly it comes to the attitude asked.
- `lift`: the least a full lever pushes at 90 degrees, times the plane's weight, so a plane whose engine is weaker than its weight
  goes up too.

`flight3d.vtol.ts` is the flight computer, and `aero` points the push. Try it on the Hornet, or on the V-22, whose
nacelles tilt to the engine's angle, in `/games/flight/dev.html?scene=damage`.

## Rockets

A rocket stands on the ground on its tail until a rule launches it. From then on its engines push it along its nose by the throttle,
and it leaves the ground once that is more than its weight. The stick turns it, and let go, it holds where it points and flies that
way. It has no fuel, stages, fins or engines that turn.

A row is a rocket when its `type` is in the scene's `rockets`:

```json
"flight3d": {
  "landing": { "hard": 20, "brake": 12, "settle": 1 },
  "rockets": { "saturn_v": {
    "mass": 2970000, "thrust": 58300000, "throttleRate": 0.5, "radius": 5.05, "cd": 0.4,
    "turn": 25, "roll": 40, "answer": 3, "grip": 1, "stand": 30, "tip": 80.7,
    "look": { "model": "saturn_v" },
    "engines": [{ "name": "engine 1", "side": 0, "rear": [[0, 0, 30]] }]
  } }
}
```

- Its row is a plane's, with `ignited`, whether it has been launched. `launch(p)` launches it; a rule writes the stick and `throttling`.
- It starts standing: its nose straight up (`fromAttitude(heading, Math.PI / 2)`) and its `pos` `stand` metres over the ground.
- Coming into the ground faster than `landing.hard` it crashes. Any slower and it stands there. A scene with rockets has a `landing`.
- Its exhaust is its engine type's, `rocket`, as every engine's is (Effects, below). Its `look.model` is given that type in
  `flight3d.engines.json`.
- The instruments' `readouts` read it by the set of lines `rocket`, and the nav ball reads it as any aircraft.

`flight3d.rocket.ts`'s header gives every field. The Saturn V's size and engines are the library model's, its mass the real one's, and its
thrust is set for play, twice its weight. Try it in `/games/flight/dev.html?scene=rocket_launch`.

## Bombs, rockets and missiles

A plane drops a bomb, or fires a rocket or a missile, with one call, `release(w, plane, 'bomb')` (`flight3d.weapon.ts`). It is a row of its
own from then on. A bomb and a rocket never steer, but along a route (Routes, below). A missile goes after the plane its radar or its heat seeker finds (Heat seekers, below). A flare and a chaff are weapons too (Flares and chaff, below). A missile hurts what it hits (What a missile hits, below); a bomb and a rocket hurt nothing.

```json
"flight3d": { "weapons": { "hold": 1, "kinds": ["weapon"], "breaks": 4, "ground": ["sam_site"], "types": {
  "rocket": {
    "item": "rocket", "from": [3, -1, 0], "tail": [0, 0, 0.7],
    "flight": { "speed": 900, "boost": 1, "slow": 0.2, "turn": 0, "life": 6 }
  }
} } }
```

- A bomb leaves with the plane's motion and falls. It explodes where it hits the ground.
- A rocket flies straight the way the plane points while its motor burns, then coasts and falls. It explodes where it hits the ground,
  or bursts in the air at the end of its `life`.
- A missile flies as a rocket does, and turns toward the plane its radar sees. It bursts in the air when it is `near` that plane.
- `flight` is its flight sheet, the library's `<item>_flown`: `speed`, m/s, what its motor takes it to; `boost`, the seconds it
  burns; `slow`, the share of its speed it loses each second while it coasts; `life`, the seconds it flies; `turn`, the most a missile turns, degrees a second.
- `item` is the item of item3d's it is drawn from, `from` where it leaves the plane and `tail` where its flame comes out, metres in
  the body frame. `hold` is the seconds its row stays after it bursts.

The game's kind is one line, `export { weapon } from '#plugins/flight3d/flight3d.weapon.ts'`, with a prefab
`"weapon": { "type": "bomb", "pos": [0, 0, 0], "rot": [0, 0, 0, 1], "vel": [0, 0, 0], "age": 0, "burst": "", "target": null, "by": null, "radar": null, "seeker": null, "rwr": null, "route": [] }`. flight3d draws it and plays
its motor and its explosions; the scene lists item3d and particle3d, with flight3d among particle3d's `sources`. Try it in
`/games/flight/dev.html?scene=hills`: `b` drops a bomb, `v` fires a rocket, `h` fires a missile, `k` a heat missile, `j` an
anti-radar missile and `l` a cruise missile, `u` drops a flare, `i` drops chaff and `o` switches the jammer.

## What a missile hits

There is no health.

- **A plane** a missile reaches loses `breaks` of its systems, picked at random from the scene's `parts` and its own engines. They go in
  its row's `broken`, and it flies without them (Parts lost, below).
- **A ground unit** is a row of a kind `ground` lists. A missile that bursts within its own `blast` metres of the unit's `pos` calls the
  unit's act `hit`, and the game says what that does. A missile with no `blast` hits none.

## Radar

Everything that has a radar has the same one, a beam that sweeps (`flight3d.radar.ts`): a plane, a missile, or a radar standing on
its own. It knows where a thing is only when its beam touches it, in the air and with no hill in the way: a plane, or a weapon let go. What makes one radar
different from another is its numbers, all in one list in the scene:

```json
"flight3d": { "radars": {
  "hornet":  { "covers": 120, "sweep": "scan", "seconds": 1,   "cone": 10, "rows": 3, "sight": 10, "reach": 20000, "notch": 40, "kind": "air" },
  "missile": { "covers": 40,  "sweep": "scan", "seconds": 0.2, "cone": 13, "rows": 3, "sight": 10, "reach": 10000, "notch": 30, "kind": "missile" },
  "ring_battery": { "covers": 360, "sweep": "spin", "seconds": 1, "cone": 20, "rows": 3, "sight": 10, "reach": 8000, "notch": 30, "kind": "ground" }
} }
```

- `covers` is how many degrees the beam goes across, and `cone` times `rows` how many it goes up and down.
- `sweep` is `scan`, from side to side, or `spin`, round and round.
- `seconds` is how long one pass takes. It looks at the same place again after `rows` passes.
- `reach` is how far it sees a thing of size 1 (Size on radar, below), metres, `null` for no limit. `sight` is the metres between two checks for a hill.
- `notch` is m/s. A thing whose own speed along the line to the radar is under it is not seen (The notch, below).
- `kind` is what a receiver that hears it says it is: `air`, `ground` or `missile`.

One that sees every way at once, five times a second, with no limit: `{ "covers": 360, "sweep": "spin", "seconds": 0.0667, "cone": 60,
"rows": 3, "sight": 10, "reach": null, "notch": 0, "kind": "missile" }`.

Any row carries one in its field `radar`, `{ "type": "hornet", "on": true, "age": 0, "hits": [] }`, and its rule runs it each step with
`runIn(w, row, dt)`. `live(f, radar)` is what it has now, and `lockOn(f, radar, id)` is what a missile is let go with to go
after one of them. With `on` false it sends no beam: it sees nothing, and nothing hears it.

**The notch.** A radar tells a plane from the land behind it by how fast it comes or goes. A plane that turns to fly across the beam
has no speed along it, and the radar loses it for as long as it does. Its receiver hears the beam all the same. A missile's radar is
lost the same way.

**One touch, two results.** When a beam touches a thing, that one step decides whether the echo came back, and the radar sees the thing,
and whether the beam got there, and the thing hears the radar. A radar is heard farther off than it sees.

**Size on radar.** Each thing that flies has a radar cross-section, in `flight3d.rcs.json`, by the item it is drawn from. The Hornet is 1. A
radar sees a thing at its `reach` times the fourth root of that: 100 is seen a little over 3 times as far, 0.1 a little over half as far. It
changes only what a radar sees, never what the thing hears. The numbers are set for play.

That size is times the file's `aspect`, by the side of itself the thing shows the radar: `{ "nose": 0.5, "side": 2, "tail": 1 }`, and
the straight line between two of them at an angle between. So a plane that flies across a beam to be lost in the notch shows it its
biggest side.

**What hears a radar.** A plane's RWR, its radar warning receiver, and an anti-radar missile's nose are one thing with different numbers:

```json
"flight3d": { "receivers": {
  "rwr":       { "hears": 2, "off": 7, "depth": 0.3, "keep": { "ground": 8, "air": 2, "missile": 3, "jammer": 2 }, "forget": 20 },
  "antiradar": { "hears": 2, "off": 7, "depth": 0.3, "keep": { "ground": 8, "air": 2, "missile": 3, "jammer": 2 }, "forget": null }
} }
```

- Each pass of a beam that touches it gives it one guess at where that radar is. It is never given the true place. It always knows which
  radar a guess is of, so each has a list of its own.
- What it believes is the middle of its guesses, a strong one counting for more. It always believes some place, heard this moment or not.
- `hears` is how far it hears a radar, times that radar's `reach`.
- `off` is the most a guess is off to the side, degrees, and `depth` the most it is too near or too far, a share of the distance, both at the
  edge of hearing. Halfway there they are half as much.
- `keep` is how many guesses it keeps of a radar, by the radar's `kind`, and of a jammer, `jammer`. Keep few for what moves.
- `forget` is the seconds after it last heard a radar that it lets it go, `null` for never.

Any row carries one in its field `rwr`, `{ "type": "rwr", "heard": [] }`, and its rule calls `hear(row.data.rwr, f, dt)` each step. The radars
write the rest. The scene needs a `seed`, which the guesses are rolled from.

**On a missile.** A weapon with a `radar`, the name of one in the list, is a missile, and `near` is how close to its target it bursts, metres.
`gate` is metres too: of everything its radar has within that far of its target, it goes after the biggest.
Fly out of its beam, or behind a hill, and it loses the plane and flies on straight. If its beam touches that plane again, it goes after it
again. Its target may be another weapon, and then both burst when it gets there.

- `release(w, row, type, { lock })` lets it go from a plane's row, locked to what that plane's radar has. It turns there, and then its own radar
  has to find it.
- With no lock it goes after the first thing its beam sees, never the plane that let it go nor anything else that plane let go.
- `fire(w, row, type, pos, lock)` fires one from the ground.

**An anti-radar missile.** A weapon with an `rwr`, the name of a receiver, in place of a `radar`. It sends nothing out. `release(w, row, type,
{ heard })` lets it go with everything the plane's receiver has heard of one radar, and it flies to the place it believes that radar is,
which moves as it hears more. It bursts there, `near` metres off, or where it meets the ground.

**On its own.** An actor puts a radar anywhere:

```json
{ "is": "radar_set", "name": "ring_battery", "pos": [-1400, 0, -11100], "over": 8, "radar": { "type": "ring_battery", "on": true, "age": 0, "hits": [] } }
```

- The game's kind is one line, `export { radarSet as radar_set } from '#plugins/flight3d/flight3d.radar.ts'`, with a prefab
  `"radar_set": { "name": "", "pos": [0, 0, 0], "rot": [0, 0, 0, 1], "over": null, "radar": { "type": "ring_battery", "on": true, "age": 0, "hits": [] } }`.
- `over` is how many metres it stands over the land. Left at null, it is at its `pos` exactly, in the air if that is where that is.
- Its act `power` switches its beam off and on: `w.call(row, 'power', -1, false)`. `games/flight`'s missile site switches its radar
  off while an anti-radar missile closes on it.

## Heat seekers

A heat seeker is a radar's beam that sends nothing out, so no receiver hears it. It sees a thing by its heat. Its numbers are in one
list in the scene, and a weapon names one as its `seeker`, in place of a `radar`:

```json
"flight3d": {
  "seekers": { "sidewinder": { "covers": 40, "sweep": "scan", "seconds": 0.2, "cone": 13, "rows": 3, "sight": 10, "reach": 6000,
                               "sees": { "nose": 0.1, "side": 0.5, "tail": 1 } } },
  "weapons": { "types": { "sidewinder": { "item": "missile", "from": [3, -1, 0], "tail": [0, 0, 1.8],
    "flight": { "speed": 1200, "boost": 3, "slow": 0.15, "turn": 40, "life": 15 }, "seeker": "sidewinder", "near": 25 } } }
}
```

- `reach` is how far it sees a thing of heat 1, metres. It sees a thing at `reach` times the square root of its heat.
- `sees` is the share of a thing's heat it gets from the thing's nose, its side and its tail.
- A plane's heat is its engine's at its throttle, in `flight3d.heat.json`, by its engine type (`flight3d.engines.json`): a list of
  stops, `[throttle, heat]`. An afterburner's jumps past 0.6. A plane that has lost engines has that share less.
- A weapon's heat is its own `heat`, or its item's in that file's `items`.
- A heat missile takes no lock. Each step it goes after whatever looks hottest to it: heat over the square of the distance.

So a plane in afterburner is seen from much farther than one throttled back, and one that turns its nose to the missile may be lost.

## Flares and chaff

Both are weapons with no body, let go with `release` as a bomb is:

```json
"flare": { "item": null, "size": 0.01, "heat": 12, "burns": "flight3d/flare", "from": [0, -1, 6], "tail": [0, 0, 0],
           "flight": { "speed": 0, "boost": 0, "slow": 0.7, "turn": 0, "life": 4 } },
"chaff": { "item": null, "size": 20, "heat": 0, "burns": "flight3d/chaff", "from": [0, -1, 6], "tail": [0, 0, 0],
           "flight": { "speed": 0, "boost": 0, "slow": 0.3, "turn": 0, "life": 6 } }
```

- `item: null` is a weapon with no body. Nothing is drawn of it but what it `burns`, an effect it throws all its life, and its
  burst is not played. It gives its own `size`, on radar, and `heat`.
- A flare is hotter than the plane, so a heat missile that has both in its beam goes after the flare.
- Chaff is bigger on radar than the plane, so a radar missile whose `gate` holds both goes after the chaff. Chaff slows, and under
  the radar's `notch` it is seen no more.

## Jammers

```json
"flight3d": { "jammers": { "pod": { "cuts": 0.4, "shields": 1500, "heard": 60000, "every": 1, "sight": 10 } } }
```

A row carries one in its field `jammer`, `{ "type": "pod", "on": false, "age": 0 }`, and its rule calls `jamIn(w, row, dt)` each
step. While it is on:

- Every radar sees the thing that carries it, and every thing within `shields` metres of that, at `cuts` of its reach. Nearer than
  that, the radar sees them as it does any other.
- Every receiver within `heard` metres, with no land between, checked every `sight` metres, has a guess at where it is each `every`
  seconds, of the kind `jammer`. An anti-radar missile flies to one as it does to a radar.

## Routes

A weapon is let go to fly through points first: `release(w, row, type, { route: [[x, y, z], ...] })`.

- It turns to the first point, as far as its `turn` lets it. A point it comes within `arrive` metres of, a number of its type, is
  taken off its row's `route`.
- While it has a point left, what is in its nose is off. It sees nothing, and no receiver hears it. After the last, its radar, its
  seeker or its receiver comes on. A radar missile let go with a lock too goes after that thing and no other.
- One with nothing in its nose flies into its last point and bursts within `near` of it: a cruise missile.

A plane flies a route by its autopilot (Autopilot, below).

## Autopilot

A plane flies itself to an altitude, a heading and a speed, any one, two or all three. A rule writes them on the plane's row:

```json
"autopilot": { "altitude": 4000, "heading": 120, "speed": 300 }
```

It flies a route too, a list of points: `"autopilot": { "speed": 300, "route": [[0, 900, -6000], [5000, 900, -9000]] }`. Each step
its heading is the way to the first point and its altitude that point's height. A point it comes within `arrive` metres of, over the
ground, is taken off. With the last gone it holds the heading and the altitude it had.

Metres, degrees clockwise from north, and m/s, as the instruments show them. A speed works the lever, an altitude the pitch, and a
heading the roll and the pull its turn takes. One left out is left alone, to the pilot. Taken off the row, the plane is on its stick
and lever again.

Its envelope is on the plane's entry in the scene:

```json
"planes": { "f16": { "airframe": { ... }, "autopilot": { "pitch": 50, "roll": 30, "throttle": 100, "g": 4, "arrive": 300 } } }
```

- `pitch`, `roll`, `throttle`: the most of each input it uses, % of full. `pitch` is also the most of straight up or down it climbs or
  dives at.
- `g`: the G limit. It pulls until the plane is there, and backs off. Write 10 for 10 G, 30 for 30 G.
- `arrive`: metres, how near a point of a route it comes before it goes on to the next. Only a plane flown on a route needs it.

Helicopters have no autopilot.

## How many planes at once

On an Apple M1, about 33 planes drawn on the page at once is the most the CPU does inside a 60th of a second (16.67 ms).
Measured 2026-12-24 in `games/flight`'s fleet testbed: Hornets at 3000 m, each flown straight by the autopilot at 250 m/s, with
their engine effects, the instruments and the nav ball on. The truth and the page were in one tab, at 1280 by 720.

| Planes | CPU, ms a frame |
|---|---|
| 5 | 4.6 |
| 10 | 6.7 |
| 20 | 9.7 |
| 30 | 14.6 |
| 33 | 14.6 and 16.7, two runs |
| 35 | 16.6 and 17.2, two runs |
| 40 | 19.2 |

- **Drawing costs the most.** Of the 14.6 ms at 33 planes, particle3d took 4.5, render3d 3.6, the planes' rule (flight3d's `step`
  and autopilot) 2.1 and the planes' look 1.9.
- **Flying is cheap.** The scene's rules alone on node, nothing drawn, took 0.36 ms a step for 30 planes, 1.6 for 200, 3.5 for 400
  and 7.8 for 800.
- **The frame rate fell first.** It was 40 a second at 5 planes and 12 to 21 at 30 to 35, with CPU time to spare. The GPU was not
  profiled. A frame that slow runs several steps, so its CPU time holds more than one step's flying.
- Blender was using a whole core while these were measured.

To run it again, `yarn dev`, then `/games/flight/dev.html?scene=fleet&planes=40` with any number, or:

```
node .claude/skills/benchmarking-a-game/scene-profile.mjs <server base url> flight "fleet?planes=40" 4
```

## Effects

flight3d throws effects from every plane's wing tips and engines. A scene switches it on with:

```json
"particle3d": { "effects": "effects", "mods": { "sources": ["flight3d"] }, "attach": [{ "on": "tip", "effect": "flight3d/vapour" }] },
"flight3d": { "sources": ["flight3d"] }
```

and lists `/plugins/flight3d/flight3d.effects.json` under `files` in its effects file. `world.flight3d.sources` is the
kinds whose rows are planes.

- `tip`: each of the plane's `tips` (`world.flight3d.planes.<plane>.tips`, `[]` for none).
- `engine`: each point of each engine's `rear`. An engine with a `hinge`, the point its nacelle tilts about, has it turned there with
  the engine's angle (VTOL, above); its `rear` is where that is with the nacelle straight up.

Both are points in the body frame, placed where the plane is drawn this frame and thrown aft (a VTOL plane's `engine` the way its engine
points), with the drivers `load` (lift over weight), `speed` (m/s) and, for an
engine, `throttle` (0 for one the plane has lost) and `far` (metres from the page's camera). `load` and `throttle` are 0 once it has crashed.

`flight3d/vapour` is the ribbon a wing tip streams in a hard pull.

Every engine throws the effect of its engine type by itself, with no line in the scene. `flight3d.engines.json` holds the
types:

- `planes`: each plane's engine type, by the name of the kit item it is drawn from (its `look.model`).
- `types`: each engine type's effect in `flight3d.effects.json`.
- `default`: the type of a plane not in `planes`, `turbofan`.

Each follows the throttle and throws nothing at 0:

- `prop`: exhaust smoke, and flame at the exhausts past 0.6.
- `turbofan`: a glow in the engine and a wide white trail.
- `afterburner`: a glow in the nozzle and white smoke; past 0.6 a flame that lengthens to full throttle. The 0.6 is the
  driver `burn` in `flight3d.effects.json`.
- `rocket`: a long flame, and smoke that billows out along the ground under it and trails behind it.
- `shock diamonds`, the SR-71's: past 0.6 a long flame with a row of bright diamonds standing in it, and a green flash as it lights.
- `square`, the YF-23's: a plume of violet and cyan squares, and squares left hanging behind it.
- `smoky turbofan`, `smoky afterburner`, `smoky prop`: the same engines with thick black smoke, for the planes known for it: the
  B-52, the F-4, the MiG-29, the Tu-95 and others.
- `torch`, the F-111F's: past 0.6 a billowing flame longer than the plane, the fuel it dumps lit by its burners.
- `violet`, the Sukhois' and the J-10's: past 0.6 a flame that goes from orange to violet.
- `rocket plane`, the X-15's: a long white flame with diamonds in it, and a thick white trail, at any throttle.

An engine's effect is drawn bigger the farther it is from the camera, so a plane 2 km off is found by its flame and its trail. Two
drivers in `flight3d.effects.json` say how much, worked out from `far`: `flare`, times a flame's size, and `spread`, times a
trail's width. Both are 1 close up.

Five more effects are in `flight3d.effects.json`. Bombs and rockets throw them (above), and a game may throw them itself, with
particle3d's `emit`:

- `flight3d/ground explosion`: a flash, a fireball, thrown dirt, dust along the ground and a column of smoke, from a point on
  the ground, about 100 m high.
- `flight3d/air burst`: a flash, a dark puff and glowing shrapnel that trails smoke, from a point in the air.
- `flight3d/flare`: a bright light and a thin white trail, and `flight3d/chaff`: a cloud of glints. A weapon throws either as what
  it `burns` (Flares and chaff, above).
- `flight3d/motor`: a flame and a thick trail of smoke behind a point that moves, while its driver `throttle` is above 0. It
  burns along the spawn's `dir`; write its `at` each frame, and `drivers.throttle = 0` to switch it off.

Play all three from the `effects` folder of `/games/flight/dev.html?scene=hills`.

A plane whose engines have an empty `rear` throws none. To throw one more effect from every engine, write it in
`flight3d.effects.json` and add `{ "on": "engine", "effect": "<name>" }` to the scene's `attach`; an `of` narrows it to
one type of plane.

A game that damages its engines, or whose planes come apart, names its own plugin in `world.flight3d.mods:
{ "carried": "<a>" }`. `<a>.flight3d.ts` exports `carried(plugins, row, spot)`, asked for each engine's and tip's point: it
hands back where the point is now, the way it throws and drivers of its own (`burning`, say), or `undefined` for one that
is gone. The scene's `attach` then hangs the game's effects on `engine` by those drivers: `{ "on": "engine", "effect":
"engine fire", "when": "burning" }`. blackbox's `damage` plugin is one.

## Updrafts

An updraft is a column of rising air: a shapes3d cylinder placed in the scene. Every aircraft flight3d flies is carried up
while it is inside one. A scene asks for them with:

```json
"flight3d": { "mods": { "updrafts": "shapes3d" } },
"shapes3d": { "kinds": { "updraft": {
  "shape": { "cylinder": { "radius": 200, "height": 3000 } },
  "look": { "colour": "#ff0000", "opacity": 0.3, "sides": 48 },
  "data": { "flight3d": { "rise": 30 } }
} } },
"solids": { "mods": { "models": "shapes3d" } }
```

a prefab `"updraft": { "pos": [0, 0, 0], "yaw": 0 }`, an actor `{ "is": "updraft", "pos": [x, y, z] }` for each, its foot's
middle at `pos`, `solids` before `render3d` in `plugins`, and `updraft: {}` among the scene's kinds. `rise` is how fast its
air goes up, m/s. `look` is how it is drawn.

flight3d works the air's forces out on the aircraft's velocity through the rising air, so the air comes at the wing from
below. A game that flies its aircraft by a rule of its own hands `step` the rise after the ground: `step(p, f, dt,
groundOf(w), riseAt(w, p.pos))`. `games/flight/updrafts.scene.json` has three ahead of the plane.

## Nav ball

One line in the scene puts the nav ball on the screen:

```json
"flight3d": { "navball": true }
```

It is a ball, sky over ground, that turns as the aircraft of the page's own seat does: pitch, bank and heading in one, right
through a loop, with the speed and the altitude on it. flight3d draws it itself at the bottom left of the game
(`flight3d.navball.ts`). It takes no settings, and needs no `ui`, panel, style or mod. It is not drawn with no aircraft to
read, once the aircraft has crashed, or while something has claimed the camera.

Round its top left are three buttons for the autopilot, on a plane whose entry has an autopilot envelope (Autopilot, above):
**S** is speed, **A** altitude and **H** heading. Each is on or off. Clicked on, what the plane has at that moment is what the
autopilot flies it to; clicked again, it is taken off. A click sends the seat's `player` row the act `speed`, `altitude` or
`heading`, and the game's act of that name calls `press(p, 'speed')` (`flight3d.autopilot.ts`) on the plane, as
`games/flight/plane.sim.ts` does.

At its top right a VTOL plane (VTOL, above) has a plate with its engine's angle.

The UI workshop shows it with no game running (`yarn workshop ui <game>`), from `flight3d.workshop.ts`.

## Damage panel

One line in the scene puts it on the screen, beside the nav ball:

```json
"flight3d": { "damage": true }
```

It is a plane from above, the same one whatever is flown, with each of the scene's `parts` and the plane's engines on it and named
under it: green, and red once the plane has lost it. It stays up after a crash. It takes no settings (`flight3d.damage.ts`).

## Instruments

`flight3d.ui.ts` hands the `ui` plugin a word for each instrument. A panel that gives the word shows the instrument, reading
the aircraft the page's own seat flies: the row its `player` row holds, or its `player` row. A game writes no drawing code:

```json
"ui": {
  "mods": { "behaviors": ["flight3d"] },
  "panels": { "hud": { "anchor": "center", "size": [1280, 720], "speed": { ... }, "altitude": { ... } } }
},
"flight3d": { "mods": { "ground": "terrain3d", "land": "terrain3d" } }
```

with `flight3d` listed before `ui` in `plugins`. Every place, size, colour, word and limit is in the word's own settings, whose
fields the header of `flight3d.ui.ts` gives; one left out throws, naming it. `games/flight/damage.scene.json` has every word
but `cue`, ready to copy, and `games/flight/sky.scene.json` has them all.

| Word | What it shows |
|---|---|
| `ladder` | The horizon and a rung for every few degrees of pitch |
| `boresight` | Where the nose points |
| `fpm` | Where the aircraft is going |
| `bank` | A bank scale and its pointer |
| `heading` | A heading tape |
| `speed` | A speed tape, with a band up to the stall |
| `altitude` | A height tape, with a band up to the ground |
| `readouts` | Lines of readings: throttle, G and angle of attack; a helicopter's rotor, torque and collective; climb and height |
| `warnings` | Stall, pull up, airbrake; a helicopter's low rotor, engine out and stability aid off |
| `crashed` | A line of words once it has crashed, in place of the rest |
| `cue` | A mark on each target the game hands over, or an arrow to it when it is off the screen |

Three mods of `world.flight3d.mods` feed them, each left out where a game has none:

- `land: '<a>'`: the ground this page has, for the height over it and PULL UP. terrain3d's is `terrain3d.flight3d.ts`.
- `craft: '<a>'`: what to read of an aircraft the game flies by a rule of its own: its lines, its force and weight, and
  its own readings and warnings (`Craft`). `games/flight`'s arcade helicopter is one (`plugins/arcade/arcade.flight3d.ts`).
- `cues: ['<a>', ...]`: the targets `cue` marks (`Cue`). `games/flight`'s ring course and formation are one
  (`plugins/mission/mission.flight3d.ts`).

## Plugins it works with

- **terrain3d**: the mod `terrain3d.flight3d.ts` (`world.flight3d.mods: { ground: 'terrain3d' }`)
  hands the land's height, the sea's surface where it floods, so a plane that flies into the sea has
  hit it. With no `ground` the plane flies over nothing and never crashes. `land: 'terrain3d'` hands the instruments that height.
- **shapes3d**: the mod `shapes3d.flight3d.ts` (`world.flight3d.mods: { updrafts: 'shapes3d' }`), the updrafts. Above,
  Updrafts.
- **ui**: the instruments (`flight3d.ui.ts`). Above, Instruments.
- **particle3d**: a plane's particle effects, placed and driven by flight3d (`flight3d.particle3d.ts`), with nothing on
  its model and nothing set by the game. Below, Effects.
- **item3d**: the bombs and rockets a plane lets go of are its items.
- **loader** and **render3d**: the models and the drawing.
- **chasecamera3d**: a camera on the plane's row.
- **math**: deterministic maths, so every machine flies the same plane.

## Keywords

flight, flight sim, flight model, aeroplane, airplane, plane, aircraft, fixed wing, biplane, jet,
dogfight, aerodynamics, lift, drag, stall, angle of attack, AoA, sideslip, stability derivatives,
thrust, propeller, torque, gyroscopic precession, P-factor, ailerons, elevator, rudder, flaps,
airbrake, throttle, stick, landing gear, retractable gear,
takeoff, landing, wheel brakes, `world.flight3d.landing`, VTOL, vertical takeoff and landing, STOVL, tiltrotor, thrust vectoring, engine angle, `vtol`, `world.flight3d.vtol`, crash, altitude, air density, updraft, thermal, rising air, semi-implicit integration, helicopter, rotorcraft, main rotor, tail
rotor, collective, cyclic, pedals, anti-torque, blade element momentum, inflow, flapping, flapback,
teetering rotor, parachute, canopy, paraglider, `flight3d.parachutes.json`, jetpack, hover, hover mode, jet mode, `switchMode`, ground effect, translational lift, autorotation, vortex ring, settling with power,
rotor speed, governor, freewheel, radar, notch, notching, beaming, doppler, radar cross-section, aspect, heat seeker, infrared, IR missile, flare, chaff, countermeasures, jammer, jamming, ECM, burn-through, SEAD, anti-radar missile, radar off, waypoint, route, cruise missile, `world.flight3d.radars`, `world.flight3d.seekers`, `world.flight3d.jammers`, `flight3d.heat.json`, `flight3d.rcs.json`, rocket, rocketry, launch, liftoff, Saturn V, Kerbal, `world.flight3d.rockets`, `stepRocket`, bomb, unguided rocket, `release`, `world.flight3d.weapons`, stability aid, attitude hold, heading hold, `step`, `aero`,
`windAngles`, `rotors`, `stepHeli`, instruments, HUD, head-up display, nav ball, navball, attitude indicator, artificial
horizon, pitch ladder, airspeed, altimeter, stall warning, `world.flight3d`, `world.flight3d.helicopters`

## Parts lost

`world.flight3d.parts` names the parts a plane can lose. Each has `times`, a factor on each of the sheet's
numbers it names (0 takes a term away, below 0 turns a steadying term against the plane); `roll`, the
rolling moment coefficient each unit of lift coefficient makes, from lift left on one side; and `yaw`, a
constant yawing moment coefficient from what is left standing on one side. A plane row's `broken` lists
the parts it has lost. `step` flies the priced airframe with each one's changes laid on (`damaged`),
after pricing, so the mass is the plane's own. A name that is not a part throws, naming the parts.

`flight3d.panel.ts` is the dev page's `damage` folder: a box per part, ticking it writes the name into
the flown plane's `broken` on the truth (its header shows how a page mounts it).
