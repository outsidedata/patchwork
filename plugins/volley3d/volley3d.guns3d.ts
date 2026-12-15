// volley3d's mod for guns3d (`addons/scenemanager`'s mods), the server's. Named in `world.guns3d.mods.behaviors`,
// `behaviors()` delivers:
//   volley  flight: `{ pattern, range, release }`: the round is a launched one, a rocket or a grenade, that flies on
//           its own after it leaves the gun: an entry of volley3d's ledger (`fire`, `volley3d.sim.ts`), of the
//           pattern `pattern` of `world.volley3d.patterns`, flown, met, splashed and drawn by volley3d from then on.
//           `release` is the gun's own: its shot clip's release as its kit writes it (`{ seconds, at }`, the item's
//           sidecar's clip `release`), the moment the clip hands the round on and where the round's zero stands then,
//           in the kit's frame (x the gun's right, y toward the muzzle, z up, metres). The clip flies the gun's own
//           round up the tube until then and hides it at that moment; the entry waits as long (volley3d's `wait`) and
//           leaves from that point, so one round is seen, handed from the gun to the flight. The point is put in the
//           world as the gun stands down its sights: the gun's sights word's `point` at the holder's eye (guns3d's
//           `sight`), the kit's axes along the line down the sights (y along it, x to its right, level, z up from
//           both). Its way is from there to what the round's line meets within `range` metres (volley3d's `shoot`
//           asked, hurting nothing), else to the line's end at `range`, so it flies to what the reticle covers. The
//           holder is passed through, and what it meets is hurt with the gun's `damage` (the `hurt` guns3d hands, its
//           `by` the holder); `[from, n]` names it as the holder's row and its count of shots. It meets nothing at
//           once, so `fly` hands back undefined, and guns3d draws its line out to `range`.
// A held gun with a volley word and no sights word throws, naming it: the release is placed down its sights. A gun of
// guns3d's second path, on a mount (a turret's, `tanks3d.guns3d.ts`), has no sights and no clip: its round leaves from
// where its aim word's line starts, the muzzle, along the line (which is what it covers: the line starts where the round
// does), at once, or `release.seconds` after it is fired when the word gives a `release`. A muzzle already touching what
// it is aimed at still has its way.
import type { W } from '#engine/engine.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { sight, type Behavior, type Ctx, type Gun, type Line } from '#plugins/guns3d/guns3d.sim.ts'
import { fire, type Hurt, type Shoot } from './volley3d.sim.ts'

const unit = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// What the round's line covers: the first thing it meets within `range`, else its end there.
function aimed(w: W, line: Line, range: number, skip: number[]): number[] {
  const shoot = mod<Shoot>(w.world, 'volley3d', 'shoot')
  const met = shoot?.(w, line.from, line.dir, range, { skip })
  return met ? met.point : line.from.map((v, i) => v + line.dir[i] * range)
}

// The gun's point its sights word looks down, in the kit's frame: a held gun's, whose points and sights it has.
function sightPoint(c: Ctx): number[] {
  const entry = c.entry as Gun
  const words = Object.values(entry.words.sights ?? {}) as { point: string }[]
  if (!words.length) throw new Error(`volley3d: the gun ${c.name} launches its round from its release placed down its sights, and it gives no sights word`)
  return entry.points[words[0].point].at
}

const volley: Behavior = {
  fly(c: Ctx, line: Line, hurt: Hurt) {
    const { pattern, range, release } = c.numbers
    const skip = [c.me.id]
    if (c.at !== 'gun') {
      fire(c.w, pattern, line.from, unit(line.dir), { from: c.me.id, n: c.gun.shots, skip, hurt, wait: release?.seconds ?? 0 })
      return undefined
    }
    const down = sight(c.w, c.me)
    // the kit's axes down the sights: y along the line, x to its right and level, z up from both
    const y = unit(down.dir)
    const x = unit(cross(y, [0, 1, 0]))
    const z = cross(x, y)
    const s = sightPoint(c)
    const off = [0, 1, 2].map(i => release.at[i] - s[i])
    const at = [0, 1, 2].map(i => down.from[i] + x[i] * off[0] + y[i] * off[1] + z[i] * off[2])
    const dir = unit(aimed(c.w, line, range, skip).map((v, i) => v - at[i]))
    fire(c.w, pattern, at, dir, { from: c.me.id, n: c.gun.shots, skip, hurt, wait: release.seconds })
    return undefined
  },
}

export const behaviors = () => ({ volley })
