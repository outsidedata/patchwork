# Plugins

| Plugin | What it does |
| --- | --- |
| anim | Skeletal animation for rigged 3D characters: clips picked from how the row moves, crossfades, gestures, aim, props on bones. |
| animal3d | The animals the engine ships with: npc3d's NPC on walker's body, drawn by anim, lying along the land, and their bite, bolt, roam and perch. |
| archer3d | A body that draws a bow and shoots it: the bow bending in its hands, draws that shoot harder the longer they are held, and arrows on the string, in the air and standing where they hit. |
| audio | Sound effects, ambient loops, music and per-row loops, in 3D or panned in 2D. |
| audiodaw | A DAW-style song sequencer on Tone.js: instruments, effects, tracks, clips and offline render. |
| box2d | 2D rigid-body physics (Box2D v3, WebAssembly), the same on server and page. |
| box3d | 3D rigid-body physics (Box3D, WebAssembly), the same on server and page. |
| box3dvehicle | Driveable cars on box3d: wheels, suspension, engines and gearboxes, drawn with smoke, dust and tracks. |
| cel3d | Toon shading: banded light, hued shadows, one highlight, rim light and ink outlines. |
| chasecamera3d | A third-person camera orbiting one row. |
| chat | Text chat on zone, global, party and whisper channels, with a chat box. |
| clouds3d | The cloud deck, cirrus, god rays and cloud shadows, drawn into skydome3d's dome. |
| closeup3d | Walking up to someone and using them: the camera eases into their view and an RPG menu comes up, each choice a word the game delivers. |
| cover3d | Finds the places near a body where a solid hides it from a threat, for AI. |
| crowd3d | Crowds of Mixamo bodies, one draw call per material, posed on the GPU along courses that cost nothing on the wire. |
| cull3d | Frustum and shadow culling, level of detail and sorting for instanced meshes. |
| cutscene | In-engine cutscenes from a cue file: shots, a cast, lines, fades, sound and skip. |
| decal3d | Marks pressed into what is drawn (bullet holes, scorches, paint), cut from its triangles so they wrap corners, curves, the land and skinned bodies, and move with them. |
| dismember3d | Limbs shot off Mixamo bodies, falling as physics pieces, with crawling and gore. |
| drone3d | Racing drones, a 4S and a 6S 5 inch, a 3 inch and a whoop, each flown by its own profile from its own camera by a gamepad's two sticks: rate flight with air mode, Betaflight's rates, gates and ground to hit. And FPV planes by the same sticks, a flying wing and a Bixler, with a wing that lifts, stalls and glides. |
| environment3d | The sun, sky light, ambient light and flat floor of a simple 3D scene. |
| fabric3d | Fabric moved on the GPU: flags, capes, ribbons, banners, cloths and the garment shop's garments baked on a game's bodies, pinned to bones, props and shapes, draped on shapes and bodies, blown by the wind. |
| fight3d | A fight between bodies: blows landed, hitstop, knockback, blood, the struck body's reaction and its walk back. |
| flight3d | Fixed-wing flight: forces, stalls, engines, control surfaces, landing gear and crashes, with instruments and a nav ball. |
| flyer3d | A kinematic flying body for birds, bats and bees: holds a height over the ground, climbs, dives, banks, takes off, perches and seeks. |
| gpgpu3d | The things of a scene held on the GPU, the land, the shapes, the bodies and the cars, with the GLSL that tells any shader where a line meets one and how far a point is to move clear of one: what particles bounce off, fabric drapes on, hair lies on and grass is pressed by; and the ops a sheet lists, noise, folds, remaps and the clock, compiled to GLSL for any plugin's shader. |
| gpuparticle3d | particle3d with every particle on the GPU: the same effects files, moved, sorted and drawn there. |
| grass3d | A meadow made blade by blade on the GPU round the camera: thins out with distance, sways in the wind, bends from cars and bodies and lies down in their tracks; a program of ops sets where it grows tall, short or dry. |
| grid | A changing 2D map of cell layers in chunks, drawn on render2d, with picking and save as PNG. |
| hair3d | Hair, fur and manes grown on a body's skin: locks rooted where the scene says, simulated on the GPU so they hang, swing and blow as the body moves, drawn strand by strand; tied into ponytails, pigtails and braids. |
| guns3d | A person holding a gun, out of the box: one sheet of guns and holders, the gun's machine (trigger, charge, rate, feed, spread, flight, look) run as words, and everything done with it (carry, aim, fire, reload, inspect) played as moves, cues for each hand, its fingers, the gun, the body and the gun's parts; and a second path, guns on a mount of anything else (a mech's arm, a turret), the same machine at a path on a row, with no hands and no moves, its look drawn on the model a `mount` mod hands. A gun is held in the right hand by its grip, the body in the gun's stance; how each is held is set in the guns3d workshop. |
| hitscan3d | Instant shots in 3D with lag compensation, line of sight and hurt. |
| ik3d | Two-bone IK on the page: hands and feet put on grips, wheels, pedals and rungs. |
| instances3d | Draws many copies of a look as instanced meshes, handed to it by other plugins. |
| interact | A body doing a scripted thing with a machine: getting in a car, mounting a seat. |
| item3d | Kit items pro-ng baked, drawn in supershader3d's looks: lying loose as rows, or held by the bodies anim, motion3d and crowd3d draw. |
| kinematics3d | Where a moving body goes along its target's ways, and gravity. |
| light2d | Darkness over a render2d world and the lights that cut through it. |
| lights3d | Clustered (Forward+) point and spot lights, as many as a scene likes, every shadow from a still atlas drawn once and a moving atlas drawn each frame, lit fog and reflection probes. |
| loader | Every file a game uses: the asset catalogue, fetched and decoded once, preloaded, reloaded live. |
| local | Actors that live only on this page, with no row and nothing on the wire. |
| lod3d | Forests, clumps and stones placed round the camera by level of detail, the same everywhere. |
| mapgen | Procedural levels from a recipe and a seed: rooms, caves, stairs, actors and autotiled walls. |
| math | Deterministic sin, cos, exp, pow and the rest, the same double on every machine. |
| melee3d | Swords and fists swung by animation clips, and who each swing hits: whoever the blade touches, or, set to arcade, whoever is in front and in reach. |
| motion3d | How a rigged body moves or is held while it animates: walking, climbing, sitting, driving. |
| nav | Grid pathfinding: A*, distance fields and line of sight. |
| nav3d | Routes over a baked graph of places and ways made from shapes3d's shapes. |
| npc3d | NPCs that see, hear, remember, choose and act, on a walker or crowd3d body. |
| ocean3d | A deterministic FFT ocean, with floating on the exact waves every seat draws. |
| pancamera | An RTS or city-builder camera over render2d: edge pan, keys, zoom steps, minimap jumps. |
| particle2d | 2D particle effects on render2d. |
| particle3d | 3D particle effects on render3d, including particles that carry point lights and lamp layers of point or spot lights. |
| party | Player parties across scenes: invite, kick, promote, member frames. |
| persist | The rule side of saving: which kinds are kept as records, and loading them back. |
| plants3d | Plants grown by their words: a plant in its sheet is its pictures and the words it grows as (canes, bulb, crown, runners, ...), each with plain numbers, which make a parametric L-system of what every part becomes as it ages, by the states it is in and after a cut: its seasons, and the states the conditions a game gives it put it in, each of the weaknesses the sheet gives it keeping a count that rises outside its range and falls inside, a plant weak to nothing growing the same whatever it is given; every plant takes every job (cut, pluck, pinch, tie) its parts can take, and a game's plugin can add a word or replace one; stems drawn as curved tubes, each turning along its length as its sheet says, leaves, flowers and fruit as the library's generated pictures. Kept out of shapes3d's shapes, and grown on them: a stem clings to them, seeks them, and its rules sense how far it is from them. A plant can be grown offline (`yarn grow-plant`) into a json file its row names as `grown`, and the game grows it on from there instead of from its seed. |
| player | The seat's input (keys, mouse, gamepads, rebinding) and its taking hold of other rows. |
| playtester | A seat that plays itself: a bot that presses through the player plugin. |
| postprocess3d | Full-screen effects in the scene's order, turned on and off live: depth of field, chromatic aberration, a vignette, and the PlayStation's dither. |
| ragdoll3d | Ragdolls for Mixamo bodies: limp, thrown, falling and settling, the same on every seat. |
| render2d | The 2D renderer on PixiJS: camera, projections, layers, zoom and pixel scaling. |
| render3d | The 3D renderer on three.js: camera, tone mapping, shadows, AO, bloom, screen-space reflections, mirrors, passes and splices. |
| renderdom | HTML drawn over or as the game, scaled with the canvas, and a kit of hardware-style controls. |
| roomcamera | A room-by-room 2D camera that scrolls from one room to the next. |
| scenemanager | The scene table and the act that moves a seat to another scene. |
| shapes3d | Shapes standing in the world that block, are stood on, hide, are baked round and are drawn. |
| shipped | Loads the plugins a game keeps in its own folder. |
| skydome3d | The sky: day clock, sun and moon, weathers, lightning, the dome, its lights and fog. |
| solids | Low-poly models written as data from convex solids, with paints and lights. |
| spell3d | A body that casts spells, each told beat by beat in one sheet: gathered in the hands, let go, on its way, arriving on whoever it reaches and lingering on them. |
| sprite2d | Rows drawn as sprites on render2d, eight-way, depth-sorted, with shadows. |
| sprite3d | Rows drawn as camera-facing sprites in 3D, as Doom draws its monsters. |
| stats | three.js's stats panel: frames a second, milliseconds a frame, heap. |
| store | The page's own values the server never reads: volume, keys, settings. |
| supershader3d | One shader for every surface of a scene, from the bake's looks file, in at most three draws. |
| synthaudio | Music as notes on Tone.js, changed on the bar line, and played live by keys. |
| terrain3d | Endless deterministic terrain from one field file: noise, sea, painted layers, textures and rings. |
| tilemap | Tiled maps as levels: drawn, changed and asked for collision. |
| ui | The HUD and menus: panels, buttons, bars, nameplates, modals and focus. |
| ui3d | Things in 3D over the game in render3d's overlay, placed in the camera's frame, selected and pressed by the pointer and keys. |
| vision | Fog of war over a render2d map, the page's half of team vision. |
| volley2d | Bullet patterns computed from their volley, for hundreds of bullets at no cost. |
| volley3d | Rockets, shells, grenades and missiles that fly, hit, splash and can be shot down. |
| walker | A kinematic 3D character controller: walk, jump, fall, step, slide and seek. |
| weather3d | The rain, snow, dust, splashes and wet surfaces, under skydome3d. |
| world3d | A place pro-ng baked, drawn and played, its files handed to shapes3d, nav3d, supershader3d and lod3d, its people spawned on npc3d's loiter and transfer, its animals on its den and prowl, and its bugs for bugs3d. |
