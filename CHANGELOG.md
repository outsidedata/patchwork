# Changelog

## 2026-12-30-7c732d7

- drone3d — a new plugin: FPV drones and planes flown from their own camera by a radio's two sticks, with an on-screen display, a bad video signal and an autopilot that races a course of gates.
- rocket3d — a new plugin: rockets built from parts, which fly by what they are made of and burn fuel.
- postprocess3d — a new plugin: full-screen effects over a 3D scene, each switched on and tuned while the game runs, in place of dither3d.
- archer3d — a new plugin: a body draws a bow and shoots arrows.
- spell3d — a new plugin: a body casts spells, each written beat by beat with its own effects.
- flight3d — planes land, take off, hover, fly as VTOLs and rockets, follow an autopilot along a route, and fight with radar, missiles, bombs, flares and jammers, with a nav ball and engine effects built in.
- tanks3d — a tank that tumbles comes to rest on its belly, side or roof, and a turn ends when the steering is let go.
- terrain3d — ground can be soft, and a picture painted over a heightmap says which surface goes where.
- imprint3d — everything that touches soft ground leaves a print of its own shape.
- particle3d — particles can join into ribbons, and can be marks that stay on the surface they land on.
- gpuparticle3d — draws ribbons and marks as particle3d does.
- box3dvehicle — a tachometer and speedometer come from one line in a scene, and cars lay tyre tracks with nothing written for them.
- world3d — a place can have physics, distant scenery and hung pictures, be baked in several pieces, and take the sky's colour for its fog.
- npc3d — NPCs open the doors on their route.
- rpg3d — a class can carry a gun, cast spells, shoot a bow and strike by touch, and a game chooses whose heads show names.
- melee3d — a sword's reach is a length written in one weapons file, with no markers in its model.
- guns3d — an rpg3d class, or a body motion3d draws, can hold a gun.
- motion3d — a body starts a move the moment it arrives in a space marked for it.
- closeup3d — two players can use the same thing at once, and a use ends when the player goes out of reach.
- chasecamera3d — the thing the camera follows can set its field of view and roll.
- decal3d — draws the pictures that kit items and places hang, each from the game's own file.
- item3d — an item's effects move with the bone that carries them.
- loader — a scene names a rig file once and gets every body in it.
- lights3d — shadows follow doors and moving lamps, and moving things cast shadows on baked walls.
- grass3d — draws only the blades that can be seen, and tries each blade against only the things near it.
- shapes3d — a shape's look can be see-through.
- render3d — its dev panel has a tone mapping choice.
- yarn bake — run alone, it asks for the game, the scene and what to skip.
- dvr — films a list of shots from a file, played by the game's playtester.
- workshop — a new crowd page shows who a place's people are and plays their clips, and the UI page shows the gauges plugins draw themselves.
- starting-a-game skill — shows every file of a small working 3D game to copy.
- building-the-hud skill — says how a menu should look and points at finished designs to start from.
- speckit skills — a separate agent checks every step against the user's own words, and specify asks its questions first.
- good-webviews skill — opens a game's dev page and waits until the page says it has loaded or failed.

## 2026-12-15-adda995

- animal3d — a new plugin: animals that walk, run and fly at the pace of their own animations.
- bugs3d — a new plugin: butterflies, moths and swarms of thousands of insects that fly about and land.
- closeup3d — a new plugin: walk up to someone and the camera eases in while a menu comes up.
- clothing3d — a new plugin: clothes worn on a character, moving with its body.
- decal3d — a new plugin: bullet holes, scorches and paint pressed onto whatever they hit.
- fight3d — a new plugin: blows that land, shove, knock down and bleed.
- flyer3d — a new plugin: birds, bats and bees that fly, take off and perch.
- guns3d — a new plugin: guns held in a character's hands or on a turret, aimed, fired, reloaded and sighted.
- imprint3d — a new plugin: snow, sand and mud that take footprints and tracks and fill back in.
- mlsmpm3d — a new plugin: dirt, mud and snow that pile, flow and get pushed around.
- pbd3d — a new plugin: loose grains that pour, heap and slide.
- plants3d — a new plugin: plants that grow, can be pruned and tended, and grow around what stands near them.
- rpg3d — a new plugin: quests, vendors, loot, classes, crafting, inventory and enemies that hunt.
- swimmer3d — a new plugin: characters that walk out of the water and swim in it.
- tanks3d — a new plugin: tanks with sprung wheels, tracks, a turning turret and a gun that fires.
- anim — a character's body can be any item, and its joints can be bent over what it plays.
- chasecamera3d — the camera stays out of walls and above the ground.
- environment3d — a scene can be lit by an HDRI.
- flight3d — helicopters, and planes that lose engines and parts.
- grass3d — grass has its own panel on the dev page.
- item3d — items can be scattered in the distance and fired as particles.
- lights3d — lamp shadows draw faster.
- lod3d — far-off items draw as flat cards.
- melee3d — a character with empty hands strikes with its fist or shin.
- motion3d — an animation can be set to play for any length of time.
- nav3d — characters can each walk their own route map.
- npc3d — characters can swim, fly or move as animals.
- ocean3d — the sea foams around what stands in it and breaks as surf on the shore.
- shadow3d — the player's character gets its own sharp shadow, and the sun's shadows cost less.
- supershader3d — cut-out materials, and a game's looks baked in one call.
- volley3d — a round can wait in the launcher before it flies.
- world3d — a place comes with its rooms, people, animals, sea and baked light from just its name.
- ui — showing the same thing twice in a frame no longer breaks.
- yarn new-game — makes a 3D game, and takes its size, seats, port and first scene.
- yarn bake — can skip the parts of a place you don't want rebuilt.
- yarn workshop — a workshop for tuning fights and one for posing a game's characters.
- yarn grow-plant — grows a plant ahead of time and saves it.

## 2026-11-23-0300dfe

- yarn bake — bakes feather pictures and reads textures and garments from the library's current layout.
- loader — the loading bar names the file still coming down.
- audiodaw — music plays in Firefox.

## 2026-11-22-471eaf5

- audiodaw — clips can loop for any length, and a song can be played as launchable scenes and slots, like Ableton's Session View.
- using-audiodaw skill — explains looping clips and the session's scenes and launching.
- loader — a loading screen can show a picture beside its bar and words.
- using-the-loader skill — explains putting a picture on a loading screen.

## 2026-11-22-d1ff3e5

- box3dvehicle — cars are drawn from the library's vehicle models, with moving suspension, steering and lit lamps, and motorcycles can be driven too.
- supershader3d — a vehicle model's suspension, steering and lamps move and light up as the car drives.
- committing-a-game skill — a game's baked car and bike models are committed like any other baked art.
- asset-workshop skill — fitting props now covers the library's vehicle models.
- making-3d-assets-in-blender skill — making a vehicle follows the library's vehicle kit.

## 2026-11-21-774a6eb

- particle3d — particles dim at night with the sky's light.
- gpuparticle3d — particles dim at night with the sky's light.
- skydome3d — gives particles the sky's light, so they brighten and dim with the time of day.
- particle workshop — the stage has a sky, with time buttons that set the hour, day, moon phase and sun and moon strength.
- tuning-particles skill — covers making particles take the sky's light.
- benchmarking-a-game skill — a scene with no player, like a title screen, can now be played in a playtest.

## 2026-11-21-30b349d

- terrain3d — a game published to GitHub Pages now loads its land without errors.
- shapes3d — a game published to GitHub Pages now loads its shapes without errors.
- yarn publish_gh_pages_game — clears the game folder's installed packages after publishing, so published games no longer fill your disk.

## 2026-11-21-d5fb580

- terrain3d — grass grows on the land in a game published as a static site.

## 2026-11-21-d0d9c3e

- hair3d — hair can be tied up into ponytails, pigtails and braids.

## 2026-11-20-97847d2

- ui3d — a new plugin: shows things in 3D over the game, such as a logo title, that move, glow and answer the pointer and keys.
- grass3d — a new plugin: a meadow over the land round the camera that sways in the wind and is trampled by what walks or drives through it.
- hair3d — a new plugin: hair, fur and manes on bodies that move with them.
- fabric3d — a new plugin: flags, capes, ribbons, banners and cloth that blow in the wind and drape on what they touch.
- gpgpu3d — a new plugin: tells shaders where the shapes and the land are, so cloth, grass and particles react to them.
- item3d — a new plugin: items that lie loose or are held and worn by bodies, with their own hair and cloth.
- puppet3d — a new plugin: bodies, animals included, move from layers of tuned cues instead of recorded clips.
- motion3d — characters blend a walk into a run by speed and start, stop and turn smoothly.
- loader — the loading screen shows at once and stays up until the land is whole.
- particle3d — particles on a ui3d thing follow whether it is selected or chosen.
- world3d — a lamp or effect can ride on a moving part of a model.
- crowd3d — people in a crowd hold items and wear hair.
- anim — bodies hold items and wear hair and cloth.
- yarn dev, yarn serve — run a game from any folder, inside the repo or not.
- yarn workshop — new workshops for grass, hair, items and puppet bodies.
- yarn bake — compressed pictures can be set to colour or linear.

## 2026-11-17-3866e37

- gpuparticle3d — a new plugin: plays particle3d's effects on the GPU, so an effect can throw far more particles.
- world3d — a new plugin: drops a whole baked place into a scene, with its looks, its shapes, its paths, its player start and the people who live and walk there.
- particle3d — effects can push particles with forces, react to what the game is doing, bounce, use meshes and flipbooks, light the world with lamps and ride along on other things.
- particle2d — 2D effects can do everything 3D effects can.
- lights3d — lights cast soft shadows cheaply, fog drifts, clumps and lies low on the ground, rectangle lights and glowing surfaces light the scene, and shiny surfaces reflect the room around them.
- render3d — shiny surfaces reflect what is on screen, and any flat mesh can be a mirror.
- supershader3d — a scene can use any number of looks, and a look can move over time.
- loader — models load faster and smoother, textures can be KTX2, and a game can show a loading screen.
- ui — a game can show a loading screen while its art arrives.
- terrain3d — the ground can have holes cut in it.
- nav3d — people can be spread across a spot instead of all walking to one point.
- npc3d — people in a world3d place go about their day between the places they belong.
- shapes3d — shapes can be turned and tilted any way, and can be made of any triangles.
- motion3d — moves read buffered input and can be cancelled, jumps carry the speed they are taken at, attacks bend onto their target, and climbers follow a leaning shape.
- kinematics3d — a kind sets how much of its running speed a jump carries.
- box3dvehicle — vehicles can have their own wheel and hub models, and their smoke, sparks and skids follow the engine, the speed and the slide.
- anim — a game caps how large each kind of a character's textures may be.
- lod3d — trees and rocks thin out by the camera's height as well as its distance.
- yarn workshop — the particle workshop opens on any effects file and comes with explosions, a waterfall, flipbooks and more.
- yarn particle-views — a new command: takes pictures of particle effects from the cameras you list.
- yarn particle-costs — a new command: measures what every part of a particle effect costs.
- yarn particle-score — a new command: judges a particle effect against the design rules.
- yarn bake — a game's bake can bake its effects' flipbooks and its looks.
- yarn serve — a game's server no longer restarts for files outside the repo, and says which file restarted it.
- yarn health — checks the tools a KTX2 bake needs.
- stations.py — a new script: renders a model in Blender from listed camera spots, one picture each.
- layoutviewer — a new tool: views and checks an animal's bones and muscles.
- using-lights3d skill — a new skill: lighting a 3D scene with lamps, shadows, fog and probes.
- using-render3d skill — a new skill: getting the most out of the 3D renderer, reflections and mirrors included.
- using-supershader3d skill — a new skill: drawing a baked place or model with its own looks.
- using-the-loader skill — a new skill: loading a game's art, moving its bake to KTX2 and adding a loading screen.
- tuning-particles skill — covers forces, flipbooks and building a burst.
- using-the-dev-page skill — shows how to cap the frame rate to judge motion.

## 2026-11-06-b6183dd

- supershader3d — any material can read the extra numbers its model carries on each vertex, not only a wall's.
- yarn workshop — a new command: opens the asset, UI or particle workshop for a game, or the pose lab.

## 2026-11-04-d3098a9

- lod3d — a new plugin: fills a landscape with thousands of trees, grass, rocks and anything else, round the camera, solid to walk, shoot and drive against.
- instances3d — a new plugin: draws many copies of the same thing in one go, from a forest to a pile of crates.
- supershader3d — a new plugin: gives every surface of a scene the library's materials through one shader.
- scatter3d — removed; lod3d takes its place.
- scripts/scatter3d-to-lod3d.ts — moves a game's scenes from scatter3d to lod3d.
- box3dvehicle — cars can have independent suspension, and there is a UTV to drive.
- shapes3d — static shapes can come from files as well as the scene.
- solids — draws shapes from files too, and paints any solid with a library material.
- terrain3d — a ground layer can be painted with a library material.
- nav3d — routes are found many times faster.
- asset workshop — plays a model's own animation clips.
- yarn bake — bakes the library materials a scene uses into the game.
- yarn publish_gh_pages_game — a published game's repo now holds the whole game, including files added later.
- connecting-plugins-using-mods skill — explains how plugins hand each other their work, and checks whether a plugin does it that way.

## 2026-11-01-6c4ac40

- yarn dev — serves every game, with a home page linking each game's pages and scenes.
- yarn serve — runs a game's server beside its pages and restarts it on every change.
- yarn new-game — a new game comes with a dev page and a frame-rate counter.
- benchmarkPage — a page to look at and compare a game's benchmark runs.
- crowd3d — a new plugin: hundreds of animated people walking, standing and holding things, cheap to draw.
- npc3d — a new plugin: characters that see, hear, remember and choose what to do.
- nav3d — a new plugin: pathfinding over a map of the level, across any kind of connection.
- shapes3d — a new plugin: floors, walls, ramps, paths and moving platforms that bodies stand on, walk and collide with.
- kinematics3d — a new plugin: moves a body over the ground, along paths and onto whatever it stands on.
- motion3d — a new plugin: a character plays its animations in place against ledges, walls, seats and anything else in the world.
- melee3d — characters can fight with swords.
- anim — characters hold poses, and a clip can be nudged into place as it is baked.
- walker — big crowds walk cheaply and steer round trees and other fixed things.
- terrain3d — characters find their way across the land.
- scatter3d — boulders and other scattered models sit partly buried, each a little different.
- box3d — shapes stand in the physics world as solid floors, walls and ramps.
- solids — faces can be painted with a picture.
- hitscan3d — shots hit shapes and characters.
- cover3d — characters take cover behind shapes.
- cutscene — a game can add cutscene steps of its own, edit its cutscenes on the dev page, and covers the screen until a shot is ready.
- ui — no flash of a bare frame or wrong font before the HUD first draws, and button labels can be nudged.
- loader — loads fonts.
- player — a gamepad button only counts as pressed past a deadzone.
- ragdoll3d — a scene names which kinds go limp as ragdolls.
- box3dvehicle — cars can start moving, aim and switch their headlights, and throw dust that lands on the ground.
- particle3d — effects can swirl, and speed up or throw harder while they run.
- ocean3d — waves cast shadows, and smoke and spray draw over the sea.
- workshop — tune particles, the HUD and poses live, and check a body's moves against a level.
- asset-workshop skill — covers the workshop's new pages.
- people-in-a-scene skill — a new skill: choosing and setting up characters and crowds in a scene.
- using-motion3d skill — a new skill: making characters move with motion3d.
- using-the-dev-page skill — a new skill: everything a game's dev page can do.
- tuning-particles skill — a new skill: tuning a game's effects.
- numerically-solving-balance skill — a new skill: balancing a game by playing its rules many times.
- patchwork-game-design-flowchart skill — a new skill: how a game's things connect.
- prime-directive skill — says where each new thing a game needs goes.
- building-a-plugin skill — covers where a game's logic goes and how a game adds its own kinds of thing to a plugin.
- connecting-plugins-using-mods skill — covers adding new kinds of thing to a plugin.
- building-a-cutscene-intro skill — covers adding cast members and shots seen through a character's eyes.
- building-the-hud skill — covers the UI workshop.
- benchmarking-a-game skill — shows where every millisecond goes.
- guide-to-smooth-gameplay skill — covers keeping things that ride a moving object smooth.
- using-terrain3d skill — finds the ground's height at any point.
- making-3d-assets-in-blender skill — catches overlapping faces reliably.
