# flight3d

Fixed-wing flight: an aeroplane as forces and moments, a linearised stability-derivative airframe
with a stalling lift polar, thrust that falls with altitude and propeller speed, engine torque and
gyroscopic precession, control surfaces that slew at their rates, retractable sprung landing gear
with brakes, steering and grip, crashes, and a swept check so a fast plane never passes through a
ridge. The page draws each plane's model with its ailerons, elevator, rudder, airbrakes, gear,
wheels and propeller moving as flown.

It flies helicopters too (`flight3d.heli.ts`): a single main rotor and a tail rotor, each a blade-element
momentum disc, with the rotor's own speed driven by a governed turboshaft through a freewheel, so an
engine cut autorotates; the disc flapping back with speed and lagging the stick; ground effect; the
vortex ring in a steep powered descent; blades that stall when the rotor runs down; a fin and an
elevator; skids; and a stability aid that holds attitude and heading, which a player switches off.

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
`pitch`, `roll`, `yaw` (−1 to 1), `throttle` and `throttling`, `airbrake`, `brake`, `gear` and
`gearDown`, `press` (each wheel's compression, for drawing) and `crashed`. A rule writes `type`, the
stick, `throttling`, `airbrake`, `brake` and `gearDown`; flight3d writes the rest.

Each step: the surfaces slew toward the stick; the lever moves; the air's and engine's forces and
moments are worked out (`aero`) and the gear's added (`contact`); the angular velocity then the
attitude, and the velocity then the position, are stepped semi-implicitly (a circling turn does not
spiral out); and the path flown is checked against the ground every `sweep` metres.

- The aerodynamics are written in the aviation frame (x forward, y right, z down, rates p, q, r),
  so every derivative keeps a textbook's sign: roll `clDeltaA`, `clP`; pitch `cm0`, `cmAlpha`, `cmQ`,
  `cmDeltaE`; yaw `cnBeta`, `cnR`, `cnDeltaR`; lift `clAlpha` to `alphaStall` and past it
  `clPostStall`, blended over `stallBlend`; drag `cd0`, `oswald`, `cdFlatPlate`, `brakeCd`.
- A weight hung below the wing, `pendulum` metres (a parachute's person under its canopy), rolls a banked
  plane back level by its weight times `pendulum` times the sine of the bank. Left out, it is 0.
- Thrust is `maxThrust` times the lever, falling with the air's density (`e^(−y/scaleHeight)`), and a
  propeller's also falls as `propSpeed`/speed above `propSpeed`. `engineTorque` rolls the airframe
  against the prop, and the spinning engine's angular momentum precesses the nose when it turns.
- The gear: wheels as springs and dampers along the ground's normal, rolling friction, brakes, side
  grip and nose-wheel steering; retractable gear travels over `retract` seconds and is held down
  while a wheel bears weight. A plane crashes when a wheel meets the ground faster than `sink`, is
  pressed past its radius, or a `touch` point (a wingtip, the prop tip, the tail) goes below ground.

A helicopter is a row whose `type` is in `world.flight3d.helicopters`; `step` flies it with
`stepHeli`. It carries a plane's fields (the stick is the cyclic and the pedals, `throttling` moves the
collective) and its own: `collective`, `rotor` (rad/s), `flapFore` and `flapSide` (the disc's tilt),
`engine`, `spool`, `aid`, `heading`, `trimFore`, `trimSide`. A rule writes `engine` and `aid`.
`readyHeli(p, f, collective)` sets one ready to fly. Its entry is `{ rotor, tail, engine, body, fin,
elevator, aid, gear, look }`, and its mass is priced from `body.structureMass`, the engine's power over
`materials.powerDensity` and the blades' area times `materials.bladeDensity`; `flight3d.heli.ts`'s
header gives every field. Helpers: `rotors(p, f, h, ground?)` (the step's forces, the rotors' thrust,
torque and power, for a HUD), `heliOf`, `isHelicopter`, `levelPower`, `hoverPower`, `heliTopSpeed`,
`hoverCeiling`, `powerAt`, `attitude`.

Helpers: `windAngles(p, air)` (`{ aoa, slip, speed }` for a HUD), `aero`, `step(p, f, dt, ground?)`
(for a kind that flies its own row), `price`, `massOf`, `topSpeed`, `stallSpeed`, `thrustOf`,
`densityAt`, `fromHeading`, `fromAttitude`, `noseOf`, `rotate`, `unrotate`, `groundOf`.

**Browser half (`flight3d.plugin.ts`).** Every plane row is drawn from the loader model its
`look.model` names, in flight3d's body frame (+X the right wing, +Y up, −Z the nose), with a node for
each moving part on its hinge, found by name: `aileron_left…`, `aileron_right…`, `elevator`,
`rudder`, `airbrake…`, `gear_<n>`, `prop`, `steer_<n>`, `wheel_<n>`. Each frame every part is turned
by the angle on the row; wheels roll by the distance covered while pressed and slide up their legs
by `press`; the propeller turns `look.spin` rad/s at full throttle. A helicopter's model has `disc`
(the main rotor's head, tilted by `flapFore` and `flapSide`), `rotor` under it (turned at the row's
`rotor`) and `tail_rotor` (at `rotor` times the tail rotor's `ratio`).

## Using it

1. List `flight3d` after `loader` and before `render3d` in `plugins`.
2. Give `world.flight3d`: `gravity`, `air: { density, scaleHeight, calm }`, `materials:
   { engineDensity, wingDensity, structureDrag }`, `planes: { <name>: { airframe, gear, look } }`,
   `overspeed`, `sweep`, `mods: { ground }`, and `kinds` if the planes are rows of another kind;
   and `helicopters` for any helicopters, with `materials.powerDensity` and `bladeDensity`.
3. Spawn a row with `type` and a starting `pos`, `rot`, and have the seat's input write the stick,
   `throttling`, `airbrake`, `brake` and `gearDown`.
4. Model each plane in Blender in the body frame with its moving parts as named, hinged nodes, and
   catalogue the glb as a loader `model`.

## Plugins it works with

- **terrain3d**: the mod `terrain3d.flight3d.ts` (`world.flight3d.mods: { ground: 'terrain3d' }`)
  hands the land's height, the sea's surface where it floods, so a plane that flies into the sea has
  hit it. With no `ground` the plane flies over nothing and never crashes.
- **loader** and **render3d**: the models and the drawing.
- **chasecamera3d**: a camera on the plane's row.
- **math**: deterministic maths, so every machine flies the same plane.

## Keywords

flight, flight sim, flight model, aeroplane, airplane, plane, aircraft, fixed wing, biplane, jet,
dogfight, aerodynamics, lift, drag, stall, angle of attack, AoA, sideslip, stability derivatives,
thrust, propeller, torque, gyroscopic precession, P-factor, ailerons, elevator, rudder, flaps,
airbrake, throttle, stick, landing gear, retractable gear, wheels, brakes, taxi, take-off, landing,
crash, altitude, air density, semi-implicit integration, helicopter, rotorcraft, main rotor, tail
rotor, collective, cyclic, pedals, anti-torque, blade element momentum, inflow, flapping, flapback,
teetering rotor, ground effect, translational lift, autorotation, vortex ring, settling with power,
rotor speed, governor, freewheel, skids, stability aid, attitude hold, heading hold, `step`, `aero`,
`windAngles`, `rotors`, `stepHeli`, `world.flight3d`, `world.flight3d.helicopters`

## Parts lost

`world.flight3d.parts` names the parts a plane can lose. Each has `times`, a factor on each of the sheet's
numbers it names (0 takes a term away, below 0 turns a steadying term against the plane); `roll`, the
rolling moment coefficient each unit of lift coefficient makes, from lift left on one side; and `yaw`, a
constant yawing moment coefficient from what is left standing on one side. A plane row's `broken` lists
the parts it has lost. `step` flies the priced airframe with each one's changes laid on (`damaged`),
after pricing, so the mass is the plane's own. A name that is not a part throws, naming the parts.

`flight3d.panel.ts` is the dev page's `damage` folder: a box per part, ticking it writes the name into
the flown plane's `broken` on the truth (its header shows how a page mounts it).
