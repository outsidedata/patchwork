// A Poly Haven HDRI (polyhaven.com, CC0) for a game's bake: `hdri(cache, name, size, out)` is the
// panorama `name` (its Poly Haven id) at `size` (`1k`, `2k`, `4k`…), a Radiance `.hdr`, downloaded
// once into `<cache>/polyhaven-hdris/<name>_<size>.hdr` and copied from there to `out`, which the
// game's catalogue names as a `.hdr` texture entry.
import fs from 'node:fs'
import path from 'node:path'

export const hdri = async (cache: string, name: string, size: string, out: string): Promise<string> => {
  const kept = path.join(cache, 'polyhaven-hdris', `${name}_${size}.hdr`)
  if (!fs.existsSync(kept)) {
    const url = `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/${size}/${name}_${size}.hdr`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`hdri ${name}: ${res.status} from ${url}`)
    fs.mkdirSync(path.dirname(kept), { recursive: true })
    fs.writeFileSync(kept, Buffer.from(await res.arrayBuffer()))
  }
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.copyFileSync(kept, out)
  return out
}
