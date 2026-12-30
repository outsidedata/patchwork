// The strips of gpuparticle3d's ribbons (particle3d's `ribbon`): for each running effect and each layer of it
// drawn as a ribbon, its particles in the order they were thrown. The CPU knows each particle's slot, when it is
// born and when it dies, so it keeps the order here and hands the GPU each slot's neighbours, reading nothing back.
//
//   join(of, layer, slot, born)   a particle put in the strip of the effect `of` and the layer at the offset
//                                 `layer` in the table; `born` is the time its age counts from.
//   leave(slot)                   a particle whose slot is freed taken out; a slot in no strip is passed over.
//   links(every)                  four numbers a slot, up to the highest in a strip: the slot of the particle
//                                 thrown before it and of the one thrown after, NONE for none, whether it is
//                                 joined to the one after (1 or 0), and 0. Two born more than twice the
//                                 layer's `every(layer)` apart are not joined; an `every` of undefined joins all.
//   clear()                       every strip let go.
//   changed                       true when a strip is not what it was at the last `links`.
import { NONE } from './layout.ts'

type Strand = { slot: number; born: number }

export class Strands {
  changed = false
  private strips = new Map<object, Map<number, Strand[]>>()
  private held = new Map<number, { of: object; layer: number }>() // the strip each slot is in

  join(of: object, layer: number, slot: number, born: number) {
    let layers = this.strips.get(of)
    if (!layers) this.strips.set(of, (layers = new Map()))
    let strip = layers.get(layer)
    if (!strip) layers.set(layer, (strip = []))
    // oldest first; those born together stay in the order thrown
    let i = strip.length
    while (i > 0 && strip[i - 1].born > born) i--
    strip.splice(i, 0, { slot, born })
    this.held.set(slot, { of, layer })
    this.changed = true
  }

  leave(slot: number) {
    const held = this.held.get(slot)
    if (!held) return
    this.held.delete(slot)
    const layers = this.strips.get(held.of)!, strip = layers.get(held.layer)!
    strip.splice(strip.findIndex(s => s.slot === slot), 1)
    if (!strip.length) layers.delete(held.layer)
    if (!layers.size) this.strips.delete(held.of)
    this.changed = true
  }

  links(every: (layer: number) => number | undefined): Float32Array {
    let top = 0
    for (const slot of this.held.keys()) if (slot >= top) top = slot + 1
    const out = new Float32Array(top * 4)
    for (const layers of this.strips.values())
      for (const [layer, strip] of layers) {
        const e = every(layer), gap = e === undefined ? Infinity : 2 * e + 1e-6
        strip.forEach(({ slot, born }, i) => {
          const next = strip[i + 1]
          out.set([strip[i - 1]?.slot ?? NONE, next?.slot ?? NONE, next && next.born - born <= gap ? 1 : 0, 0], slot * 4)
        })
      }
    this.changed = false
    return out
  }

  clear() {
    this.strips.clear()
    this.held.clear()
    this.changed = true
  }
}
