// postprocess3d's own mod for itself: the words `dof`, `aberration`, `vignette` and `dither`. A scene that
// names `postprocess3d` in `world.postprocess3d.mods.behaviors` has them.
//
//   dof         depth of field, on the light. `focus`, the metres in front of the camera that are sharp;
//               `range`, the metres each side of it that stay sharp; `falloff`, the metres past those by
//               which the blur is full; `blur`, the full blur's radius, a share of the frame's height;
//               `samples`, the places round a pixel it reads, on a spiral. A place counts where its own
//               blur reaches the pixel. One farther off than the pixel blurs no wider than the pixel does,
//               so what is behind never runs over what is sharp, and what is in front does.
//   aberration  a lens that bends each colour its own way, on the screen's colours. `shift`, how far red is
//               moved out and blue in, a share of the way from the middle of the frame: nothing at the
//               middle, most at the corners.
//   vignette    the corners darkened, on the screen's colours. `radius`, where it starts, a share of the way
//               from the middle to a corner; `strength`, how much of the light a corner loses.
//   dither      the PlayStation's frame, on the screen's colours: an ordered dither over too few colours, at
//               too few pixels, each a hard square. `bits`, the bits each of red, green and blue keeps: the
//               PlayStation's 15-bit colour keeps 5. `matrix`, the 4×4 ordered dither, 16 offsets in steps of
//               1/255 of full scale, row by row from the canvas's top left: what is added to each pixel by
//               where it falls in its 4×4 tile before its colour is cut down to `bits`. The PlayStation's is
//               [-4, 0, -3, 1,  2, -2, 3, -1,  -3, 1, -4, 0,  3, -1, 2, -2]. `ratio`, the pixels drawn per
//               canvas pixel while it is on, so the tile is 4 drawn pixels and each is shown as a hard
//               square: 0.25 draws a 1280×720 canvas at 320×180. Left out, the resolution is render3d's own.
//               Each channel is rounded to 8 bits, the pixel's offset added and the sum held between 0 and
//               255, then cut to `bits`: its whole steps of 256 / 2^bits, the top step shown as full scale,
//               as the PlayStation's GPU dithered the 24-bit colour it had lit a pixel with before writing
//               it to its 15-bit frame buffer. With every offset 0 it is a plain cut to `bits`.
import { Shaded, type Behavior, type Field, type Slide } from './postprocess3d.plugin.ts'

const number = (says: string, ok: (v: number) => boolean, slide: Slide): Field =>
  ({ says, slide, ok: v => typeof v === 'number' && Number.isFinite(v) && ok(v) })

const dof: Behavior = {
  stage: 'light',
  fields: {
    focus: number('metres above 0', v => v > 0, [0.1, 60, 0.1]),
    range: number('metres, 0 or more', v => v >= 0, [0, 20, 0.1]),
    falloff: number('metres above 0', v => v > 0, [0.1, 60, 0.1]),
    blur: number('a share of the frame\'s height from 0 to 0.1', v => v >= 0 && v <= 0.1, [0, 0.1, 0.001]),
    samples: number('a whole number from 8 to 128', v => Number.isInteger(v) && v >= 8 && v <= 128, [8, 128, 1]),
  },
  make: (numbers, render3d) => new Shaded(render3d, numbers, /* glsl */ `
uniform float focus;
uniform float range;
uniform float falloff;
uniform float blur;
uniform int samples;
// how many pixels round itself what stands \`away\` metres off is blurred over
float spread(float away) { return clamp((abs(away - focus) - range) / falloff, 0.0, 1.0) * blur * size.y; }
void main() {
  vec4 c = texture2D(tColor, vUv);
  float here = metres(vUv), mine = spread(here);
  vec3 sum = c.rgb;
  float count = 1.0;
  for (int i = 0; i < samples; i++) {
    float r = sqrt((float(i) + 0.5) / float(samples)) * blur * size.y;
    float a = float(i) * 2.39996323;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * r / size;
    float there = metres(uv), its = spread(there);
    if (there > here) its = min(its, mine);
    // a place whose blur falls short adds the mean so far, which leaves the mean as it is
    sum += mix(sum / count, texture2D(tColor, uv).rgb, smoothstep(r - 0.5, r + 0.5, its));
    count += 1.0;
  }
  gl_FragColor = vec4(sum / count, c.a);
}`),
}

const aberration: Behavior = {
  stage: 'screen',
  fields: { shift: number('a share of the way from the middle from 0 to 0.1', v => v >= 0 && v <= 0.1, [0, 0.1, 0.0005]) },
  make: (numbers, render3d) => new Shaded(render3d, numbers, /* glsl */ `
uniform float shift;
void main() {
  vec2 off = vUv - 0.5;
  vec4 c = texture2D(tColor, vUv);
  gl_FragColor = vec4(texture2D(tColor, 0.5 + off * (1.0 - shift)).r, c.g, texture2D(tColor, 0.5 + off * (1.0 + shift)).b, c.a);
}`),
}

const vignette: Behavior = {
  stage: 'screen',
  fields: {
    radius: number('a share of the way to a corner from 0 to under 1', v => v >= 0 && v < 1, [0, 0.99, 0.01]),
    strength: number('from 0 to 1', v => v >= 0 && v <= 1, [0, 1, 0.01]),
  },
  make: (numbers, render3d) => new Shaded(render3d, numbers, /* glsl */ `
uniform float radius;
uniform float strength;
void main() {
  vec4 c = texture2D(tColor, vUv);
  // 0 at the middle, 1 at a corner
  float away = length(vUv - 0.5) * 1.41421356;
  gl_FragColor = vec4(c.rgb * (1.0 - strength * smoothstep(radius, 1.0, away)), c.a);
}`),
}

const dither: Behavior = {
  stage: 'screen',
  fields: {
    bits: number('a whole number from 1 to 8', v => Number.isInteger(v) && v >= 1 && v <= 8, [1, 8, 1]),
    matrix: { says: '16 numbers', ok: v => Array.isArray(v) && v.length === 16 && v.every(Number.isFinite) },
    ratio: { ...number('above 0', v => v > 0, [0.125, 1, 0.125]), optional: true },
  },
  ratio: numbers => numbers.ratio,
  make: (numbers, render3d) => new Shaded(render3d, numbers, /* glsl */ `
uniform float levels;
uniform float matrix[16];
void main() {
  vec4 c = texture2D(tColor, vUv);
  // The pixel's place in its 4×4 tile, counted from the top left as the matrix is.
  int x = int(mod(floor(gl_FragCoord.x), 4.0));
  int y = int(mod(floor(size.y - gl_FragCoord.y), 4.0));
  float offset = matrix[y * 4 + x];
  vec3 c8 = clamp(floor(clamp(c.rgb, 0.0, 1.0) * 255.0 + 0.5) + offset, 0.0, 255.0);
  vec3 q = floor(c8 / (256.0 / levels));
  gl_FragColor = vec4(q / (levels - 1.0), c.a);
}`, n => ({ levels: 2 ** n.bits, matrix: n.matrix })),
}

export const behaviors = (): Record<string, Behavior> => ({ dof, aberration, vignette, dither })
