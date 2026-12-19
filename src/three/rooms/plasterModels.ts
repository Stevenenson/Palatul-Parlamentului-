import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PlasterModel } from '../../content/models'

/**
 * The models of the 1:1 models room (`content/models.ts`): a balustrade, a bay of two Corinthian columns and the
 * decorated arch of a hall, each after one archive photo. They are illustrations built for this site, not measured
 * copies. Their colours follow the photos where the photos show them (the dark marble of the column shafts) and the
 * palace's palette elsewhere (ivory stucco, gilding): an interpretation, as the captions say.
 *
 * A model comes as a few merged geometries, one per finish, standing on y = 0, centred on the origin and scaled to
 * fit `FIT`, so the room and the full-size viewer can put it on its plinth as it is.
 */

/** The largest a model may be: across the plinth's top, and in height. */
export const FIT = { across: 0.84, height: 0.92 }

/** The dark round plate (a turntable) every model stands on, between it and the white plinth; `width` across. */
export const BASE = { width: FIT.across + 0.08, height: 0.03 }

export type Finish = 'ivory' | 'deep' | 'stone' | 'gold' | 'marble'

export type ModelPart = { finish: Finish; geometry: BufferGeometry }

type Bag = Record<Finish, BufferGeometry[]>
const bag = (): Bag => ({ ivory: [], deep: [], stone: [], gold: [], marble: [] })

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new BoxGeometry(w, h, d).translate(x, y + h / 2, z)

/** A turned part (a baluster, a column's base or shaft) from its profile: [radius, height] pairs, bottom up. */
const lathe = (profile: [number, number][], x: number, y: number, z: number, segments = 20) =>
  new LatheGeometry(
    profile.map(([r, h]) => new Vector2(r, h)),
    segments,
  ).translate(x, y, z)

function merge(parts: BufferGeometry[]): BufferGeometry {
  const flat = parts.map((part) => {
    const plain = part.index ? part.toNonIndexed() : part
    if (plain !== part) part.dispose()
    // Some generators add attributes the others lack (`uv1`): keep the three every part has.
    for (const name of Object.keys(plain.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') plain.deleteAttribute(name)
    }
    return plain
  })
  const merged = mergeGeometries(flat)
  for (const part of flat) part.dispose()
  return merged
}

/** A stretch of balustrade: warm stone balusters between ivory end blocks, under an ivory rail with a gilded line. */
function balustrade(): Bag {
  const parts = bag()
  const length = 1.7
  parts.ivory.push(box(length + 0.12, 0.1, 0.42, 0, 0, 0), box(length, 0.1, 0.34, 0, 0.1, 0))
  // The end blocks, with a cap.
  for (const x of [-length / 2 + 0.13, length / 2 - 0.13]) {
    parts.ivory.push(box(0.26, 0.66, 0.3, x, 0.2, 0), box(0.3, 0.06, 0.34, x, 0.86, 0))
    parts.deep.push(box(0.16, 0.46, 0.31, x, 0.3, 0))
  }
  // A vase baluster, 0.66 tall: a foot, a swelling body, a neck and a head.
  const profile: [number, number][] = [
    [0, 0],
    [0.085, 0],
    [0.085, 0.04],
    [0.06, 0.07],
    [0.075, 0.12],
    [0.11, 0.24],
    [0.095, 0.34],
    [0.05, 0.45],
    [0.04, 0.5],
    [0.065, 0.54],
    [0.05, 0.57],
    [0.08, 0.6],
    [0.08, 0.66],
    [0, 0.66],
  ]
  const inner = length - 0.26 * 2
  const count = 5
  for (let i = 0; i < count; i++) {
    const x = -inner / 2 + (inner * (i + 0.5)) / count
    parts.stone.push(lathe(profile, x, 0.2, 0, 24))
  }
  // The rail: a flat band, a gilded line, then a rounded top a little wider than the base.
  parts.ivory.push(box(length + 0.04, 0.07, 0.3, 0, 0.86, 0), box(length + 0.1, 0.06, 0.36, 0, 0.93, 0))
  parts.gold.push(box(length + 0.06, 0.012, 0.32, 0, 0.92, 0))
  parts.ivory.push(new CylinderGeometry(0.06, 0.06, length + 0.06, 16).rotateZ(Math.PI / 2).translate(0, 1.0, 0))
  return parts
}

/** A Corinthian capital on a column of radius `r`, its bell starting at `y`: gilded leaves and volutes, ivory abacus. */
function capital(parts: Bag, x: number, y: number, z: number, r: number) {
  const h = r * 2.4
  parts.ivory.push(
    lathe([[0, 0], [r * 1.02, 0], [r * 1.0, h * 0.1], [r * 1.05, h * 0.5], [r * 1.35, h * 0.86], [0, h * 0.86]], x, y, z, 24),
  )
  // Acanthus leaves: flattened, tilted spheres around the bell, eight low and eight higher between them.
  for (const [row, count, lift, size] of [
    [0, 8, 0.22, 0.42],
    [1, 8, 0.48, 0.38],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const a = ((i + row * 0.5) / count) * Math.PI * 2
      const leaf = new SphereGeometry(1, 10, 8)
      leaf.scale(r * 0.32, h * size, r * 0.14)
      leaf.rotateX(-0.35)
      leaf.rotateY(a)
      leaf.translate(x + Math.sin(a) * r * 1.08, y + h * lift, z + Math.cos(a) * r * 1.08)
      parts.gold.push(leaf)
    }
  }
  // The four corner volutes, curled under the abacus.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const volute = new TorusGeometry(r * 0.2, r * 0.07, 8, 16)
    volute.rotateY(a + Math.PI / 2)
    volute.translate(x + Math.sin(a) * r * 1.38, y + h * 0.8, z + Math.cos(a) * r * 1.38)
    parts.gold.push(volute)
  }
  parts.ivory.push(box(r * 2.9, r * 0.3, r * 2.9, x, y + h * 0.86, z))
}

/**
 * Two Corinthian columns carrying a moulded beam with dentils, and the start of the curved ceiling above it. The
 * shafts are dark marble, as in the photo.
 */
function columns(): Bag {
  const parts = bag()
  const r = 0.075
  const span = 0.7
  const shaft = 1.0
  const top = 0.02 + 0.08 + shaft + r * 2.4 * 0.86 + r * 0.3
  parts.ivory.push(box(span + 0.5, 0.02, 0.4, 0, 0, 0))
  for (const x of [-span / 2, span / 2]) {
    // A square plinth, an Attic base, a shaft that narrows a little towards the top, then the capital.
    parts.ivory.push(box(r * 2.8, 0.05, r * 2.8, x, 0.02, 0))
    parts.gold.push(
      lathe([[0, 0], [r * 1.35, 0], [r * 1.35, 0.012], [r * 1.15, 0.022], [r * 1.25, 0.03], [r * 1.05, 0.03], [0, 0.03]], x, 0.07, 0, 24),
    )
    parts.marble.push(lathe([[0, 0], [r, 0], [r * 0.99, shaft * 0.35], [r * 0.86, shaft], [0, shaft]], x, 0.1, 0, 24))
    capital(parts, x, 0.1 + shaft, 0, r * 0.9)
  }
  // The entablature: two fascias of the architrave, a plain frieze, a row of gilded dentils and the cornice.
  const w = span + r * 3.2
  let y = top
  parts.ivory.push(box(w, 0.04, 0.24, 0, y, 0), box(w + 0.01, 0.045, 0.25, 0, (y += 0.04), 0))
  parts.deep.push(box(w, 0.1, 0.24, 0, (y += 0.045), 0))
  y += 0.1
  const dentils = 22
  for (let i = 0; i < dentils; i++) {
    parts.gold.push(box(0.022, 0.03, 0.03, -w / 2 + 0.03 + ((w - 0.06) * i) / (dentils - 1), y, 0.13))
  }
  parts.ivory.push(box(w + 0.02, 0.03, 0.26, 0, y, 0))
  parts.ivory.push(box(w + 0.1, 0.05, 0.34, 0, (y += 0.03), 0), box(w + 0.14, 0.02, 0.38, 0, (y += 0.05), 0))
  y += 0.02
  // The ceiling rising behind the beam: a quarter of a vault.
  const cove = new CylinderGeometry(0.3, 0.3, w + 0.14, 24, 1, true, 0, Math.PI / 2)
  cove.rotateZ(Math.PI / 2).rotateX(Math.PI).translate(0, y, 0.15)
  parts.deep.push(cove)
  return parts
}

/**
 * The arch of a hall: a wide shallow arch on two ivory piers, its soffit a deeper ivory, coffered with gilded ribs
 * and rosettes.
 */
function arch(): Bag {
  const parts = bag()
  const span = 1.5
  const pier = 0.2
  const spring = 0.62
  const depth = 0.5
  const thick = 0.14
  // A segmental arch: the circle through both springing points and the crown.
  const rise = 0.38
  const half = span / 2
  const R = (half * half + rise * rise) / (2 * rise)
  const cy = spring + rise - R
  const a0 = Math.asin(half / R)
  parts.ivory.push(box(span + pier * 2 + 0.1, 0.03, depth + 0.1, 0, 0, 0))
  for (const side of [-1, 1]) {
    const x = side * (half + pier / 2)
    parts.ivory.push(box(pier + 0.04, 0.06, depth + 0.04, x, 0.03, 0), box(pier, spring - 0.09, depth, x, 0.09, 0))
    parts.gold.push(box(pier + 0.05, 0.035, depth + 0.05, x, spring - 0.035, 0))
    // A blind niche in the face of each pier, as on the left pier in the photo.
    parts.deep.push(box(pier * 0.5, spring * 0.42, 0.012, x, spring * 0.3, depth / 2 + 0.006))
  }
  // The arch ring, extruded through the depth of the arch.
  const ring = new Shape()
  ring.absarc(0, 0, R + thick, Math.PI / 2 + a0, Math.PI / 2 - a0, true)
  ring.absarc(0, 0, R, Math.PI / 2 - a0, Math.PI / 2 + a0, false)
  const body = new ExtrudeGeometry(ring, { depth, bevelEnabled: false, curveSegments: 48 })
  body.translate(0, cy, -depth / 2)
  parts.ivory.push(body)
  // The soffit's panels: a thin deeper skin just under the ring, so the gilded coffering reads against it.
  const skin = new Shape()
  skin.absarc(0, 0, R, Math.PI / 2 + a0, Math.PI / 2 - a0, true)
  skin.absarc(0, 0, R - 0.006, Math.PI / 2 - a0, Math.PI / 2 + a0, false)
  parts.deep.push(new ExtrudeGeometry(skin, { depth: depth - 0.02, bevelEnabled: false, curveSegments: 48 }).translate(0, cy, -depth / 2 + 0.01))
  // The outer moulding on both faces, a little proud of the ring.
  for (const z of [-depth / 2 - 0.012, depth / 2 - 0.012]) {
    const band = new Shape()
    band.absarc(0, 0, R + thick + 0.025, Math.PI / 2 + a0 + 0.02, Math.PI / 2 - a0 - 0.02, true)
    band.absarc(0, 0, R + thick - 0.035, Math.PI / 2 - a0 - 0.02, Math.PI / 2 + a0 + 0.02, false)
    parts.ivory.push(new ExtrudeGeometry(band, { depth: 0.024, bevelEnabled: false, curveSegments: 48 }).translate(0, cy, z))
  }
  // The soffit: ribs across it and along its edges, and a rosette in every other panel.
  const steps = 9
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI / 2 + a0 - (2 * a0 * i) / steps
    const rib = new BoxGeometry(0.018, 0.02, depth - 0.04)
    rib.rotateZ(a - Math.PI / 2).translate(Math.cos(a) * (R - 0.012), cy + Math.sin(a) * (R - 0.012), 0)
    parts.gold.push(rib)
    if (i < steps && i % 2 === 0) {
      const mid = a - a0 / steps
      for (const z of [-depth / 4, depth / 4]) {
        const rose = new TorusGeometry(0.05, 0.012, 6, 20)
        rose.rotateX(Math.PI / 2).rotateZ(mid - Math.PI / 2)
        rose.translate(Math.cos(mid) * (R - 0.018), cy + Math.sin(mid) * (R - 0.018), z)
        const heart = new SphereGeometry(0.022, 10, 6)
        heart.translate(Math.cos(mid) * (R - 0.014), cy + Math.sin(mid) * (R - 0.014), z)
        parts.gold.push(rose, heart)
      }
    }
  }
  for (const z of [-depth / 2 + 0.03, 0, depth / 2 - 0.03]) {
    const edge = new TorusGeometry(R - 0.01, 0.01, 6, 64, 2 * a0)
    edge.rotateZ(Math.PI / 2 - a0).translate(0, cy, z)
    parts.gold.push(edge)
  }
  return parts
}

const BUILD: Record<PlasterModel, () => Bag> = { balustrade, columns, arch }

/**
 * One model as one geometry per finish, standing on y = 0, centred, scaled to fit `FIT`. The caller disposes the
 * geometries.
 */
export function buildModel(model: PlasterModel): ModelPart[] {
  const parts = (Object.entries(BUILD[model]()) as [Finish, BufferGeometry[]][])
    .filter(([, list]) => list.length > 0)
    .map(([finish, list]) => ({ finish, geometry: merge(list) }))
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (const { geometry } of parts) {
    geometry.computeBoundingBox()
    const b = geometry.boundingBox!
    minX = Math.min(minX, b.min.x)
    minY = Math.min(minY, b.min.y)
    minZ = Math.min(minZ, b.min.z)
    maxX = Math.max(maxX, b.max.x)
    maxY = Math.max(maxY, b.max.y)
    maxZ = Math.max(maxZ, b.max.z)
  }
  const scale = Math.min(FIT.across / Math.max(maxX - minX, maxZ - minZ), FIT.height / (maxY - minY))
  for (const { geometry } of parts) {
    geometry.translate(-(minX + maxX) / 2, -minY, -(minZ + maxZ) / 2)
    geometry.scale(scale, scale, scale)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
  }
  return parts
}

/** A small seeded random, so the marble's veins come out the same on every load (and in two screenshots). */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/** Dark green-black marble with pale veins, drawn once on a canvas; it wraps round a shaft (u) and up it (v). */
function marbleTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const g = canvas.getContext('2d')!
  const random = seeded(7)
  g.fillStyle = '#26302c'
  g.fillRect(0, 0, 256, 512)
  // Cloudy patches, then veins: long wavy strokes, a few bright, most faint.
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${60 + random() * 30}, ${72 + random() * 30}, ${66 + random() * 24}, 0.18)`
    g.beginPath()
    g.ellipse(random() * 256, random() * 512, 20 + random() * 60, 30 + random() * 90, random() * 3, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 26; i++) {
    const bright = i < 5
    g.strokeStyle = bright ? 'rgba(226, 222, 206, 0.75)' : `rgba(190, 196, 184, ${0.12 + random() * 0.2})`
    g.lineWidth = bright ? 1.4 + random() : 0.6 + random() * 0.8
    g.beginPath()
    let x = random() * 256
    let y = -20
    g.moveTo(x, y)
    while (y < 532) {
      x += (random() - 0.5) * 46
      y += 18 + random() * 30
      g.lineTo(x, y)
    }
    g.stroke()
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  return texture
}

/** A soft round shadow, dark in the middle, for the base plate under a model. */
function shadowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const g = canvas.getContext('2d')!
  const gradient = g.createRadialGradient(64, 64, 6, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.55)')
  gradient.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)')
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(canvas)
}

export type ModelMaterials = Record<Finish, MeshStandardMaterial> & {
  base: MeshStandardMaterial
  shadow: MeshBasicMaterial
  dispose: () => void
}

/**
 * The finishes, for one renderer: gold and marble reflect a small studio environment (made with this renderer), so
 * the gilding reads as metal and the marble as polished, instead of turning black under a few lights.
 */
export function createModelMaterials(gl: WebGLRenderer): ModelMaterials {
  const pmrem = new PMREMGenerator(gl)
  const room = new RoomEnvironment()
  const target = pmrem.fromScene(room, 0.04)
  const environment = target.texture
  room.dispose()
  pmrem.dispose()
  const marbleMap = marbleTexture()
  const shadowMap = shadowTexture()
  const materials = {
    ivory: new MeshStandardMaterial({ color: '#eee3cc', roughness: 0.66, envMap: environment, envMapIntensity: 0.35 }),
    deep: new MeshStandardMaterial({ color: '#d9c7a4', roughness: 0.72, envMap: environment, envMapIntensity: 0.3 }),
    stone: new MeshStandardMaterial({ color: '#dccaa6', roughness: 0.6, envMap: environment, envMapIntensity: 0.35 }),
    gold: new MeshStandardMaterial({ color: '#d4a64a', metalness: 0.9, roughness: 0.3, envMap: environment, envMapIntensity: 1.25 }),
    marble: new MeshStandardMaterial({ map: marbleMap, roughness: 0.22, envMap: environment, envMapIntensity: 0.8 }),
    base: new MeshStandardMaterial({ color: '#2b2723', metalness: 0.55, roughness: 0.42, envMap: environment, envMapIntensity: 0.6 }),
    shadow: new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }),
  }
  return {
    ...materials,
    dispose: () => {
      for (const material of Object.values(materials)) material.dispose()
      target.dispose()
      marbleMap.dispose()
      shadowMap.dispose()
    },
  }
}
