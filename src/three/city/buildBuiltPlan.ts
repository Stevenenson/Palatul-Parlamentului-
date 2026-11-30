import {
  CanvasTexture,
  Float32BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LinearFilter,
  Mesh,
  ShaderMaterial,
  Vector2,
} from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { UNIRII_AXIS } from '../../content/city'
import { terrainHeight } from '../../history/stage/oldSite'
import { PALACE, TERRACES, VOLUMES } from '../palace/massing'
import type { CityData } from './buildCity'
import type { NewerTest, PastData } from './era'

/**
 * "What was built", drawn over the old neighbourhood like a superimposition plan on tracing paper:
 * the old fabric stays underneath, and the new work is drawn in red, the way architects mark a project
 * on a survey of what exists.
 *
 * - the palace: bold outline of its ground floor, a thin line just inside it, its upper volumes and
 *   terraces in thin line (a roof plan), and dense 45° hatching (poché);
 * - the Civic Centre blocks and the cathedral: medium outline and lighter hatching;
 * - the new boulevards: only their two edges;
 * - the composition axis: a dash-dot centre line;
 * - the cleared area: a dashed limit (our approximation, so it carries no figure).
 *
 * Every line lies on the old hill (`terrainHeight`), so the plan sits on the ground it replaced.
 * On request it draws itself line by line (`reveal`), then the hatching fades in.
 */

const RED = new Color('#b8321c')
/** How far above the old ground the lines and the hatching lie, in metres. */
const LINE_LIFT = 0.7
const HATCH_LIFT = 0.45
/** Lines are cut into short pieces so they follow the hill. */
const STEP = 6
/** Metres per pixel of the hatching mask. */
const MASK_RES = 1.5

type P = [number, number]

const ringOf = (flat: number[]): P[] => {
  const out: P[] = []
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i] / 10, flat[i + 1] / 10])
  return out
}

const rect = (r: { x0: number; x1: number; z0: number; z1: number }, inset = 0): P[] => [
  [r.x0 + inset, r.z0 + inset],
  [r.x1 - inset, r.z0 + inset],
  [r.x1 - inset, r.z1 - inset],
  [r.x0 + inset, r.z1 - inset],
]

/** A set of line pieces of one weight, draped on the hill; one draw call. */
class Pen {
  positions: number[] = []

  /** A polyline (closed or not), cut into short draped pieces. */
  path(points: P[], closed: boolean) {
    const n = closed ? points.length : points.length - 1
    for (let k = 0; k < n; k++) this.segment(points[k], points[(k + 1) % points.length])
  }

  segment(a: P, b: P) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const steps = Math.max(1, Math.ceil(length / STEP))
    for (let s = 0; s < steps; s++) {
      const f0 = s / steps
      const f1 = (s + 1) / steps
      const x0 = a[0] + (b[0] - a[0]) * f0
      const z0 = a[1] + (b[1] - a[1]) * f0
      const x1 = a[0] + (b[0] - a[0]) * f1
      const z1 = a[1] + (b[1] - a[1]) * f1
      this.positions.push(x0, terrainHeight(x0, z0) + LINE_LIFT, z0, x1, terrainHeight(x1, z1) + LINE_LIFT, z1)
    }
  }

  /** A line broken by a repeating pattern of dash and gap lengths (metres), e.g. dash-dot. */
  pattern(points: P[], closed: boolean, lengths: number[]) {
    let phase = 0
    let on = true
    let left = lengths[0]
    const n = closed ? points.length : points.length - 1
    for (let k = 0; k < n; k++) {
      const a = points[k]
      const b = points[(k + 1) % points.length]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      let t = 0
      while (t < length - 1e-6) {
        const piece = Math.min(left, length - t)
        if (on) {
          const f0 = t / length
          const f1 = (t + piece) / length
          this.segment([a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0], [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1])
        }
        t += piece
        left -= piece
        if (left <= 1e-6) {
          phase = (phase + 1) % lengths.length
          left = lengths[phase]
          on = phase % 2 === 0
        }
      }
    }
  }

  build(width: number) {
    const geometry = new LineSegmentsGeometry()
    geometry.setPositions(this.positions)
    const material = new LineMaterial({
      color: RED,
      linewidth: width,
      transparent: true,
      opacity: 0,
      // The dash is used to draw the plan in: everything up to `dashSize` along the lines is shown.
      dashed: true,
      dashSize: 0,
      gapSize: 1e9,
      // Drawn over everything, like tracing paper laid on the model; it already lies on the hill.
      depthTest: false,
      depthWrite: false,
    })
    const lines = new LineSegments2(geometry, material)
    lines.computeLineDistances()
    lines.renderOrder = 6
    const total = this.positions.reduce((sum, _, i, all) => {
      if (i % 6 !== 0) return sum
      return sum + Math.hypot(all[i + 3] - all[i], all[i + 4] - all[i + 1], all[i + 5] - all[i + 2])
    }, 0)
    return { lines, material, total }
  }
}

/** The hatching: one draped mesh over the cleared area; a mask says where the palace and the blocks are. */
function buildHatch(zone: P[], palace: P[][], blocks: P[][]) {
  const xs = zone.map((p) => p[0])
  const zs = zone.map((p) => p[1])
  const x0 = Math.min(...xs) - 40
  const z0 = Math.min(...zs) - 40
  const height = Math.max(...xs) + 40 - x0
  const width = Math.max(...zs) + 40 - z0

  // Canvas: across = z (east), down = x (north). Red channel: the palace; green: the other new buildings.
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width / MASK_RES)
  canvas.height = Math.ceil(height / MASK_RES)
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.globalCompositeOperation = 'lighter'
    const fill = (rings: P[][], style: string) => {
      ctx.fillStyle = style
      for (const ring of rings) {
        ctx.beginPath()
        ring.forEach(([x, z], i) => {
          const u = (z - z0) / MASK_RES
          const v = (x - x0) / MASK_RES
          if (i === 0) ctx.moveTo(u, v)
          else ctx.lineTo(u, v)
        })
        ctx.closePath()
        ctx.fill()
      }
    }
    fill(palace, '#f00')
    fill(blocks, '#0f0')
  }
  const mask = new CanvasTexture(canvas)
  mask.flipY = false
  mask.magFilter = LinearFilter
  mask.minFilter = LinearFilter
  mask.generateMipmaps = false

  // Only the cells that touch something: the mesh stays small.
  const data = ctx?.getImageData(0, 0, canvas.width, canvas.height).data
  const filled = (x: number, z: number) => {
    if (!data) return false
    const u = Math.floor((z - z0) / MASK_RES)
    const v = Math.floor((x - x0) / MASK_RES)
    if (u < 0 || v < 0 || u >= canvas.width || v >= canvas.height) return false
    const i = (v * canvas.width + u) * 4
    return data[i] > 0 || data[i + 1] > 0
  }
  const cell = 8
  const positions: number[] = []
  const at = (x: number, z: number) => [x, terrainHeight(x, z) + HATCH_LIFT, z]
  for (let x = x0; x < x0 + height; x += cell) {
    for (let z = z0; z < z0 + width; z += cell) {
      let any = false
      for (const [dx, dz] of [
        [0, 0],
        [cell, 0],
        [0, cell],
        [cell, cell],
        [cell / 2, cell / 2],
      ]) {
        if (filled(x + dx, z + dz)) any = true
      }
      if (!any) continue
      const a = at(x, z)
      const b = at(x + cell, z)
      const c = at(x + cell, z + cell)
      const d = at(x, z + cell)
      positions.push(...a, ...c, ...b, ...a, ...d, ...c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))

  const material = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uMask: { value: mask },
      uOrigin: { value: new Vector2(x0, z0) },
      uSize: { value: new Vector2(height, width) },
      uColor: { value: RED },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask;
      uniform vec2 uOrigin;
      uniform vec2 uSize;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vPos;

      // Thin 45° lines every 'spacing' metres, anti-aliased with the screen derivative.
      float hatch(float spacing, float width) {
        float d = (vPos.x + vPos.z) / spacing;
        float f = abs(fract(d) - 0.5) * 2.0;
        float w = fwidth(d) * 2.0;
        return 1.0 - smoothstep(1.0 - width - w, 1.0 - width + w, 1.0 - f);
      }

      void main() {
        vec2 uv = vec2((vPos.z - uOrigin.y) / uSize.y, (vPos.x - uOrigin.x) / uSize.x);
        vec4 m = texture2D(uMask, uv);
        float palace = m.r;
        float blocks = m.g * (1.0 - m.r);
        float a = palace * (0.08 + 0.62 * hatch(5.0, 0.16)) + blocks * (0.05 + 0.45 * hatch(8.0, 0.14));
        if (a < 0.003) discard;
        gl_FragColor = vec4(uColor, a * uOpacity);
      }
    `,
  })
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = 5
  return { mesh, material, mask }
}

export type BuiltPlan = {
  group: Group
  /** `amount`: the model is up (1) or sunk (0); `reveal`: 0..1, how far the plan has drawn itself. */
  update: (amount: number, reveal: number, width: number, height: number) => void
  dispose: () => void
}

export function buildBuiltPlan(city: CityData, test: NewerTest, past: PastData): BuiltPlan {
  const bold = new Pen()
  const medium = new Pen()
  const thin = new Pen()

  // The palace: ground floor in bold, a line just inside it, upper volumes and terraces in thin line.
  const ground = VOLUMES.filter((v) => v.y0 === 0)
  for (const v of ground) bold.path(rect(v), true)
  const base = VOLUMES.find((v) => v.id === 'base')
  if (base) thin.path(rect(base, 2.2), true)
  for (const v of VOLUMES.filter((v) => v.y0 > 0)) thin.path(rect(v), true)
  for (const t of TERRACES) thin.path(rect(t), true)

  // The new blocks (and the cathedral), each with its outline.
  const blocks: P[][] = []
  for (const [tall, outer] of city.buildings) {
    if (!test.building(outer, tall / 10)) continue
    const ring = ringOf(outer)
    // The palace itself is drawn from its own model, not from OpenStreetMap.
    if (ring.every(([x, z]) => Math.abs(x) < 175 && z > -160 && z < 190)) continue
    blocks.push(ring)
    medium.path(ring, true)
  }
  // The cathedral (2010s) is drawn by our own model, not OpenStreetMap: its footprint, from the same spot.
  const spot = city.cathedral
  if (spot) {
    const dx = Math.cos(spot.angle)
    const dz = Math.sin(spot.angle)
    const l = spot.length / 2
    const w = spot.width / 2
    const ring: P[] = [
      [spot.x + dx * l - dz * w, spot.z + dz * l + dx * w],
      [spot.x + dx * l + dz * w, spot.z + dz * l - dx * w],
      [spot.x - dx * l + dz * w, spot.z - dz * l - dx * w],
      [spot.x - dx * l - dz * w, spot.z - dz * l + dx * w],
    ]
    blocks.push(ring)
    medium.path(ring, true)
  }

  // The new boulevards: their two edges only.
  for (const line of city.streets) {
    if (line[0] < 140) continue
    const half = line[0] / 20
    const points = ringOf(line.slice(1))
    for (let k = 0; k + 1 < points.length; k++) {
      const [ax, az] = points[k]
      const [bx, bz] = points[k + 1]
      if (!test.ground((ax + bx) / 2, (az + bz) / 2)) continue
      const length = Math.hypot(bx - ax, bz - az) || 1
      const nx = (-(bz - az) / length) * half
      const nz = ((bx - ax) / length) * half
      thin.segment([ax + nx, az + nz], [bx + nx, bz + nz])
      thin.segment([ax - nx, az - nz], [bx - nx, bz - nz])
    }
  }

  // The composition axis: dash-dot, like a centre line on a drawing.
  const axis = new Pen()
  axis.pattern(
    [
      [UNIRII_AXIS.from[0], UNIRII_AXIS.from[1] - 260],
      [UNIRII_AXIS.to[0], UNIRII_AXIS.to[1]],
    ],
    false,
    [18, 4, 2.5, 4],
  )

  // The limit of the cleared area, dashed.
  const zone = ringOf(past.zone)
  const limit = new Pen()
  limit.pattern(zone, true, [12, 7])

  const pens = [
    bold.build(2.6),
    medium.build(1.4),
    thin.build(0.9),
    axis.build(1.2),
    limit.build(1.6),
  ]

  const palaceFill = [rect(base ?? { x0: -129, x1: 129, z0: -112, z1: 112 }), ...ground.filter((v) => v !== base).map((v) => rect(v))]
  const hatch = buildHatch(zone, palaceFill, blocks)

  const group = new Group()
  group.position.y = PALACE.ground
  group.add(hatch.mesh, ...pens.map((pen) => pen.lines))
  group.visible = false

  return {
    group,
    update(amount, reveal, width, height) {
      const shown = reveal * amount
      group.visible = shown > 0.002
      if (!group.visible) return
      // The lines draw themselves in the first 80 % of the reveal; the hatching fades in at the end.
      const draw = Math.min(1, reveal / 0.8)
      for (const pen of pens) {
        pen.material.resolution.set(width, height)
        pen.material.dashSize = draw >= 1 ? 1e9 : draw * pen.total + 0.01
        pen.material.opacity = Math.min(1, amount * 1.6) * Math.min(1, reveal * 6)
      }
      hatch.material.uniforms.uOpacity.value = amount * Math.max(0, (reveal - 0.55) / 0.45)
    },
    dispose() {
      for (const pen of pens) {
        pen.lines.geometry.dispose()
        pen.material.dispose()
      }
      hatch.mesh.geometry.dispose()
      hatch.material.dispose()
      hatch.mask.dispose()
    },
  }
}
