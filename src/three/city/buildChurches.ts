import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Church } from '../../content/churches'
import { PALACE } from '../palace/massing'
import { COURT, type CityData, PATH, mainReach } from './buildCity'

/**
 * Detailed models of the six moved churches, in place of their plain OpenStreetMap volumes. One parametric
 * builder, one spec per church, read from present-day photographs on Wikimedia Commons:
 *
 * - Mihai Vodă: bands of brick and plaster, two registers of blind arcades, trefoil plan, a drum tower over the
 *   nave and two small ones over the narthex; its bell tower stands apart;
 * - Antim: brick facing, an open porch of columns, two tall drums with patinated domes, rose windows;
 * - Schitul Maicilor: small, white, tall blind niches, one octagonal tower over the narthex, wide eaves;
 * - Sfântul Ilie-Rahova: a white front with a pediment and a tall clock tower;
 * - Sfântul Ioan Nou: neo-Byzantine, a central dome on a drum and two turrets at the front;
 * - Olari: white, trefoil plan, a drum over the nave and a bell tower over the narthex, red bulb roofs.
 *
 * Dimensions come from the footprints in OpenStreetMap (each model is scaled to its footprint); heights and
 * details are read from the photographs and are approximate. Every church is a single mesh (vertex colours).
 *
 * Local axes: +X towards the altar (east), +Z to the north side, +Y up; the church is then turned and placed on
 * its footprint.
 */

type Tower = {
  /** Along the axis, from the middle of the nave. */
  x: number
  z?: number
  /** Drum radius and height; the drum stands on a square base that rises above the roof. */
  r: number
  base: number
  drum: number
  roof: 'dome' | 'bulb' | 'cone' | 'pyramid'
  roofH: number
  sides?: number
}

type Spec = {
  /** Nave and narthex, without the apse; width; wall height. */
  length: number
  width: number
  wall: number
  /** The altar apse (east) and, for a trefoil plan, the side apses at `sideX`. */
  apse: number
  apseSides?: number
  side?: { r: number; x: number }
  towers: Tower[]
  /** An open porch of columns at the west end. */
  porch?: { depth: number; columns: number }
  /** A square tower on the west front (Ilie-Rahova), with its top. */
  frontTower?: { size: number; height: number; roofH: number }
  /** A triangular pediment on the west front. */
  pediment?: number
  roof: 'gable' | 'hip' | 'flat'
  roofH: number
  /** Brâu (a moulded band) at this height; blind arcades: none, one register, two registers, tall niches. */
  band?: number
  arcade: 'none' | 'one' | 'two' | 'tall'
  /** Bands of brick and plaster (Mihai Vodă). */
  stripes?: boolean
  rose?: boolean
  colors: { wall: string; accent: string; roof: string; dome: string; dark: string }
}

const SPECS: Record<string, Spec> = {
  'mihai-voda': {
    length: 22,
    width: 11,
    wall: 10.5,
    apse: 4.6,
    side: { r: 4.4, x: 3 },
    towers: [
      { x: 3, r: 3.1, base: 2.2, drum: 6.5, roof: 'dome', roofH: 3.4 },
      { x: -7.5, z: 2.9, r: 1.5, base: 1.2, drum: 3.6, roof: 'bulb', roofH: 2.6 },
      { x: -7.5, z: -2.9, r: 1.5, base: 1.2, drum: 3.6, roof: 'bulb', roofH: 2.6 },
    ],
    roof: 'hip',
    roofH: 2.2,
    band: 5.4,
    arcade: 'two',
    stripes: true,
    colors: { wall: '#efe6d6', accent: '#b56d4c', roof: '#4b5057', dome: '#3f444b', dark: '#3b3631' },
  },
  antim: {
    length: 22,
    width: 10,
    wall: 10,
    apse: 4.4,
    side: { r: 4.1, x: 4 },
    towers: [
      { x: 4, r: 2.8, base: 2.4, drum: 8, roof: 'dome', roofH: 3 },
      { x: -6, r: 2.4, base: 2, drum: 6.5, roof: 'dome', roofH: 2.6 },
    ],
    porch: { depth: 5, columns: 6 },
    roof: 'hip',
    roofH: 2,
    band: 5.2,
    arcade: 'one',
    rose: true,
    colors: { wall: '#c98a5e', accent: '#e4bb93', roof: '#5f6661', dome: '#5d7a6c', dark: '#3a2f28' },
  },
  'schitul-maicilor': {
    length: 13,
    width: 7,
    wall: 6.5,
    apse: 3.1,
    apseSides: 5,
    towers: [{ x: -3.4, r: 1.9, base: 1.6, drum: 3.2, roof: 'cone', roofH: 2, sides: 8 }],
    roof: 'hip',
    roofH: 2.4,
    arcade: 'tall',
    colors: { wall: '#f1eee6', accent: '#ffffff', roof: '#757b7d', dome: '#3d5966', dark: '#3a3a38' },
  },
  'ilie-rahova': {
    length: 17,
    width: 10.5,
    wall: 9,
    apse: 4.6,
    towers: [],
    frontTower: { size: 4.8, height: 21, roofH: 3 },
    pediment: 2.6,
    roof: 'gable',
    roofH: 2.6,
    band: 6.4,
    arcade: 'none',
    colors: { wall: '#f4f1ea', accent: '#ffffff', roof: '#878b8e', dome: '#7d8285', dark: '#3a3a38' },
  },
  'ioan-nou': {
    length: 17,
    width: 12.5,
    wall: 10,
    apse: 5,
    side: { r: 4.6, x: 2 },
    towers: [
      { x: 2, r: 4, base: 1.6, drum: 5, roof: 'dome', roofH: 3.6, sides: 12 },
      { x: -7, z: 4.6, r: 1.4, base: 0.8, drum: 3, roof: 'dome', roofH: 1.4, sides: 8 },
      { x: -7, z: -4.6, r: 1.4, base: 0.8, drum: 3, roof: 'dome', roofH: 1.4, sides: 8 },
    ],
    pediment: 3.2,
    roof: 'gable',
    roofH: 2.8,
    band: 7.2,
    arcade: 'one',
    rose: true,
    colors: { wall: '#dccaa6', accent: '#b8986a', roof: '#7a6e60', dome: '#6f6a62', dark: '#3d3428' },
  },
  olari: {
    length: 16,
    width: 9,
    wall: 8.5,
    apse: 4,
    side: { r: 3.9, x: 3 },
    towers: [
      { x: 3, r: 2.6, base: 1.6, drum: 4, roof: 'bulb', roofH: 3.4 },
      { x: -5.6, r: 2.2, base: 4.2, drum: 3.2, roof: 'bulb', roofH: 3 },
    ],
    roof: 'hip',
    roofH: 2,
    band: 4.6,
    arcade: 'one',
    rose: true,
    colors: { wall: '#f3f0e9', accent: '#ffffff', roof: '#a4553a', dome: '#a4553a', dark: '#3a3a38' },
  },
}

/** Mihai Vodă's bell tower, which was moved with the church and stands beside it. */
const BELFRY: Spec = {
  length: 6,
  width: 6,
  wall: 13,
  apse: 0,
  towers: [{ x: 0, r: 2, base: 0.6, drum: 3, roof: 'pyramid', roofH: 3.2, sides: 4 }],
  roof: 'flat',
  roofH: 0,
  band: 6.5,
  arcade: 'two',
  stripes: true,
  colors: SPECS['mihai-voda'].colors,
}

// ——— Geometry helpers: every piece gets a colour per vertex, then all are merged into one mesh ———

const m4 = new Matrix4()

function paint(geometry: BufferGeometry, color: Color, shade = 1) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const n = g.getAttribute('position').count
  const values = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    values[i * 3] = color.r * shade
    values[i * 3 + 1] = color.g * shade
    values[i * 3 + 2] = color.b * shade
  }
  g.setAttribute('color', new Float32BufferAttribute(values, 3))
  return g
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)

/** A vertical prism (round enough with many sides), optionally only an arc of it (`from`, `arc` in radians). */
const prism = (r: number, y0: number, y1: number, sides: number, from = 0, arc = Math.PI * 2) =>
  new CylinderGeometry(r, r, y1 - y0, sides, 1, false, from, arc).translate(0, (y0 + y1) / 2, 0)

/** A flat panel with a round-arched top, facing +Z, its bottom centre at the origin. */
function archPanel(w: number, h: number) {
  const r = w / 2
  const s = new Shape()
  s.moveTo(-r, 0)
  s.lineTo(r, 0)
  s.lineTo(r, Math.max(0, h - r))
  s.absarc(0, Math.max(0, h - r), r, 0, Math.PI, false)
  s.lineTo(-r, 0)
  return new ShapeGeometry(s, 6)
}

function disc(r: number) {
  const s = new Shape()
  s.absarc(0, 0, r, 0, Math.PI * 2, false)
  return new ShapeGeometry(s, 10)
}

/** A bulb roof: a swelling onion profile turned around the axis, with a small lantern tip. */
function bulb(r: number, h: number, sides: number) {
  const points: Vector2[] = []
  const steps = 10
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    // Wider than the drum a third of the way up, then drawn into a point.
    const k = Math.sin(Math.PI * Math.min(1, t * 1.25)) * (1 - t) * 1.9 + (1 - t) * 0.45
    points.push(new Vector2(Math.max(0.02, r * Math.min(1.18, k)), t * h))
  }
  return new LatheGeometry(points, sides)
}

class Builder {
  parts: BufferGeometry[] = []
  constructor(private spec: Spec) {}

  get c() {
    const c = this.spec.colors
    return {
      wall: new Color(c.wall),
      accent: new Color(c.accent),
      roof: new Color(c.roof),
      dome: new Color(c.dome),
      dark: new Color(c.dark),
    }
  }

  add(geometry: BufferGeometry, color: Color, shade = 1) {
    this.parts.push(paint(geometry, color, shade))
  }

  /** A wall volume, banded in brick and plaster when the church has stripes. */
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    const { wall, accent } = this.c
    if (!this.spec.stripes) {
      this.add(box(x0, x1, y0, y1, z0, z1), wall)
      return
    }
    // Three courses of brick between broad plaster bands, as on Mihai Vodă.
    for (let y = y0; y < y1 - 1e-3; ) {
      const plaster = Math.min(0.62, y1 - y)
      this.add(box(x0, x1, y, y + plaster, z0, z1), wall)
      y += plaster
      if (y >= y1 - 1e-3) break
      const brick = Math.min(0.22, y1 - y)
      this.add(box(x0 - 0.02, x1 + 0.02, y, y + brick, z0 - 0.02, z1 + 0.02), accent)
      y += brick
    }
  }

  cylinderWall(cx: number, cz: number, r: number, y0: number, y1: number, sides: number, from: number, arc: number) {
    const { wall, accent } = this.c
    const put = (a: number, b: number, color: Color, grow = 0) =>
      this.add(prism(r + grow, a, b, sides, from, arc).translate(cx, 0, cz), color)
    if (!this.spec.stripes) {
      put(y0, y1, wall)
      return
    }
    for (let y = y0; y < y1 - 1e-3; ) {
      const plaster = Math.min(0.62, y1 - y)
      put(y, y + plaster, wall)
      y += plaster
      if (y >= y1 - 1e-3) break
      const brick = Math.min(0.22, y1 - y)
      put(y, y + brick, accent, 0.02)
      y += brick
    }
  }

  /** Blind arcades and windows along one long wall (facing ±Z), and the band. */
  wallDetail(x0: number, x1: number, zFace: number, out: 1 | -1) {
    const { spec } = this
    const { dark, accent, wall } = this.c
    const span = x1 - x0
    const place = (g: BufferGeometry, x: number, y: number, color: Color, shade = 1, lift = 0.04) => {
      g.rotateY(out === 1 ? 0 : Math.PI)
      g.translate(x, y, zFace + out * lift)
      this.add(g, color, shade)
    }
    const registers =
      spec.arcade === 'two'
        ? [
            [0.6, (spec.band ?? spec.wall / 2) - 0.4],
            [(spec.band ?? spec.wall / 2) + 0.5, spec.wall - 0.5],
          ]
        : spec.arcade === 'one'
          ? [[(spec.band ?? spec.wall / 2) + 0.5, spec.wall - 0.5]]
          : spec.arcade === 'tall'
            ? [[0.8, spec.wall - 0.7]]
            : []
    const count = Math.max(2, Math.round(span / 2.6))
    const step = span / count
    for (const [y0, y1] of registers) {
      for (let i = 0; i < count; i++) {
        const x = x0 + step * (i + 0.5)
        // The niche: a slightly darker recess, with a window in every other one.
        // A lighter frame, then the niche itself in shadow, so the arcade reads even on white walls.
        place(archPanel(step * 0.86, y1 - y0 + 0.15), x, y0 - 0.08, accent, 1.02, 0.03)
        place(archPanel(step * 0.7, y1 - y0 - 0.2), x, y0, wall, spec.stripes ? 0.86 : 0.78, 0.05)
        if (i % 2 === 1 || spec.arcade === 'tall') {
          place(archPanel(step * 0.26, (y1 - y0) * 0.5), x, y0 + (y1 - y0) * 0.22, dark, 1, 0.07)
        }
      }
    }
    if (spec.arcade === 'none') {
      // Plain walls: tall windows between pilasters.
      for (let i = 0; i < count; i++) {
        const x = x0 + step * (i + 0.5)
        place(archPanel(1.2, 3), x, 2.6, dark, 1, 0.05)
        this.add(box(x0 + step * i - 0.25, x0 + step * i + 0.25, 0, spec.wall, zFace - 0.05, zFace + 0.05).translate(0, 0, out * 0.12), accent)
      }
    }
    if (spec.rose) place(disc(0.7), (x0 + x1) / 2, (spec.band ?? spec.wall / 2) + (spec.wall - (spec.band ?? 0)) / 2, dark, 1, 0.07)
  }

  /** A drum tower: square base, many-sided drum with arched windows, cornice and its roof. */
  tower(t: Tower, top: number) {
    const { wall, dark, dome, accent } = this.c
    const sides = t.sides ?? 8
    const z = t.z ?? 0
    const baseTop = top + t.base
    this.block(t.x - t.r * 1.15, t.x + t.r * 1.15, top - 0.5, baseTop, z - t.r * 1.15, z + t.r * 1.15)
    const drumTop = baseTop + t.drum
    if (this.spec.stripes) this.cylinderWall(t.x, z, t.r, baseTop, drumTop, sides, 0, Math.PI * 2)
    else this.add(prism(t.r, baseTop, drumTop, sides).translate(t.x, 0, z), wall)
    // Windows on every other face of the drum.
    for (let i = 0; i < sides; i += sides > 4 ? 2 : 1) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / sides
      const g = archPanel(Math.min(0.9, t.r * 0.45), t.drum * 0.55)
      const face = t.r * Math.cos(Math.PI / sides) + 0.05
      g.rotateY(a + Math.PI / 2)
      g.translate(t.x + Math.cos(a) * face, baseTop + t.drum * 0.2, z - Math.sin(a) * face)
      this.add(g, dark)
    }
    // The cornice.
    this.add(prism(t.r + 0.25, drumTop - 0.3, drumTop, sides).translate(t.x, 0, z), accent)
    let roof: BufferGeometry
    if (t.roof === 'dome') {
      roof = new SphereGeometry(t.r + 0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, t.roofH / (t.r + 0.15), 1)
    } else if (t.roof === 'bulb') {
      roof = bulb(t.r + 0.2, t.roofH, 16)
    } else {
      roof = new ConeGeometry(t.r * (t.roof === 'pyramid' ? 1.5 : 1.3), t.roofH, sides).translate(0, t.roofH / 2, 0)
      if (t.roof === 'pyramid') roof.rotateY(Math.PI / 4)
    }
    this.add(roof.translate(t.x, drumTop, z), dome)
    // The cross.
    const crossY = drumTop + t.roofH
    this.add(box(t.x - 0.06, t.x + 0.06, crossY, crossY + 1.6, z - 0.06, z + 0.06), dark)
    this.add(box(t.x - 0.06, t.x + 0.06, crossY + 0.9, crossY + 1.05, z - 0.5, z + 0.5), dark)
  }

  build() {
    const s = this.spec
    const { roof, dark, accent, wall } = this.c
    const half = s.length / 2
    const w = s.width / 2

    // The body: nave and narthex.
    if (s.length > 0) this.block(-half, half, 0, s.wall, -w, w)

    // The altar apse (a half round, or a polygon), and the side apses of a trefoil plan.
    if (s.apse > 0) {
      const sides = s.apseSides ?? 16
      this.cylinderWall(half, 0, s.apse, 0, s.wall * 0.92, sides, 0, Math.PI)
      this.add(new ConeGeometry(s.apse + 0.35, s.roofH * 0.9, sides, 1, false, 0, Math.PI).translate(half, s.wall * 0.92 + (s.roofH * 0.9) / 2, 0), roof)
    }
    if (s.side) {
      for (const dir of [1, -1]) {
        this.cylinderWall(s.side.x, dir * w, s.side.r, 0, s.wall * 0.92, 16, dir === 1 ? -Math.PI / 2 : Math.PI / 2, Math.PI)
        this.add(
          new ConeGeometry(s.side.r + 0.35, s.roofH * 0.9, 16, 1, false, dir === 1 ? -Math.PI / 2 : Math.PI / 2, Math.PI).translate(
            s.side.x,
            s.wall * 0.92 + (s.roofH * 0.9) / 2,
            dir * w,
          ),
          roof,
        )
      }
    }

    // The band (brâu) all round the body.
    if (s.band) {
      this.add(box(-half - 0.12, half + 0.12, s.band - 0.18, s.band + 0.18, -w - 0.12, w + 0.12), accent, s.stripes ? 0.92 : 0.97)
      if (s.apse > 0) this.add(prism(s.apse + 0.12, s.band - 0.18, s.band + 0.18, s.apseSides ?? 16, 0, Math.PI).translate(half, 0, 0), accent)
    }
    // The cornice under the roof.
    this.add(box(-half - 0.35, half + 0.35, s.wall - 0.25, s.wall + 0.1, -w - 0.35, w + 0.35), accent, 0.95)

    // Long walls: arcades and windows (on the parts not covered by the side apses).
    for (const out of [1, -1] as const) {
      if (s.side) {
        this.wallDetail(-half, s.side.x - s.side.r, out * w, out)
        this.wallDetail(s.side.x + s.side.r, half, out * w, out)
      } else {
        this.wallDetail(-half, half, out * w, out)
      }
    }

    // The roof over the body.
    if (s.roof !== 'flat') {
      const eave = s.roof === 'hip' && !s.stripes && s.arcade === 'tall' ? 1.1 : 0.45
      const geometry = roofShape(s.length + eave * 2, s.width + eave * 2, s.roofH, s.roof)
      this.add(geometry.translate(0, s.wall + 0.1, 0), roof)
    }

    // The west front: door, and a pediment, a porch or a tower.
    const west = -half
    const door = archPanel(1.8, 3.2)
    door.rotateY(-Math.PI / 2)
    door.translate(west - 0.06, 0, 0)
    this.add(door, dark)
    if (s.pediment) {
      const p = new Shape()
      p.moveTo(-w - 0.3, 0)
      p.lineTo(w + 0.3, 0)
      p.lineTo(0, s.pediment)
      p.lineTo(-w - 0.3, 0)
      const g = new ShapeGeometry(p)
      g.rotateY(-Math.PI / 2)
      g.translate(west - 0.4, s.wall + 0.1, 0)
      this.add(g, wall, 0.98)
      if (s.rose) {
        const r = disc(Math.min(1.4, w * 0.3))
        r.rotateY(-Math.PI / 2)
        r.translate(west - 0.1, s.wall * 0.7, 0)
        this.add(r, dark)
      }
    }
    if (s.porch) {
      const x0 = west - s.porch.depth
      // Floor, columns with arches, and the porch roof.
      this.add(box(x0, west, 0, 0.5, -w, w), accent, 0.9)
      const n = s.porch.columns
      for (let i = 0; i < n; i++) {
        const z = -w + 0.5 + ((s.width - 1) * i) / (n - 1)
        this.add(prism(0.32, 0.5, s.wall * 0.55, 10).translate(x0 + 0.5, 0, z), accent)
      }
      this.block(x0, west, s.wall * 0.55, s.wall * 0.72, -w, w)
      // The openings, dark between the columns.
      for (let i = 0; i < n - 1; i++) {
        const z = -w + 0.5 + ((s.width - 1) * (i + 0.5)) / (n - 1)
        const g = archPanel(((s.width - 1) / (n - 1)) * 0.82, s.wall * 0.5)
        g.rotateY(-Math.PI / 2)
        g.translate(x0 + 0.45, 0.5, z)
        this.add(g, dark, 1.4)
      }
      this.add(roofShape(s.porch.depth + 0.6, s.width + 0.6, s.roofH * 0.6, 'hip').translate(x0 + s.porch.depth / 2, s.wall * 0.72, 0), roof)
    }
    if (s.frontTower) {
      const f = s.frontTower
      const x1 = west + f.size * 0.4
      const x0 = x1 - f.size
      this.add(box(x0, x1, 0, f.height, -f.size / 2, f.size / 2), wall)
      for (const y of [s.wall + 0.2, f.height - 4]) {
        this.add(box(x0 - 0.15, x1 + 0.15, y - 0.2, y + 0.2, -f.size / 2 - 0.15, f.size / 2 + 0.15), accent, 0.95)
      }
      // The clock and the belfry openings.
      const clock = disc(0.75)
      clock.rotateY(-Math.PI / 2)
      clock.translate(x0 - 0.06, f.height - 6.2, 0)
      this.add(clock, dark)
      for (const side of [-1, 1]) {
        const g = archPanel(1.2, 2.4)
        g.rotateY(-Math.PI / 2)
        g.translate(x0 - 0.06, f.height - 3.4, side * 0)
        this.add(g, dark)
        const g2 = archPanel(1.2, 2.4)
        g2.translate(x0 + f.size / 2, f.height - 3.4, side * (f.size / 2 + 0.06))
        if (side === -1) g2.rotateY(Math.PI)
        this.add(g2, dark)
      }
      this.tower({ x: x0 + f.size / 2, r: f.size * 0.32, base: 0, drum: 1.6, roof: 'dome', roofH: f.roofH, sides: 8 }, f.height)
    }

    // Towers.
    for (const t of s.towers) this.tower(t, s.wall + (s.roof === 'flat' ? 0 : s.roofH * 0.55))

    // A plinth, so the church sits on its ground.
    this.add(box(-half - 0.4, half + 0.4, -1.5, 0.35, -w - 0.4, w + 0.4), wall, 0.84)

    const merged = mergeGeometries(this.parts)
    for (const part of this.parts) part.dispose()
    merged.computeVertexNormals()
    return merged
  }
}

/** A gable or hipped roof over a rectangle centred on the origin (length along X), from y = 0 up to `h`. */
function roofShape(length: number, width: number, h: number, kind: 'gable' | 'hip') {
  const l = length / 2
  const w = width / 2
  const ridge = kind === 'hip' ? Math.max(0, l - w) : l
  const p = [
    [-l, 0, -w],
    [l, 0, -w],
    [l, 0, w],
    [-l, 0, w],
    [-ridge, h, 0],
    [ridge, h, 0],
  ]
  const faces = [
    [0, 1, 5, 0, 5, 4],
    [2, 3, 4, 2, 4, 5],
    [1, 2, 5],
    [3, 0, 4],
  ]
  const positions: number[] = []
  for (const face of faces) for (const i of face) positions.push(...p[i])
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  // Make the faces point outwards whatever the winding above.
  const out = g.clone()
  const pos = out.getAttribute('position')
  const flipped: number[] = []
  for (let i = 0; i < pos.count; i += 3) {
    flipped.push(pos.getX(i), pos.getY(i), pos.getZ(i), pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2), pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1))
  }
  out.setAttribute('position', new Float32BufferAttribute(flipped, 3))
  return mergeGeometries([g, out])
}

// ——— Placing them on their footprints ———

type P = [number, number]

const ringOf = (flat: number[]): P[] => {
  const out: P[] = []
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i] / 10, flat[i + 1] / 10])
  return out
}

function inside(p: P, ring: P[]) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

/** The long axis, size and centre of a footprint (its minimum-area rectangle). */
function frame(ring: P[]) {
  let best = { area: Infinity, angle: 0, length: 0, width: 0, cx: 0, cz: 0 }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    let u0 = Infinity
    let u1 = -Infinity
    let v0 = Infinity
    let v1 = -Infinity
    for (const [x, z] of ring) {
      const u = x * c + z * s
      const v = -x * s + z * c
      u0 = Math.min(u0, u)
      u1 = Math.max(u1, u)
      v0 = Math.min(v0, v)
      v1 = Math.max(v1, v)
    }
    const area = (u1 - u0) * (v1 - v0)
    if (area < best.area) {
      const cu = (u0 + u1) / 2
      const cv = (v0 + v1) / 2
      const long = u1 - u0 >= v1 - v0
      best = {
        area,
        angle: long ? angle : angle + Math.PI / 2,
        length: Math.max(u1 - u0, v1 - v0),
        width: Math.min(u1 - u0, v1 - v0),
        cx: cu * c - cv * s,
        cz: cu * s + cv * c,
      }
    }
  }
  return best
}

export type ChurchModels = {
  group: Group
  /**
   * `amount`: 1 = standing (today), 0 = not there (before the moves). `far`: how much the churches beyond the
   * main model (Olari, in the eastern strip) stand; they rise with the strip.
   */
  update: (amount: number, far?: number) => void
  dispose: () => void
}

/** Footprints in today's city that the detailed models replace (the plain volumes are left out). */
export function churchFootprints(city: CityData, churches: Church[]): Set<number> {
  const taken = new Set<number>()
  city.buildings.forEach(([, outer], i) => {
    const ring = ringOf(outer)
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length
    const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length
    const hit = churches.some(
      (church) =>
        church.marks.some((point) => inside(point, ring)) ||
        // A church with no footprint of its own (Antim): clear the small volumes that would cut through its model.
        (church.marks.length === 0 && Math.hypot(cx - church.at[0], cz - church.at[2]) < 19),
    )
    if (hit) taken.add(i)
  })
  return taken
}

/** Building parts (`building:part`) that belong to the moved churches: the detailed models replace them too. */
export function churchParts(city: CityData, churches: Church[]): Set<number> {
  const taken = new Set<number>()
  ;(city.parts ?? []).forEach(([, , outer], i) => {
    const ring = ringOf(outer)
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length
    const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length
    if (churches.some((church) => Math.hypot(cx - church.at[0], cz - church.at[2]) < 22)) taken.add(i)
  })
  return taken
}

/**
 * The ground of a churchyard, in the church's own frame (+X towards the altar): a paved yard a few metres wider
 * than the church, with a path out of the west door. Model detail only, drawn by us, not from survey data.
 */
function yardGeometry(length: number, width: number) {
  const hx = length / 2 + 5
  const hz = width / 2 + 4.5
  const r = 3.5
  const yard = new Shape()
  yard.moveTo(-hx + r, -hz)
  yard.lineTo(hx - r, -hz)
  yard.quadraticCurveTo(hx, -hz, hx, -hz + r)
  yard.lineTo(hx, hz - r)
  yard.quadraticCurveTo(hx, hz, hx - r, hz)
  yard.lineTo(-hx + r, hz)
  yard.quadraticCurveTo(-hx, hz, -hx, hz - r)
  yard.lineTo(-hx, -hz + r)
  yard.quadraticCurveTo(-hx, -hz, -hx + r, -hz)
  const paint = (geometry: BufferGeometry, hex: string) => {
    const color = new Color(hex)
    const count = geometry.getAttribute('position').count
    const values: number[] = []
    for (let i = 0; i < count; i++) values.push(color.r, color.g, color.b)
    geometry.setAttribute('color', new Float32BufferAttribute(values, 3))
    geometry.deleteAttribute('uv')
    geometry.deleteAttribute('normal')
    return geometry
  }
  // ShapeGeometry lies in XY, facing +Z: turned face up, its +Y becomes −Z (the yard is symmetric).
  const ground = paint(new ShapeGeometry(yard, 4), COURT)
  ground.rotateX(-Math.PI / 2)
  ground.translate(0, 0.07, 0)
  const path = paint(new ShapeGeometry(new Shape([
    new Vector2(-hx - 6, -1.6),
    new Vector2(-length / 2, -1.6),
    new Vector2(-length / 2, 1.6),
    new Vector2(-hx - 6, 1.6),
  ])), PATH)
  path.rotateX(-Math.PI / 2)
  path.translate(0, 0.075, 0)
  const merged = mergeGeometries([ground.toNonIndexed(), path.toNonIndexed()])
  ground.dispose()
  path.dispose()
  return merged
}

export function buildChurches(city: CityData, churches: Church[]): ChurchModels {
  const group = new Group()
  group.position.y = PALACE.ground
  const material = new MeshLambertMaterial({ vertexColors: true })
  const meshes: Mesh[] = []
  const yardMaterial = new MeshBasicMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
  /** The churches outside the main model: in their own group, scaled with the eastern strip. */
  const farGroup = new Group()
  group.add(farGroup)

  const place = (
    spec: Spec,
    fit: { angle: number; length: number; width: number; cx: number; cz: number } | null,
    at: P,
    yard = false,
  ) => {
    const geometry = new Builder(spec).build()
    geometry.computeBoundingBox()
    const box3 = geometry.boundingBox
    if (!box3) return
    // Centre the plan, then scale it to the footprint (never more than 30 % either way).
    const size = { x: box3.max.x - box3.min.x, z: box3.max.z - box3.min.z }
    geometry.translate(-(box3.min.x + box3.max.x) / 2, 0, -(box3.min.z + box3.max.z) / 2)
    const k = fit ? Math.min(1.3, Math.max(0.7, fit.length / size.x)) : 1
    geometry.scale(k, k, k)
    // The altar faces east (+Z in the model): of the footprint's two directions, the one with z > 0.
    let angle = fit ? fit.angle : Math.PI / 2
    if (Math.sin(angle) < 0) angle += Math.PI
    // Local +X (the altar) turned onto the axis: a turn of −angle about Y.
    m4.makeRotationY(-angle)
    geometry.applyMatrix4(m4)
    const mesh = new Mesh(geometry, material)
    mesh.position.set(fit ? fit.cx : at[0], 0, fit ? fit.cz : at[1])
    mesh.renderOrder = 1
    meshes.push(mesh)
    const home = mainReach(mesh.position.x, mesh.position.z) < 0.05 ? farGroup : group
    home.add(mesh)
    if (yard) {
      const ground = new Mesh(yardGeometry(size.x * k, size.z * k), yardMaterial)
      ground.applyMatrix4(m4)
      ground.position.copy(mesh.position)
      // Over the city's ground, under the buildings around it.
      ground.renderOrder = -1
      meshes.push(ground)
      home.add(ground)
    }
  }

  for (const church of churches) {
    const spec = SPECS[church.id]
    if (!spec) continue
    church.marks.forEach((point, i) => {
      const hit = city.buildings.find(([, outer]) => inside(point, ringOf(outer)))
      const fit = hit ? frame(ringOf(hit[1])) : null
      // The second mark of Mihai Vodă is its bell tower.
      place(i === 0 ? spec : BELFRY, fit, point, i === 0)
    })
    if (church.marks.length === 0) place(spec, null, [church.at[0], church.at[2]], true)
  }

  let shown = -1
  return {
    group,
    update(amount, far = 1) {
      farGroup.visible = far > 0.004
      farGroup.scale.y = Math.max(0.001, far)
      if (amount === shown) return
      shown = amount
      group.visible = amount > 0.004
      group.scale.y = Math.max(0.001, amount)
    },
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose()
      material.dispose()
      yardMaterial.dispose()
    },
  }
}
