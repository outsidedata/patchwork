// The gym's `player` rule (`gym.sim.ts` gives it as the `player` kind's), copied from demo_motion3d's
// `player.sim.ts`: the body an X Bot (`as: "xbot"`) moved by kinematics3d (`world.kinematics3d.kinds.xbot`) and
// played and drawn by motion3d (`world.motion3d.kinds.xbot`), every move it makes the X Bot's motion3d file's
// (`assets/xbot.motion3d.json`). Every seat is sent every `player` row. Its own fields, beside kinematics3d's and
// motion3d's: `stick` [x, z], the keys' way, right and forward; `fast`, the run key held; `guard`, the guard key
// held; `look` `{ yaw, pitch, dist }`, chasecamera3d's orbit about it, `lift` metres over its feet; `turning`
// [x, y], how far a gamepad's right stick is pushed right and down; `aim`, the way the camera looks, which
// motion3d points a carried prop along while an aim is up; `weapon`, the stance the draw key draws, one of the
// definition's `weapons`; `waiting`, the key pressed and not yet played, `{ key, age }`, or null; and `stood`,
// once it stands on its slot's start.
//
// Facing. With an aim up (the upper half playing one of the definition's `aimOf`, each weapon's aim by its name)
// the legs keep the way they face and strafe, turned only when the look is more than its rig's `aim.across`
// (radians) to either side of them; the aim's pitch is held within the rig's `aim.up` and `aim.down`. With the
// guard key held the body faces the way the camera looks and strafes, its stance's guard moves (`guard`, the
// hero's state). Else it turns the way it goes.
//
// The input buffer. A key pressed is held (`waiting`) and handed to motion3d's `press` each step until a move
// plays it, for at most the definition's `buffer.hold` seconds of steps it was free to play in, a newer key
// taking its place. While the body plays a one-shot pressed with a key (an attack, a roll), a key is held back,
// its seconds not counted, until the one-shot has played the share of itself `buffer.cancel` gives for that key
// after the one playing; and while the upper half plays a one-shot (a draw, a putting away, a shot), a key no
// move will play yet is held, its seconds not counted, until it has played out:
// `cancel[<key playing>][<key pressed>]`, else `cancel[<key playing>]["*"]`, else `cancel["*"]["*"]`.
// The guard key is held, not pressed: each step it is held `guard` is pressed and each step it is not,
// `unguard`, so a block or an aim comes up whenever it may and goes down when it is let go.
//
// The draw key draws `weapon` (`draw.<weapon>` to motion3d), and puts it away while it is drawn. The switch
// key, with no weapon in the hands nor one being drawn or put away, makes the next of `weapons` the one the
// draw key draws; else it is pressed to motion3d and `weapon` follows. Whichever weapon's stance is up is
// `weapon`.
//
// Classes. Its row's `class` is null till the seat picks one (`pickClass(name)`, once, `rpg3d.classes.ts`): till then it
// has no `gas` and stands where it stood. Picking one starts its `gas` from the class's attributes and effects, gives
// it the class's items (its weapon on the quick bar and held, its armour worn), makes its first stance its `weapon`
// and presses the draw key, so it stands in that stance. The stances its draw key draws are its class's `weapons`.
//
// Abilities. What the body can do is gas3d's (`rpg3d.gas3d.ts`): its row's `gas` holds its attributes
// and the effects on it, and is stepped each step. Its class's `abilities`, and those its equipment grants, are the
// abilities of gas3d's file it has, each played by its `press` key: a key pressed that is one of them starts it only when gas3d says it may (no
// cooldown on, enough of what it costs), and once its move plays, its cost is paid, its cooldown put on, and it is
// the one the row is `casting`; one gas3d refuses is dropped.
//
// Blows. A move of the X Bot's `fight` activity, or of one of its class's stances, lands its blow on the step its clip's playhead passes the moment its
// blow lands: the frame on which the fastest of its hands and feet moves furthest, read off the rig's measured
// `ends` (the punch's fist, the kick's foot). Then the ability it is `casting` is delivered: by `self`, the ability's effects are put on the body itself; by
// `spell`, spell3d casts it (through `world.rpg3d.mods.cast`, `channel` and `uncast`, `spell3d.rpg3d.ts`), aimed by
// `rpg3d.spell3d.ts`, every `Struck` of it naming the ability: a mob it lands on is struck the same way, and one cast on
// the hero itself comes to its `given` act, which puts the ability's effects on it; by `touch`, melee3d lands it as its move plays, with
// the weapon its class's `melee` names: on every mob its fist, shin or blade touches, or for an arcade weapon every one in
// front and in reach (through `world.rpg3d.mods.swung`, which hands the mob's `hit` a melee3d `Blow`), and as it starts
// the row's `foe` is the place of the mob it is thrown at, its target or the nearest within the definition's
// `target.lock` metres, or null: motion3d turns and carries the strike onto it (`reads.target`, its Warp).
//
// Guns. A class that gives a `gun` (`rpg3d.classes.ts`) holds that gun of the scene's guns3d sheet from the pick: its
// row's `gun` is `{ name }` and the rest guns3d's, which runs it each step through `world.rpg3d.mods` (`arm`, `run`,
// `pull`, `reload`, `carry`, `fed`; `guns3d.rpg3d.ts`). Its body plays the motion3d activity its gun's `stance` names
// and always faces the way the camera looks. The gun is carried in its `carries.aim` with the guard held, in
// `carries.run` while it runs, the trigger let go and no round gone in the last `raise` seconds, else in
// `carries.stand`. Its row's `aimUp` is the way the camera looks up, radians, within the rig's `aim.up` and
// `aim.down`, which the sheet's holder names as its `aim`. An ability delivered by `gun` plays no move of the body's:
// while the body plays a one-shot a key pressed (a roll, a hit, a skill) its key is held, and nothing is paid for it;
// while the gun plays a move (a reload), the rounds of the ability before are still going, or the gun has not yet seen
// that press's trigger let go (its `pressed` not back at 0, the step after its last round), it is dropped; with no
// round in the gun the reload starts and nothing is paid; one gas3d refuses is dropped; else its cost is paid, its
// cooldown put on, it is the one the row is `firing`, and the trigger is pulled. Each round that meets a body strikes
// it with that ability (`rpg3d.guns3d.ts`, the gun's `ability` word). The trigger is let go, and `firing` null again,
// once the ability's rounds have gone, the gun is empty or starts a move, or the body rolls, is hit or dies. The key
// its gun's `reload` names reloads it (guns3d's `reload`, which a full gun and one reloading refuse).
//
// Bows. A class that gives a `bow` (`rpg3d.classes.ts`) shoots that bow of archer3d's file from the pick, by the functions
// `world.rpg3d.mods` names archer3d for (`archer3d.rpg3d.ts`): its row's `bow` is `{ name }` and the rest archer3d's. It is
// taken out whenever it is away and the body is free, and the body always faces the way the camera looks. An ability
// delivered by `bow` plays no move of the body's: one press draws the bow, holds it the ability's `draw` seconds, and lets the
// arrow go, which strikes the body it meets with that ability (`rpg3d.archer3d.ts`). It is the one the row is `firing`
// meanwhile, and its cost is paid and its cooldown put on as the arrow leaves: a body that rolls, is hit or dies before then
// lets the bow down, and pays nothing. While one is `firing`, another's key is dropped.
//
// Targeting. What the hero can hit is what hitscan3d can hit (`world.hitscan3d.kinds`, a dead one off), but itself:
// every mob, whatever its kind. `target` is the id of the one the seat has picked, or null. The target key cycles it
// through those within the definition's `target.range` metres, nearest first. A bolt flies at it while it lives and
// is within the ability's range.
//
// Being struck. Its `hit` act takes a hitscan3d `Struck` naming the ability that struck it (a mob's bite). While a
// block plays (a motion whose name ends `block`) the blow does nothing; while it has the tag its definition's `ward`
// names, the blow does nothing and every effect granting that tag is taken off. Else gas3d puts that ability's
// effects on it, and while it lives it plays motion3d's `hit`. The step its health reaches 0, by a
// strike or an effect, it is `dead`: it plays motion3d's `die`, its keys and stick do nothing, and nothing targets
// it. Only rules strike it; a seat's `hit` changes nothing.
//
// `before` stands it once on the ground at its slot's start: on the place whose data says `start` in the nav3d
// graph the start's `graph` names (`stood`, below), else at the start's `pos`; facing the start's
// `yaw`, its look along it. Each step its look turns while `turning` is held, at the definition's `camera.turn`
// across and `tilt` up and down a second at full push, within `minPitch` and `maxPitch`. The stick is its want:
// kinematics3d's `want`, the way the stick points from the camera's yaw, as hard as it is pushed (the clip it
// plays says how fast); and motion3d's `drive`, which moves and plays the body by it.
//
// Talking is talk's (`rpg3d.talk.ts`), its row's `talking`, and walking up to a speaker is closeup3d's
// (`plugins/closeup3d`), whose seat it is: its row carries `closeup3d`, and closeup3d's offer of the word `speaker`
// (`rpg3d.closeup3d.ts`) gives the reach, the prompt and the camera's view. `talk()` uses the nearest speaker in reach
// who has something to say to it, or leaves the one it uses; `choose(i)` picks the choice `i` of what was said. From
// the use until the camera has eased back it stands, its camera is left alone, and its presses, its guard and its
// `target` do nothing. The use is over once neither a talk nor a service is open, once it dies, and, closeup3d's own,
// once the speaker is gone or out of reach. Its quests are quests'
// (`rpg3d.quests.ts`), stepped each step so each is done once its objectives are met.
//
// Trading. A talk that opens a service (talk's `vendor`, `trainer` and `enchanter` actions) leaves its row's
// `serving`; while it uses that speaker, `buy(i, count)` buys `count` of the vendor's i-th item,
// `sell(id)` sells a carried instance that is neither equipped nor on the quick bar, and `buyBack(i)` buys the i-th
// of its buyback back (`rpg3d.vendor.ts`); `learn(recipe)` learns one of the trainer's recipes (`rpg3d.crafting.ts`);
// `enchant(enchant, id)` has the enchanter put an enchant on a carried instance (`rpg3d.enchanting.ts`). `craft(recipe)`
// makes a known recipe within reach of its focus, served by no one; `leave()` closes the service, or, with none
// open, leaves the speaker.
//
// Death. Dead, `release()` raises it at its slot's start, as World of Warcraft's spirit healer raises a player at
// the graveyard: it is stood there again, and the definition's `release.effect`, a gas3d effect, put on it (its
// health back to a share of its most).
//
// Carrying, after Lyra's inventory, equipment and quick bar (`rpg3d.inventory.ts`, `rpg3d.equipment.ts`,
// `rpg3d.quickbar.ts`): its row's `inventory`, `equipment` and `quickbar`, the quick bar as many slots
// long as the `player` prefab gives. `slot(slot, id)` puts a carried instance in an empty slot of the bar and `unslot(slot)`
// empties one; `hold(slot)` makes a slot the one in the hands, its item equipped (-1 holds nothing). What is worn,
// not held, is equipped straight: `wear(id)` equips a carried instance with an `equippable` fragment that is neither
// on the bar nor equipped, and `takeOff(id)` takes it off. `drop(id)` throws an instance away, taken off the bar and
// unequipped first. Only rules add to its inventory. The abilities it has are its definition's `abilities` and those
// its equipment's ability sets grant (gas3d's `granted`).
//
// The acts are the page's keys:`stick(x, y)` (y down, as a stick reads), `turn(x, y)` (the right stick, the
// same), `fast(v)` and `guard(v)` (1 held, 0 let go), `press(key)`, a key pressed, buffered as above; `target()`,
// the next target; `look(dyaw, dpitch)` and `zoom(by)`, the wheel's pixels. A seat's message arrives from outside the program,
// so each refuses arguments of the wrong kind and writes nothing.
import type { Kind, Row, W } from '#engine/engine.ts'
import { def } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'
import type { Struck } from '#plugins/hitscan3d/hitscan3d.sim.ts'
import { take } from './rpg3d.mods.ts'
import { fragment, instanceOf, removeInstance, type Instance } from './rpg3d.inventory.ts'
import { equip, equippedFrom, unequip } from './rpg3d.equipment.ts'
import { addToSlot, removeFromSlot, setActive } from './rpg3d.quickbar.ts'
import { choose, serving, type Serving } from './rpg3d.talk.ts'
import { buy, buyBack, sell } from './rpg3d.vendor.ts'
import { craft, learn } from './rpg3d.crafting.ts'
import { enchant } from './rpg3d.enchanting.ts'
import { step as quests } from './rpg3d.quests.ts'
import { abilityOf, apply, blowAt, dispel, granted, blocked, commit, receive, step, tags, value } from './rpg3d.gas3d.ts'
import { classOf, classesOf, make } from './rpg3d.classes.ts'

// What it takes from motion3d, kinematics3d, nav3d and hitscan3d, each through `world.rpg3d.mods`
// (`rpg3d.mods.ts`).
const press = (me: Row, w: W, key: string, stick: number[]): boolean => take(w.world, 'press')(me, w, key, stick)
const drive = (me: Row, w: W, dt: number, stick: number[]) => take(w.world, 'drive')(me, w, dt, stick)
const activityOf = (w: W, me: Row, word: string) => take(w.world, 'activityOf')(w, me, word)
const motionOf = (w: W, a: any, name: string | null) => take(w.world, 'motionOf')(a, name)
const clipOf = (w: W, rig: any, name: string) => take(w.world, 'clipOf')(rig, name)
const playKind = (w: W, me: Row): string => take(w.world, 'playKind')(me)
const rigOf = (w: W, kind: string) => take(w.world, 'rigOf')(w, kind)
const nearest = (w: W, target: any, point: number[], me: Row) => take(w.world, 'nearest')(w, target, point, me)
const relative = (w: W, stick: number[], yaw: number): number[] => take(w.world, 'relative')(stick, yaw)
const graph = (w: W, name: string): { places: { data?: any; point: { at: number[] } }[] } => take(w.world, 'graph')(w, name)
const hittable = (w: W): { id: number }[] => take(w.world, 'hittable')(w)
// closeup3d's, whose seat the hero is (`closeup3d.rpg3d.ts`).
const use = (me: Row, w: W): boolean => take(w.world, 'use')(me, w)
const leave = (me: Row, w: W) => take(w.world, 'leave')(me, w)
const busy = (me: Row, w: W): boolean => take(w.world, 'busy')(me)
const using = (me: Row, w: W): number | null => take(w.world, 'using')(me)
const closeup = (me: Row, w: W, dt: number) => take(w.world, 'closeup')(me, w, dt)

// The gun its class holds (Guns, the header), or undefined.
const gunOf = (me: Row, w: W) => (me.data.class === null ? undefined : classOf(w, me.data.class).gun)

// The bow its class shoots (Bows, the header), or undefined.
const bowOf = (me: Row, w: W) => (me.data.class === null ? undefined : classOf(w, me.data.class).bow)

// The stances its draw key draws: its class's.
const weaponsOf = (me: Row, w: W): string[] => (me.data.class === null ? [] : classOf(w, me.data.class).weapons)

const wrap = (a: number) => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const finite = (...v: unknown[]) => v.every(x => typeof x === 'number' && Number.isFinite(x))
const way = (v: unknown) => typeof v === 'number' && Math.abs(v) <= 1

// The instance a seat named, when the row carries it.
const carried = (me: Row, id: unknown): Instance | undefined => (Number.isInteger(id) ? instanceOf(me, id as number) : undefined)
const isSlot = (me: Row, slot: unknown) => Number.isInteger(slot) && (slot as number) >= 0 && (slot as number) < me.data.quickbar.slots.length
const onBar = (me: Row, id: number) => me.data.quickbar.slots.includes(id)
// The speaker serving that service, while the hero lives and uses it.
const served = (me: Row, w: W, what: Serving['what']): Row | undefined => {
  const s = me.data.dead ? undefined : serving(w, me, what)
  return s && using(me, w) === s.id ? s : undefined
}

type Buffer ={ hold: number; cancel: Record<string, Record<string, number>> }

// The view turns while the right stick is held, whatever the body does.
function view(me: Row, dt: number, k: any) {
  const d = me.data
  if (d.turning[0] === 0 && d.turning[1] === 0) return
  const c = k.camera
  d.look = { ...d.look, yaw: wrap(d.look.yaw - d.turning[0] * c.turn * dt), pitch: clamp(d.look.pitch + d.turning[1] * c.tilt * dt, c.minPitch, c.maxPitch) }
}

// The body stood once on the ground at its slot's start, facing the start's yaw, its look along it: at the place
// whose data says `start` in the graph the start names, else at the start's `pos`.
function stood(me: Row, w: W) {
  const d = me.data
  const start = w.find('start', s => s.data.slot === d.seat).data
  const at: number[] = start.graph ? graph(w, start.graph).places.find(p => p.data?.start === true)!.point.at : start.pos
  // The triangles beneath feet set at the start's height, then stood on them.
  d.pos = nearest(w, { triangles: {} }, [at[0], at[1], at[2]], me)
  // On the ground, motion3d holds the body at the place it keeps (`along`): that place is the start's too.
  if (d.root !== null && typeof d.root !== 'string') d.along = [...d.pos]
  d.yaw = start.yaw
  d.look = { ...d.look, yaw: start.yaw }
  d.stood = true
}

// The share of itself the one-shot the body plays must have played before `key` may follow it: none while the
// body plays no one-shot that a key pressed (Buffer, the header).
function lockedUntil(me: Row, w: W, buffer: Buffer, key: string): number {
  const d = me.data
  const m = motionOf(w, activityOf(w, me, d.activity), d.motion)
  if (!m?.press || d.state !== 'act' || clipOf(w, rigOf(w, playKind(w, me)), d.clip).loop) return 0
  const c = buffer.cancel
  return c[m.press]?.[key] ?? c[m.press]?.['*'] ?? c['*']['*']
}

// The key held in the buffer handed to motion3d, once it may follow what plays; dropped once played or held
// past `hold` seconds.
function buffered(me: Row, w: W, dt: number, k: any) {
  const d = me.data
  const q = d.waiting
  if (!q) return
  const until = lockedUntil(me, w, k.buffer, q.key)
  const share = until > 0 ? d.clipT / clipOf(w, rigOf(w, playKind(w, me)), d.clip).dur : 1
  if (share < until) return
  if (act(me, w, q.key)) {
    d.waiting = null
    return
  }
  if (upperBusy(me, w)) return
  d.waiting = q.age + dt > k.buffer.hold ? null : { key: q.key, age: q.age + dt }
}

// Whether the upper half plays a one-shot of its own (a draw, a putting away, a shot), which holds the buffer
// as a body's one-shot does.
function upperBusy(me: Row, w: W): boolean {
  const d = me.data
  const m = d.upperActivity === null ? undefined : motionOf(w, activityOf(w, me, d.upperActivity), d.upperMotion)
  return !!m?.clips.length && typeof d.upper === 'string' && !clipOf(w, rigOf(w, playKind(w, me)), d.upper).loop
}

// A key played: the draw key draws or puts away `weapon`; the switch key with nothing drawn picks the next
// weapon; any other key is motion3d's. Whether it played.
function act(me: Row, w: W, key: string): boolean {
  const d = me.data
  const dealt = ability(me, w, key)
  if (dealt !== undefined) return dealt
  if (key === gunOf(me, w)?.reload) {
    take(w.world, 'reload')(me, w)
    return true
  }
  const weapons = weaponsOf(me, w)
  // A class that fights bare-handed has nothing to draw or switch.
  if (!weapons.length && (key === 'draw' || key === 'switch')) return true
  const next = weapons[(weapons.indexOf(d.weapon) + 1) % weapons.length]
  if (key === 'draw') return press(me, w, `draw.${d.weapon}`, d.stick)
  if (key !== 'switch') return press(me, w, key, d.stick)
  // No weapon in the hands, nor one being drawn or put away (the upper half's move carries none).
  const up = d.upperActivity === null ? undefined : motionOf(w, activityOf(w, me, d.upperActivity), d.upperMotion)
  if (!weapons.includes(up?.carry ?? '')) {
    d.weapon = next
    return true
  }
  // A weapon being drawn or put away: held until its stance is up, and switched from there.
  if (!press(me, w, 'switch', d.stick)) return false
  d.weapon = next
  return true
}

// The weapon whose stance is up, its own or its aim's: `weapons[i]` is aimed by `aims` where one names it
// (`aimOf`); none while no stance is up.
function stanceOf(me: Row, w: W, k: any): string | undefined {
  const u = me.data.upperMotion
  if (weaponsOf(me, w).includes(u)) return u
  return Object.entries(k.aimOf as Record<string, string>).find(([, aim]) => aim === u)?.[0]
}

// Every body the hero can hit now: hitscan3d's (`world.hitscan3d.kinds`, the dead ones off), but itself.
const targets = (me: Row, w: W): Row[] => hittable(w).filter(b => b.id !== me.id).map(b => w.get(b.id))

// The living body nearest the hero within `far` metres and in front of it, or undefined.
export function nearestAhead(me: Row, w: W, far: number): Row | undefined {
  const d = me.data
  const ahead = [math.sin(d.yaw), math.cos(d.yaw)]
  let near: Row | undefined, best = far
  for (const z of targets(me, w)) {
    const dx = z.data.pos[0] - d.pos[0], dz = z.data.pos[2] - d.pos[2]
    const gap = math.hypot(dx, dz)
    if (gap > best || dx * ahead[0] + dz * ahead[1] <= 0) continue
    near = z
    best = gap
  }
  return near
}

// The row's target while it is a living body within `range` metres, or undefined.
export function targetOf(me: Row, w: W, range: number): Row | undefined {
  const d = me.data
  if (d.target === null) return undefined
  const t = targets(me, w).find(z => z.id === d.target)
  if (!t) return undefined
  return math.hypot(t.data.pos[0] - d.pos[0], t.data.pos[2] - d.pos[2]) <= range ? t : undefined
}

// Where the body a `touch` ability is thrown at stands: its target, or else the nearest living body whichever way it
// faces, within the definition's `target.lock` metres; or null, as where it gives no `lock`.
function foeOf(me: Row, w: W): number[] | null {
  const d = me.data
  const lock = def(w, me.kind).target.lock
  if (typeof lock !== 'number') return null
  let near: Row | undefined, best = lock
  for (const z of targets(me, w)) {
    const gap = math.hypot(z.data.pos[0] - d.pos[0], z.data.pos[2] - d.pos[2])
    if (gap > best) continue
    near = z
    best = gap
  }
  const foe = targetOf(me, w, lock) ?? near
  return foe ? [...foe.data.pos] : null
}

// What it is casting let go of, a spell with it.
function uncast(me: Row, w: W) {
  me.data.casting = null
  if (me.data.spell?.name) take(w.world, 'uncast')(me)
}

// The blow (Blows, the header): on the step a move of the `fight` activity carries its clip's playhead past the
// moment its blow lands, the ability the body is `casting` is delivered.
function blow(me: Row, w: W, dt: number, was: { clip: unknown; t: number }) {
  const d = me.data
  if (!['fight', ...weaponsOf(me, w), gunOf(me, w)?.stance].includes(d.activity) || d.state !== 'act' || typeof d.clip !== 'string') return uncast(me, w)
  if (d.casting === null) return
  const ability = abilityOf(w, d.casting)
  const delivery = ability.delivery
  // One delivered by `touch` lands on what the swing meets, step by step, until its move is over.
  // An arcade swing lands all it will at once, and is over then.
  if ('touch' in delivery) {
    take(w.world, 'swung')(w, me, dt)
    if (d.struck.includes('landed')) d.casting = null
    return
  }
  // A spell is spell3d's till it has gone off or been dropped.
  if ('spell' in delivery) {
    take(w.world, 'channel')(me, w, dt)
    if (d.spell.name === null) d.casting = null
    return
  }
  const peak = blowAt(rigOf(w, playKind(w, me)), playKind(w, me), clipOf(w, rigOf(w, playKind(w, me)), d.clip).source)
  const from = was.clip === d.clip ? was.t : 0
  if (!(from < peak && d.clipT >= peak)) return
  const name: string = d.casting
  d.casting = null
  if ('self' in delivery) {
    receive(w, me, name, me.id)
    return
  }
  // One delivered by a gun is never cast: its rounds deliver it (`shoot`).
  if ('gun' in delivery) return
  throw new Error(`hero: ${name} is delivered by ${Object.keys(delivery).join(', ')}, which the hero does not do`)
}

// The step its health reaches 0, by a strike or an effect on it: `dead`, and its death played (motion3d's `die`).
function dies(me: Row, w: W) {
  const d = me.data
  if (d.dead || value(w, me, 'health') > 0) return
  d.dead = true
  uncast(me, w)
  d.waiting = null
  press(me, w, 'die', [0, 0])
}

// A key that is the press of one of its class's abilities, or one its equipment grants: whether it was dealt with.
// One gas3d says may not start is dropped; one that may is pressed to motion3d, and once its move plays, its cost and
// cooldown are paid and it is the one the body is `casting`.
function ability(me: Row, w: W, key: string): boolean | undefined {
  const name = [...classOf(w, me.data.class).abilities, ...granted(me)].find(a => abilityOf(w, a).press === key)
  if (name === undefined) return undefined
  if ('gun' in abilityOf(w, name).delivery) return shoot(me, w, name)
  if ('bow' in abilityOf(w, name).delivery) return aim(me, w, name)
  if (blocked(w, me, name) !== undefined) return true
  if ('touch' in abilityOf(w, name).delivery) me.data.foe = foeOf(me, w)
  const { delivery } = abilityOf(w, name)
  if (!('spell' in delivery ? take(w.world, 'cast')(me, w, delivery.spell, { ability: name }) : press(me, w, key, me.data.stick))) return false
  commit(w, me, name)
  me.data.casting = name
  return true
}

// Whether the body plays a one-shot a key pressed (a roll, a hit, a skill).
function acting(me: Row, w: W): boolean {
  const d = me.data
  const m = motionOf(w, activityOf(w, me, d.activity), d.motion)
  return !!m?.press && d.state === 'act' && typeof d.clip === 'string' && !clipOf(w, rigOf(w, playKind(w, me)), d.clip).loop
}

// The rounds a press of an ability delivered by a gun lets go.
function roundsOf(w: W, name: string): number {
  const delivery = abilityOf(w, name).delivery
  if (!('gun' in delivery)) throw new Error(`hero: ${name} is fired from a gun, and its delivery is not a gun's`)
  return delivery.gun.rounds
}

// A key of an ability a round delivers (Guns, the header): whether it was dealt with.
function shoot(me: Row, w: W, name: string): boolean {
  const d = me.data
  if (!gunOf(me, w)) throw new Error(`hero: the ${d.class} has ${name}, delivered by a gun, and its class gives no gun`)
  if (acting(me, w)) return false
  if (d.gun.act || d.firing !== null || d.gun.pressed > 0) return true
  if (!take(w.world, 'fed')(me, w)) {
    take(w.world, 'reload')(me, w)
    return true
  }
  if (blocked(w, me, name) !== undefined) return true
  commit(w, me, name)
  d.firing = name
  take(w.world, 'pull')(me, true, null)
  return true
}

// A key of an ability an arrow delivers (Bows, the header): whether it was dealt with.
function aim(me: Row, w: W, name: string): boolean {
  const d = me.data
  if (!bowOf(me, w)) throw new Error(`hero: the ${d.class} has ${name}, delivered by a bow, and its class gives no bow`)
  if (acting(me, w)) return false
  if (d.firing !== null || blocked(w, me, name) !== undefined) return true
  d.firing = name
  return true
}

// One step of the bow its class shoots (Bows, the header): taken out, drawn for the ability it is firing, and let go.
function archery(me: Row, w: W, dt: number) {
  const d = me.data
  const idle = d.dead || acting(me, w)
  if (d.firing !== null && idle) {
    take(w.world, 'lower')(me, w)
    d.firing = null
  }
  if (!idle && (d.bow.state ?? 'away') === 'away' && d.upperMotion === null) take(w.world, 'sling')(me, w)
  if (d.firing === null) return take(w.world, 'draw')(me, w, dt)
  const { delivery } = abilityOf(w, d.firing), shots: number = d.bow.shots ?? 0
  const held = !('bow' in delivery && d.bow.state === 'drawn' && d.bow.t >= delivery.bow.draw)
  take(w.world, 'nock')(me, held)
  take(w.world, 'draw')(me, w, dt)
  if (d.bow.shots === shots) return
  commit(w, me, d.firing)
  d.firing = null
}

// One step of the gun its class holds (Guns, the header): carried, run, and its trigger let go once the ability's
// rounds are gone.
function handle(me: Row, w: W, dt: number, gun: NonNullable<ReturnType<typeof gunOf>>, guard: boolean, stick: number[]) {
  const d = me.data
  const letGo = () => {
    take(w.world, 'pull')(me, false, null)
    d.firing = null
  }
  if (d.firing !== null && (d.dead || d.gun.act || acting(me, w))) letGo()
  const up = d.gun.held || d.gun.fired.some((f: { age: number }) => f.age < gun.raise)
  const running = d.fast && (stick[0] !== 0 || stick[1] !== 0) && !guard && !up
  take(w.world, 'carry')(me, w, running ? gun.carries.run : guard ? gun.carries.aim : gun.carries.stand)
  take(w.world, 'run')(me, w, dt)
  if (d.firing !== null && (d.gun.pressed >= roundsOf(w, d.firing) || !take(w.world, 'fed')(me, w))) letGo()
  // After the gun's kick has moved the look this step.
  const limits = rigOf(w, playKind(w, me)).aim
  d.aimUp = clamp(-d.look.pitch, -limits.down, limits.up)
}

export const hero: Kind = {
  before(me, _dt, w) {
    if (me.data.stood) return
    stood(me, w)
  },
  tick(me, dt, w) {
    const d = me.data
    if (!d.stood) return
    const k = def(w, me.kind)
    // No class picked yet: it stands where it is.
    if (d.class === null) {
      d.want = [0, 0]
      drive(me, w, dt, [0, 0])
      return
    }
    step(w, me, dt)
    dies(me, w)
    quests(w, me)
    const gun = gunOf(me, w), bow = bowOf(me, w)
    if (gun) take(w.world, 'arm')(me, w)
    // The use of a speaker is over once it has neither a talk nor a service open, or is dead.
    if (using(me, w) !== null && (d.dead || (d.talking === null && d.serving === null))) leave(me, w)
    closeup(me, w, dt)
    const held = busy(me, w)
    if (!held) view(me, dt, k)
    // Dead, it plays out its death and is driven by nothing.
    if (d.dead) {
      d.want = [0, 0]
      drive(me, w, dt, [0, 0])
      if (gun) handle(me, w, dt, gun, false, [0, 0])
      if (bow) archery(me, w, dt)
      return
    }
    // Using a speaker it stands: no stick, no guard, and nothing pressed.
    const stick = held ? [0, 0] : d.stick
    const guard = !held && d.guard
    if (held) d.waiting = null
    const [wx, wz] = relative(w, stick, d.look.yaw)
    // With an aim up the legs keep the way they face, and strafe, turned only as far as keeps the aim within the
    // rig's `aim.across` of them; with the guard held, or a gun in the hands, they face the look; else they turn
    // the way they go.
    const limits = rigOf(w, playKind(w, me)).aim
    if (!limits) throw new Error(`hero: the rig of ${playKind(w, me)} gives no aim limits`)
    const across = wrap(d.look.yaw - d.yaw)
    const aiming = Object.values(k.aimOf).includes(d.upperMotion)
    d.weapon = stanceOf(me, w, k) ?? d.weapon
    d.face = aiming ? (Math.abs(across) > limits.across ? wrap(d.look.yaw - Math.sign(across) * limits.across) : d.yaw) : guard || gun || bow ? d.look.yaw : null
    d.want = [wx, wz]
    // Aimed the way the camera looks: along its yaw, and down by its pitch within the rig's `aim.up` and `aim.down`.
    const up = clamp(-d.look.pitch, -limits.down, limits.up)
    d.aim = [math.sin(d.look.yaw) * math.cos(up), math.sin(up), math.cos(d.look.yaw) * math.cos(up)]
    // The guard held raises a block or an aim whenever one may come up, and let go lowers it.
    press(me, w, guard ? 'guard' : 'unguard', stick)
    buffered(me, w, dt, k)
    const was = { clip: d.clip, t: d.clipT }
    drive(me, w, dt, stick)
    blow(me, w, dt, was)
    if (gun) handle(me, w, dt, gun, guard, stick)
    if (bow) archery(me, w, dt)
  },
  acts: {
    stick(me, _w, _seat, x: unknown, y: unknown) {
      if (way(x) && way(y)) me.data.stick = [x, 0 - (y as number)]
    },
    turn(me, _w, _seat, x: unknown, y: unknown) {
      if (way(x) && way(y)) me.data.turning = [x, y]
    },
    fast(me, _w, _seat, v: unknown) {
      if (v === 0 || v === 1) me.data.fast = v === 1
    },
    guard(me, _w, _seat, v: unknown) {
      if (v === 0 || v === 1) me.data.guard = v === 1
    },
    press(me, w, _seat, key: unknown) {
      const d = me.data
      if (typeof key !== 'string' || !d.stood || busy(me, w)) return
      d.waiting = { key, age: 0 }
    },
    // Struck (hitscan3d's `Struck`, naming the ability that struck it and the row it was by): the ability's effects
    // put on it, and, while it lives, its `hit` played; at 0 health it dies. Only rules strike: a seat's message
    // changes nothing.
    hit(me, w, seat, struck: unknown) {
      const d = me.data
      const s = struck as Struck
      if (seat >= 0 || d.dead || !d.gas || typeof s.ability !== 'string') return
      // A block up turns the blow aside, and a ward takes it and is spent.
      if (typeof d.motion === 'string' && d.motion.endsWith('block')) return
      if (tags(w, me).includes(def(w, me.kind).ward)) return dispel(w, me, def(w, me.kind).ward)
      receive(w, me, s.ability, s.by)
      if (value(w, me, 'health') > 0) press(me, w, 'hit', d.stick)
      else dies(me, w)
    },
    // A spell of its own cast on itself (spell3d's), naming the ability: its effects put on it.
    given(me, w, seat, struck: unknown) {
      const { ability } = struck as Struck
      if (seat < 0 && !me.data.dead && typeof ability === 'string') receive(w, me, ability, me.id)
    },
    target(me, w) {
      const d = me.data
      if (!d.stood || busy(me, w)) return
      const range = def(w, me.kind).target.range
      // The living mobs within range, nearest first; the one after the target, or the nearest.
      const near = targets(me, w)
        .map(z => ({ z, gap: math.hypot(z.data.pos[0] - d.pos[0], z.data.pos[2] - d.pos[2]) }))
        .filter(o => o.gap <= range)
        .sort((a, b) => a.gap - b.gap || a.z.id - b.z.id)
        .map(o => o.z.id)
      if (!near.length) {
        d.target = null
        return
      }
      const i = near.indexOf(d.target)
      d.target = near[(i + 1) % near.length]
    },
    // A class picked (Classes, the header): once, before anything else.
    pickClass(me, w, _seat, name: unknown) {
      const d = me.data
      if (d.class !== null || typeof name !== 'string' || !(name in classesOf(w)) || !d.stood) return
      make(w, me, name)
      d.waiting = { key: 'draw', age: 0 }
    },
    // Talking (Talking, the header).
    talk(me, w) {
      const d = me.data
      if (!d.stood || d.dead) return
      if (using(me, w) !== null) return leave(me, w)
      use(me, w)
    },
    choose(me, w, _seat, i: unknown) {
      if (!Number.isInteger(i) || me.data.talking === null || using(me, w) === null) return
      choose(w, me, i as number)
    },
    // Trading (Trading, the header): each with the speaker serving it that service.
    buy(me, w, _seat, i: unknown, count: unknown) {
      const v = served(me, w, 'vendor')
      if (v && Number.isInteger(i) && Number.isInteger(count)) buy(w, me, v, i as number, count as number)
    },
    sell(me, w, _seat, id: unknown) {
      const v = served(me, w, 'vendor')
      const i = carried(me, id)
      if (v && i && !equippedFrom(me, i.id) && !onBar(me, i.id)) sell(w, me, v, i.id)
    },
    buyBack(me, w, _seat, i: unknown) {
      if (served(me, w, 'vendor') && Number.isInteger(i)) buyBack(me, i as number)
    },
    learn(me, w, _seat, recipe: unknown) {
      const t = served(me, w, 'trainer')
      if (t && typeof recipe === 'string') learn(w, me, t, recipe)
    },
    craft(me, w, _seat, recipe: unknown) {
      if (typeof recipe === 'string' && !me.data.dead) craft(w, me, recipe)
    },
    enchant(me, w, _seat, name: unknown, id: unknown) {
      const e = served(me, w, 'enchanter')
      if (e && typeof name === 'string' && Number.isInteger(id)) enchant(w, me, e, name, id as number)
    },
    leave(me, w) {
      if (me.data.serving !== null) me.data.serving = null
      else leave(me, w)
    },
    // Dead, it gets up again at its slot's start, as World of Warcraft's spirit healer raises a player at the
    // graveyard (Death, the header).
    release(me, w) {
      const d = me.data
      if (!d.dead) return
      const k = def(w, me.kind)
      d.dead = false
      d.stood = false
      d.target = null
      d.talking = null
      d.serving = null
      apply(w, me, k.release.effect, me.id)
    },
    // What it carries (Carrying, the header). Each names an inventory instance by its id, or a quick bar slot.
    wear(me, w, _seat, id: unknown) {
      const i = carried(me, id)
      if (!i || me.data.dead || equippedFrom(me, i.id) || onBar(me, i.id)) return
      const e = fragment(w, i.definition, 'equippable')
      if (e) equip(w, me, e.equipment, i.id)
    },
    takeOff(me, w, _seat, id: unknown) {
      const i = carried(me, id)
      if (!i || me.data.dead || onBar(me, i.id) || !equippedFrom(me, i.id)) return
      unequip(w, me, i.id)
    },
    slot(me, w, _seat, slot: unknown, id: unknown) {
      const i = carried(me, id)
      if (!i || !isSlot(me, slot) || equippedFrom(me, i.id) || onBar(me, i.id)) return
      addToSlot(w, me, slot as number, i.id)
    },
    unslot(me, w, _seat, slot: unknown) {
      if (!isSlot(me, slot) || me.data.dead) return
      removeFromSlot(w, me, slot as number)
    },
    hold(me, w, _seat, slot: unknown) {
      if (me.data.dead || !(slot === -1 || isSlot(me, slot))) return
      setActive(w, me, slot as number)
    },
    drop(me, w, _seat, id: unknown) {
      const i = carried(me, id)
      if (!i || me.data.dead) return
      const at = me.data.quickbar.slots.indexOf(i.id)
      if (at >= 0) removeFromSlot(w, me, at)
      if (equippedFrom(me, i.id)) unequip(w, me, i.id)
      removeInstance(me, i.id)
    },
    look(me, w, _seat, dyaw: unknown, dpitch: unknown) {
      if (!finite(dyaw, dpitch) || busy(me, w)) return
      const c = def(w, me.kind).camera
      const l = me.data.look
      me.data.look = { ...l, yaw: wrap(l.yaw + (dyaw as number)), pitch: clamp(l.pitch + (dpitch as number), c.minPitch, c.maxPitch) }
    },
    zoom(me, w, _seat, by: unknown) {
      if (!finite(by) || busy(me, w)) return
      const c = def(w, me.kind).camera
      const l = me.data.look
      me.data.look = { ...l, dist: clamp(l.dist * math.exp((by as number) * c.zoom), c.minDist, c.maxDist) }
    },
  },
}
