// The OSD. A scene has it with one line, `world.drone3d.osd: true`, and gives nothing else: how it looks and where it is
// are here. `drone3d.plugin.ts` draws it each frame over the middle of the picture, for the drone render3d's camera flies on
// (`follow`). It is as big in a picture of another height as it is in one 720 tall, by that height's share.
//
// It is part of the picture: it is drawn on a canvas that is never on the page, as many pixels as render3d's, and that canvas
// covers the frame in render3d's overlay. The overlay is drawn before the effects on the screen's colours, so whatever they do
// to the picture, the bad signal's static and sliding lines, they do to the OSD.
//
// On the left is the drone's speed in km/h, on the right its height in metres (its `pos`'s y), and between them a line, the
// horizon. With the drone level the line is flat and midway between the numbers. It tilts against the drone's roll, and goes
// up as the nose goes down, `RISE` a degree. The numbers stay where they are, and so does the crosshair, at the picture's
// middle, over the line.
//
// With realistic modeling its battery is under them, near the picture's foot: the volts of a cell, LOW BATTERY while it is low, the
// amps, and the mAh used.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'

const TALL = 720 // the canvas height every size here is for
const LINE = 170 // half the line's length
const NUMBERS = 200 // how far from the middle each number starts
const FOOT = 270 // how far under the middle the battery's line is
const CROSS = [6, 18] // the crosshair's four arms, from and to how far from the middle
const RISE = 4 // the line's way for each degree of pitch: straight up or down, it is at the picture's edge
const FONT = 'bold 26px Menlo, Consolas, monospace'
const WHITE = '#ffffff', EDGE = '#000000'

/** The horizon as a drone turned `rot` sees it: the line's `tilt`, radians clockwise on the screen, and the nose's `pitch`,
 *  degrees over the horizon. */
export function horizon([x, y, z, w]: number[]) {
  // the world's up in the drone's own axes, its right +X, its top +Y and its nose −Z
  const right = 2 * (x * y + z * w), top = 1 - 2 * (x * x + z * z), nose = -2 * (y * z - x * w)
  return { tilt: Math.atan2(right, top), pitch: (Math.asin(Math.max(-1, Math.min(1, nose))) * 180) / Math.PI }
}

/** The OSD drawn about the pen's origin. */
export function drawOsd(g: CanvasRenderingContext2D, { pos, rot, vel, flight }: { pos: number[]; rot: number[]; vel: number[]; flight?: { cell: number; low: boolean; amps: number; used: number } | null }) {
  const { tilt, pitch } = horizon(rot)
  g.lineJoin = 'round'
  g.save()
  g.rotate(tilt)
  g.beginPath()
  g.moveTo(-LINE, pitch * RISE)
  g.lineTo(LINE, pitch * RISE)
  g.restore()
  const [from, to] = CROSS
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    g.moveTo(x * from, y * from)
    g.lineTo(x * to, y * to)
  }
  for (const [width, colour] of [[6, EDGE], [3, WHITE]] as const) {
    g.lineWidth = width
    g.strokeStyle = colour
    g.stroke()
  }
  g.font = FONT
  g.textBaseline = 'middle'
  g.lineWidth = 5
  g.strokeStyle = EDGE
  g.fillStyle = WHITE
  const speed = `${Math.round(Math.hypot(...vel) * 3.6)} KMH`, height = `${Math.round(pos[1])} M`
  const write = (text: string, x: number, y: number, align: CanvasTextAlign) => {
    g.textAlign = align
    g.strokeText(text, x, y)
    g.fillText(text, x, y)
  }
  write(speed, -NUMBERS, 0, 'right')
  write(height, NUMBERS, 0, 'left')
  if (!flight) return
  write(`${flight.cell.toFixed(2)}V`, -NUMBERS, FOOT, 'right')
  if (flight.low) write('LOW BATTERY', 0, FOOT, 'center')
  write(`${Math.round(flight.amps)}A ${Math.round(flight.used * 1000)}MAH`, NUMBERS, FOOT, 'left')
}

/** `canvas` as a picture over the whole frame, wherever the camera looks. */
function covering(T: typeof THREE, canvas: HTMLCanvasElement) {
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.minFilter = T.LinearFilter
  texture.generateMipmaps = false
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: { osd: { value: texture } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D osd;\nvarying vec2 vUv;\nvoid main() {\n  gl_FragColor = texture2D(osd, vUv);\n  #include <colorspace_fragment>\n}',
    transparent: true,
    depthTest: false,
    depthWrite: false,
  }))
  mesh.frustumCulled = false
  return { canvas, texture, mesh }
}

export function osd() {
  let shown: ReturnType<typeof covering> | undefined
  const close = () => {
    shown?.mesh.removeFromParent()
    shown?.mesh.geometry.dispose()
    shown?.mesh.material.dispose()
    shown?.texture.dispose()
    shown = undefined
  }
  return {
    /** `drone` is the row the camera flies on, or undefined while it flies on none. */
    draw({ render3d, wire }: Plugins, drone?: Record<string, any>) {
      if (!wire.scene.world!.drone3d.osd) return close()
      if (!render3d.canvas || typeof document === 'undefined') return // no page to draw on, as on node
      if (!shown) {
        shown = covering(render3d.THREE, document.createElement('canvas'))
        render3d.overlay.scene.add(shown.mesh)
      }
      const { canvas, texture } = shown, { width, height } = render3d.canvas
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        texture.dispose() // on the GPU it keeps the size it was first given
      }
      const g = canvas.getContext('2d')!, k = height / TALL
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, width, height)
      g.setTransform(k, 0, 0, k, width / 2, height / 2)
      if (drone) drawOsd(g, drone as Parameters<typeof drawOsd>[1])
      texture.needsUpdate = true
    },
    close,
  }
}
