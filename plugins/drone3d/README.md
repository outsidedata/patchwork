# drone3d

Racing drones flown from their own camera with an FPV radio's two sticks: rate flight ("acro") with air mode,
Betaflight's own rates, each drone's own weight, thrust, motor lag and drag, and a crash when it hits
something. Each drone is a kit item of the library's, with the flight profile that comes with it. It flies FPV planes too, by the
same sticks and from their own cameras ([Planes](#planes)).

## Why use it

Use drone3d for an FPV race, a freestyle park, or any game or tool whose camera should fly as an FPV drone
does. The rates are the ones a pilot already has in the Betaflight Configurator, so their own three numbers
an axis go into the scene as they are.

It has two kinds of modeling, and one word in the scene, `modeling`, says which:

- **simple**: a drone is its weight, its thrust, its drag and its rates. It is what a scene that says nothing gets, and
  what this page says first.
- **realistic**: a drone is its parts, and flies as they make it: a battery that sags and runs down, four motors that heat up, four
  propellers, a Betaflight-style flight controller, propwash, wind and damage. See [Realistic modeling](#realistic-modeling).

## The drones

| Drone | What | Flat out, km/h | Thrust over weight |
|---|---|---|---|
| `racer_5inch_4s` | the standard 5 inch racer on a 4S battery | 175 | 8 |
| `racer_5inch_6s` | the same frame on 6S with stronger motors | 202 | 10.4 |
| `toothpick_3inch` | a 3 inch open racer, 110 g | 110 | 8 |
| `whoop_75` | a ducted whoop, 41 g, that bounces off what it hits | 85 | 4.9 |

The two small ones turn quicker and lose their speed sooner. They are the library's `modern/fpv/` kinds
(`pro-ng/kit/modern/FPV_KIT.md`), each with its profile, `<drone>.flight.json`, and the source of every number beside it.
A drone's numbers are changed there and baked again.

A row says which it is, `drone: 'whoop_75'`. Written another name, it is that drone from the next step.

## Planes

A scene lists its planes beside its drones, and a row whose `drone` names one flies as a plane, whatever the scene's `modeling`. `games/demo_drone3d`
has two in its scene `plane`:

| Plane | What | Cruises at, km/h | Flat out | Stalls at |
|---|---|---|---|---|
| `ar_wing_pro` | the AR Wing Pro, a 1 m flying wing with no rudder | 75 | 130 | 32 |
| `bixler_2` | HobbyKing's Bixler 2 with FPV gear on, a 1.5 m trainer with a tail and a rudder | 45 | 64 | 31 |

**Flying one.** The sticks are a drone's. The right stick rolls it and pitches it, and let go it stays tipped as it is. Bank it and pull
back and it comes round. The left stick across is the rudder, and does nothing on a plane without one. The throttle's middle cruises
level, its bottom is no thrust, and the plane glides.

**The wing** lifts by the square of its speed. Too slow, or pulled too hard, it stalls: it sinks, the elevator does nothing and the nose
drops until it has speed again. The sticks do less the slower it flies.

**No plane is drawn.** Its propeller is behind its camera. The camera, the OSD, the bad signal, what it hits and its crash are a drone's.
A plane has no landing gear, flaps, wind or battery.

```json
"drone3d": { "gravity": 9.81, "drones": {}, "planes": { "ar_wing_pro": {
  "mass": 1.13, "thrust": 13.5, "motor": 0.1, "pitchSpeed": 48.4, "cruise": 20.8,
  "wing": { "area": 0.18, "lift": 4, "stall": 17.5 }, "drag": { "body": 0.0236, "lift": 0.108, "side": 0.23 },
  "rates": { "pitch": { "center": 60, "max": 100, "expo": 0 }, "yaw": { "center": 0, "max": 0, "expo": 0 }, "roll": { "center": 200, "max": 360, "expo": 0.3 } },
  "turning": [12, 8, 42], "steady": 4,
  "radius": 0.2, "bounce": 0.1, "scrape": 0.008, "crash": 5, "camera": 0, "eye": [0, 0.03, -0.2], "cg": [0, 0, 0]
} } }
```

What each number is: the header of `drone3d.plane.ts`. Its row is a drone's. A rule starts one in the air with
`launched(plane, gravity, yaw)`, which hands back the `rot`, `vel` and `thrust` of it cruising level, as `games/demo_drone3d/player.sim.ts` does.

Where the two planes' numbers come from:

| Number | AR Wing Pro | Bixler 2 |
|---|---|---|
| `mass` | [Oscar Liang's, ready to fly](https://oscarliang.com/sonicmodell-ar-wing-pro-white-falcon/) | [an FPV build's](https://innominatethoughts.com/flying/bixler-2-fpv-mods/) wing loading times its wing |
| `thrust` | [its motor's most](https://brushlessmotorsparade.com/brushless-motor/sunnysky-x2216-7-1400kv), on an 8x6 propeller where the plane has an 8x5 | that build's, on the bench |
| `wing.area` | shops' listings | that build's, and [the Bixler's manual](https://www.morganscott.co.uk/adobefiles/bixler1v2manual.pdf) |
| `cruise` | [INAV Fixed Wing Group](https://inavfixedwinggroup.com/recommended-setups/long-range-setups/ar-wing-pro-long-range-setup/) | picked |
| `wing.lift`, `drag.lift` | [a Skywalker X8 in a wind tunnel](https://torarnj.folk.ntnu.no/sysid_paper_icuas.pdf), a larger wing of the same proportions | worked out from its wing's shape |
| `wing.stall` | worked out from the 30 to 35 km/h INAV Fixed Wing Group gives | worked out from 31 km/h, an estimate |
| `drag.body` | the X8's | worked out from that build's 40 mph by GPS |
| `drag.side` | the X8's | [ArduPilot's Skywalker 2013](https://github.com/ArduPilot/ardupilot/blob/master/libraries/SITL/SIM_Plane.h) |
| `pitchSpeed` | worked out from the 130 km/h INAV Fixed Wing Group gives | picked, by [UIUC's tests](https://m-selig.ae.illinois.edu/props/volume-1/propDB-volume-1.html) of like propellers |
| `rates`, the most | INAV Fixed Wing Group | [INAV's wiki](https://github.com/iNavFlight/inav/wiki/Tune-INAV-PID%E2%80%90FF-controller-for-fixedwing), for most airplanes |

`rates`' centres and expo, `motor`, `turning`, `steady`, the hits and the camera are picked.

## How it works

**The sticks** are a radio's, mode 2. On a gamepad:

| Stick | Up and down | Across |
|---|---|---|
| left | throttle | yaw |
| right | pitch, forward is nose down | roll |

**Rate flight.** A stick sets how fast the drone turns about its own axis. Let go, it stays tipped as it is:
nothing levels it, and the pilot flies it back. Its thrust pushes out of its own top, so the way it is tipped
is the way it goes.

**Air mode.** Turning never asks the throttle. At none it flips and rolls as fast as at full.

**The throttle's middle.** A radio's throttle stays where it is put and a gamepad's springs back, so the
stick's middle is the thrust that holds this drone up level, the bottom none and the top all of it, on one
smooth curve worked out from its `mass` and `thrust`.

**Hitting things.** The drone is a ball of `radius`, moved along the whole path it flies in a step, so it
never passes through a post however fast it goes. It bounces and scrapes off what it touches, and past `crash`
metres a second into a surface it is `crashed`: its motors stop and its sticks do nothing until the game puts
it back.

**Server half (`drone3d.sim.ts`).** No row of its own: a game's kind is the drone, and its row's `drone` names its profile. `fly(me, w, dt)` is a step
of it, `sticks` its two acts, `ratesOf` a stick to °/s and `thrustOf` a stick to a share of all its thrust. The
file's header names every field of the row and of `world.drone3d`.

**Browser half (`drone3d.plugin.ts`).** Every row that names a drone is drawn as the item of that name, by the plugin
`mods.items` names. `follow(id, pilot)` puts render3d's camera at a drone's lens, turned with it in every axis and tilted up by
its `camera`, and `pilot` is where its pilot stands, [x, y, z]. `sticks` is the gamepad's two, for `player.bind`.

## Using it

1. Bake the drones as items (`games/demo_drone3d/assets/demo_drone3d.bake.ts` does it, and writes each profile into
   the scene). List `drone3d` after `render3d`, and name what draws the drones and what they hit:

   ```json
   "player": { "deadzone": 0.05, "resolution": 500 },
   "drone3d": {
     "gravity": 9.81,
     "drones": { "racer_5inch_4s": {
       "mass": 0.768, "thrust": 60, "motor": 0.039,
       "drag": { "rotor": [0.3, 0.15, 0.3], "air": 0.022 },
       "turning": [1115, 85, 937],
       "rates": {
         "pitch": { "center": 180, "max": 700, "expo": 0.5 },
         "yaw": { "center": 180, "max": 700, "expo": 0.5 },
         "roll": { "center": 180, "max": 700, "expo": 0.5 }
       },
       "radius": 0.15, "bounce": 0.3, "scrape": 0.2, "crash": 6, "camera": 30,
       "eye": [0, 0.03307, -0.08054], "cg": [0, 0.032, 0]
     } },
     "mods": { "items": "item3d", "meets": ["terrain3d", "shapes3d"] }
   }
   ```

2. Give the kind's prefab `drone`, `pos`, `rot`, `vel`, `spin`, `thrust`, `throttle`, `yaw`, `pitch`, `roll` and
   `crashed`, and its rule `tick: (me, dt, w) => fly(me, w, dt)` and `acts: sticks`.
3. In the seat's look: `plugins.player.bind({ stick: plugins.drone3d.sticks })` and
   `plugins.drone3d.follow(row.id, <where the pilot stands>)`.
4. render3d's prefab `camera.fov` is the picture's height in degrees: 83 is 115 wide at 16 to 9.

`games/demo_drone3d` is a circuit flown this way, its `dev.html` with the panel below.

## The dev panel

Every setting drone3d has, changed while the drone flies: which drone, its parts from lists, its rates of any of the five
types, its tune, the air, the simple numbers, its hits, the camera's angle (0° straight along the nose, 90° straight up) and
field of view, the OSD and the bad signal. The planes are in the same list as the drones, and a plane shows its own numbers. A dev page loads it as it does skydome3d's:

```js
import { panel as dronePanel } from '#plugins/drone3d/drone3d.panel.ts'
const drone = dronePanel(gui) // the page's lil-gui
// each frame
drone(page.client?.plugins, window.__scenes?.get(page.name))
```

## Realistic modeling

```json
"drone3d": {
  "modeling": "realistic",
  "air": { "temperature": 20, "wind": [1.5, 0], "gusts": 1, "turbulence": 0.15, "propwash": 1 },
  "drones": { "racer_5inch_6s": { "…": "its simple numbers", "build": {
    "frame": "racer_5inch", "motor": "2207_1950", "prop": "5.1x4.3x3", "battery": "lipo_6s_1100", "esc": "45a",
    "carries": 0.06, "watts": 8, "throttle": { "hover": 0.5 }, "rates": { "type": "actual", "…": "" }, "tune": { "…": "" }
  } } }
}
```

The kind's prefab gains `"mode": "acro"` and `"flight": null`. Its rule sets `flight` to `null` again to hand over a whole drone with a full
battery, as `games/demo_drone3d/player.sim.ts` does after a crash. `"modeling": "simple"` flies the same scene the simple way.

### What it has

| | |
|---|---|
| **Battery** | LiPo, LiHV and Li-ion, 1 to 6 cells. It drains by the amps drawn, sags at once and further over seconds, recovers, sags more when cold or nearly empty, and warms. |
| **Motors** | By stator and KV, 0702 to 3115. Each of the four has its own speed, amps and heat. Past 130 °C it weakens, and past 200 °C it burns out. |
| **Speed controller** | Its amps, and its brake. |
| **Propellers** | By diameter, pitch, blades and stiffness, 31 mm to 10 inch. Thrust and torque come from the angle each part of the blade meets the air at, so they change with speed, climb and descent. |
| **Frame** | 65 mm whoop to 10 inch, with ducts or none. Weight, balance and how hard it is to turn are added up from the parts. Drag differs from the front, the side and the top. |
| **Air** | Propwash, vortex ring, ground effect, the gain from flying forward, wind that grows with height, gusts and turbulence. |
| **Flight controller** | P, I, D and feedforward, I term relax, anti gravity, TPA, thrust linearization, battery sag compensation, idle and motor limit; a noisy gyro shaken by the motors, its filters and the rpm filter; air mode. |
| **Rates** | Betaflight, RaceFlight, KISS, Actual and Quick, in the Configurator's numbers. |
| **Modes** | `acro`, `angle`, `horizon`, `trainer`, `altitude`, `position`, `rescue`, `launch`, `turtle`, `3d`. |
| **Hits** | It lands, slides, tips over and lies on its back. A hit chips the propeller it lands on, which then gives less and shakes the drone, and a harder one hurts the motor. Ducts protect. |

What each mode does and what every number of the tune is: the header of `drone3d.controller.ts`. The air's: `drone3d.air.ts`.

### Putting a drone together

A build names a frame, a motor, a propeller, a battery and a speed controller from `drone3d.parts.json`. How it flies follows. `carries` is the
weight of all else in kg, and `watts` what that uses.

- **Which parts go together**: [Oscar Liang's table](https://oscarliang.com/table-prop-motor-lipo-weight) of propeller, motor, KV, cells and
  weight. Parts that don't suit each other fly as badly as they would: too large a propeller overheats its motors.
- **A part of your own** goes in `world.drone3d.parts`, under `motors`, `props`, `batteries`, `escs`, `frames` or `kinds`, with the numbers the
  header of `drone3d.build.ts` lists. One of a ready part's name takes its place. A propeller's `width` is the one number no maker gives:
  take it from the ready propeller nearest in size and blades.
- **The throttle**: `throttle.hover` is where on the stick's way the drone holds its height on a full battery. 0.5 is a gamepad's middle.
  With the stick left there, the drone sinks as its battery drains.
- **Changing it while it flies**: write another part's name in its `build`. The dev panel does it from lists.

`built(world, drone)` hands back what a build adds up to: its weight, its motors' places, and the throttle and amps it hangs still on.

### How close it is

Against 104 rows of makers' thrust tables, 20 % to 100 % throttle, whoop motors to 10 inch ones. Root mean square error:

| | rpm | amps | thrust |
|---|---|---|---|
| 51 rows its constants were fitted to | 3.5 % | 14.4 % | 6.9 % |
| 53 rows they were not | 4.2 % | 10.7 % | 9.2 % |

Each propeller's `width` was set from its own table. The weakest is a 1S whoop motor at part throttle, up to 39 % low on amps.

The demo's four, flown in still air:

| Drone | Weight | Holds its height at | Flat out, km/h | Minutes at half that speed |
|---|---|---|---|---|
| `racer_5inch_4s` | 483 g | 24 % | 182 | 3.6 |
| `racer_5inch_6s` | 500 g | 21 % | 206 | 2.7 |
| `toothpick_3inch` | 106 g | 20 % | 145 | 4.8 |
| `whoop_75` | 41 g | 26 % | 87 | 3.6 |

The five types of rates agree with Betaflight's own code, compiled, to a thousandth of a degree a second.

Picked, since nothing published was found: how hard a hit breaks a propeller (a frame's `tough`) or a motor, how strong the shake of propwash is
(`air.propwash`), and the numbers a
part's `source` or a drone's `sources` says are picked.

### Where it comes from

| | Source |
|---|---|
| thrust tables, motor losses, a duct's gain | [AIRMODE's physics document](https://github.com/Batushn/airmode/blob/main/docs/PHYSICS.md), which lists each maker's page |
| the battery's two sags | [Bauersfeld and Scaramuzza 2022](https://arxiv.org/abs/2109.04741) |
| batteries' volts and weights | Oscar Liang on [LiPo](https://oscarliang.com/lipo-battery-guide/), [LiHV](https://oscarliang.com/lihv-battery/) and [Li-ion](https://oscarliang.com/li-ion-battery-long-range/) |
| ground effect, vortex ring | Sanchez-Cuevas et al. 2017 and Veismann et al. 2021, as AIRMODE's document gives them |
| flight controller | Betaflight's [rc.c](https://github.com/betaflight/betaflight/blob/master/src/main/fc/rc.c), [pid.c](https://github.com/betaflight/betaflight/blob/master/src/main/flight/pid.c) and [mixer.c](https://github.com/betaflight/betaflight/blob/master/src/main/flight/mixer.c), and [its modes](https://betaflight.com/docs/wiki/guides/current/Modes) |

## OSD

One line in the scene puts the OSD on the screen:

```json
"drone3d": { "osd": true }
```

On the left is the speed of the drone the camera is on, in km/h, on the right its height in metres above the scene's zero,
and between them a line, the horizon: flat when the drone is level, tilting as it rolls, up as its nose goes down and down
as its nose goes up. A crosshair stays at the picture's middle. With realistic modeling its battery is under them: the volts
of a cell, `LOW BATTERY` while it is low, the amps and the mAh used. drone3d draws it itself in the middle of the picture (`drone3d.osd.ts`), in
render3d's overlay, so a full-screen effect on the screen's colours is on the OSD too. It takes no settings, and needs
no `ui`, panel, style or mod.

## Bad signal

The picture as analog video on a bad link: static, lines sliding sideways and colour smearing, breaking up now and then into a
spell where the picture chops. drone3d decides how bad it is from how far the drone is from its pilot. Beside the pilot the
picture is clean, it gets worse all the way out, and at `reach` metres the signal is gone:

```json
"drone3d": { "signal": { "on": true, "reach": 250, "snow": 0.7, "tear": 0.06, "bleed": 0.012, "chop": 0.12, "every": 6, "spell": 1.5 } }
```

The header of `drone3d.signal.ts` says what each number is. [postprocess3d](../postprocess3d/README.md) draws it as drone3d
tells it to. List `postprocess3d` before `drone3d` in `plugins`, and the effect with no numbers, where in the order it is drawn:

```json
"postprocess3d": { "mods": { "behaviors": ["drone3d"] }, "effects": [{ "on": false, "signal": {} }] }
```

The OSD is part of the picture: it slides, smears, fills with static and chops with the rest of it.

## Your own drone's rates

In the Betaflight Configurator, Rateprofile Settings, choose Actual rates: Center Sensitivity, Max Rate and Expo are
`center`, `max` and `expo`.

## Where the simple numbers come from

The 4S racer's, which the others' are worked out from. Each drone's own are in its `<drone>.flight.json`.

| Number | Source |
|---|---|
| rate flight, air mode | [Betaflight, Modes](https://betaflight.com/docs/wiki/guides/current/Modes), [Oscar Liang on Airmode](https://oscarliang.com/betaflight-airmode) |
| `rates`, the sum | `applyActualRates` in [Betaflight's rc.c](https://github.com/betaflight/betaflight/blob/master/src/main/fc/rc.c) |
| `rates`, the values | inside the racing range of [Oscar Liang's rates guide](https://oscarliang.com/rates/): centre 150 to 250, most 600 to 800, expo 0.4 to 0.6 |
| `mass`, `drag.rotor` | a measured quadrotor, [Kaufmann et al. 2022](https://arxiv.org/pdf/2202.10796), Table II |
| `thrust` | 8 times its weight, [Mini Quad Test Bench](https://www.miniquadtestbench.com/how-to-make-a-miniquad-fast.html): "between 8:1 and 9:1"; four [measured](https://www.miniquadtestbench.com/motors/) 4S motors give 61 to 62 N |
| `motor` | 39.1 ms, [Agilicious](https://arxiv.org/abs/2307.06100) |
| `drag.air` | worked out: with it, a drone of Agilicious's weight and thrust tops out at the 131 km/h it was measured at |
| `turning` | worked out from that thrust on a 220 mm frame and Kaufmann's inertia; yaw is slowest, as it turns by propeller drag alone |
| `camera` | a racer's first tilt, [Unmanned Tech](https://www.unmannedtechshop.co.uk/blogs/knowledge-base/fpv-drone-camera-angle-how-tilt-affects-flight); [Oscar Liang](https://oscarliang.com/camera-angle/) flies 25 to 30 |
| the throttle's middle, the width of the picture | [VelociDrone's manual](https://velocidrone.com/desktop_manual), Gamepad mode and field of view |

`radius`, `bounce`, `scrape` and `crash` are picked, not measured.

## Plugins it works with

- **terrain3d**: `terrain3d.drone3d.ts`, `meets`: the land, and the water where the field floods.
- **shapes3d**: `shapes3d.drone3d.ts`, `meets`: its boxes, cylinders, planes and hyperplanes.
- **item3d**: `item3d.drone3d.ts`, `items`: draws each drone as its kit item.
- **postprocess3d**: `drone3d.postprocess3d.ts`, `behaviors`: the effect `signal`, driven by drone3d.
- **render3d**: the camera it flies. **player**: the gamepad.
- **math**: deterministic maths.

A plugin of any other solid thing hands it over the same way, `<a>.drone3d.ts` exporting `meets` (`Meet` in
`drone3d.sim.ts`).

## Keywords

drone, quadcopter, multirotor, FPV, first person view, racing drone, freestyle, acro, rate mode, air mode,
Betaflight, Actual Rates, expo, throttle, pitch, roll, yaw, mode 2, gamepad, fly camera, camera tilt, camera angle, uptilt, field of view, FOV, dev panel,
gates, circuit, plane, airplane, fixed wing, flying wing, pusher, AR Wing Pro, Bixler, rudder, stall, glide, `planes`, `launched`, 4S, 6S, 5 inch, 3 inch, toothpick, whoop, `drones`, OSD, on-screen display, artificial horizon, crosshair, speed, altitude, analog video, signal loss, range, static, glitch, `osd`, `signal`, `fly`, `sticks`, `follow`, `ratesOf`, `thrustOf`, `meets`, `world.drone3d`, `modeling`, `build`, `built`, realistic, battery, LiPo, LiHV, Li-ion, voltage sag, mAh, KV, stator, propeller pitch, ESC, propwash, ground effect, vortex ring, wind, PID, angle mode, horizon, turtle mode, 3D mode, GPS rescue, altitude hold, launch control, prop damage
