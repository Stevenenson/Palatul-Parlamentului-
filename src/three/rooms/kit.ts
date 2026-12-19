import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Material,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Trusa comună a sălilor: materiale de machetă și piese mici de geometrie.
 * Fiecare sală își adună piesele pe materiale și le unește, deci ajunge la câteva
 * apeluri de desenare indiferent câte coloane sau scaune are.
 */

export type Side = '-x' | '+x' | '-z' | '+z'

/** Materialele sunt comune tuturor sălilor; doar accentul diferă de la una la alta. */
export const MATERIALS = {
  /** Pereți și tavane: se văd doar din interior, ca de afară să poți privi în sală ca într-o machetă secționată. */
  shell: new MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.92 }),
  floor: new MeshStandardMaterial({ color: '#ece8df', roughness: 0.7 }),
  inlay: new MeshStandardMaterial({ color: '#d9d3c6', roughness: 0.7 }),
  trim: new MeshStandardMaterial({ color: '#fbfaf7', roughness: 0.88 }),
  wood: new MeshStandardMaterial({ color: '#cfb894', roughness: 0.72 }),
  woodDark: new MeshStandardMaterial({ color: '#b39a73', roughness: 0.7 }),
  gold: new MeshStandardMaterial({ color: '#d9c28c', roughness: 0.45, metalness: 0.35 }),
  /** Heavy curtains at the windows: a muted deep red. */
  drape: new MeshStandardMaterial({ color: '#8e4436', roughness: 0.95 }),
  /** Stage curtains (the Union Hall's screen): a theatre red, folded surfaces seen from both sides. */
  velvet: new MeshStandardMaterial({ color: '#8f1622', roughness: 0.78, side: DoubleSide }),
  /** Ferestre, luminatoare și becuri: lumină proprie, fără umbrire. */
  glow: new MeshBasicMaterial({ color: '#fffaf0' }),
  sky: new MeshBasicMaterial({ color: '#eef4f7' }),
  /**
   * The archive's rooms (the demolitions): the colour of the halls drained to the grey of 1980s photographs.
   * Walls, floor, mouldings, wood, brick, rubble and cracks, all near-neutral, so the board's red string is the
   * only colour left.
   */
  ashShell: new MeshStandardMaterial({ color: '#d2d2cf', roughness: 0.95 }),
  ashFloor: new MeshStandardMaterial({ color: '#bdbcb8', roughness: 0.85 }),
  ashTrim: new MeshStandardMaterial({ color: '#dedddb', roughness: 0.9 }),
  ashWood: new MeshStandardMaterial({ color: '#6d6a66', roughness: 0.8 }),
  brick: new MeshStandardMaterial({ color: '#857b74', roughness: 1 }),
  rubble: new MeshStandardMaterial({ color: '#a9a7a2', roughness: 1 }),
  crack: new MeshStandardMaterial({ color: '#45433f', roughness: 1 }),
  /**
   * The 1:1 models room: a gallery with dark green-grey walls and a concrete floor, so the white plinth, the plaster
   * model and the photo stand out (after a reference photo the user supplied).
   */
  exhibitWall: new MeshStandardMaterial({ color: '#3a403d', roughness: 0.96 }),
  exhibitFloor: new MeshStandardMaterial({ color: '#8f8d88', roughness: 0.8 }),
  exhibitTrim: new MeshStandardMaterial({ color: '#2f3432', roughness: 0.9 }),
  /** Its wainscot and pilasters: a shade lighter than the wall, so the mouldings read. */
  exhibitPanel: new MeshStandardMaterial({ color: '#465049', roughness: 0.85 }),
  /** The palace's red carpet, in velvet pile: deep red, no sheen. */
  carpet: new MeshStandardMaterial({ color: '#7a1a20', roughness: 1 }),
  /** Soclurile și ramele pe care stau hologramele. */
  mount: new MeshStandardMaterial({ color: '#2b2f36', roughness: 0.55, metalness: 0.2 }),
}

export type MaterialKey = keyof typeof MATERIALS | 'accent'

/** Adună geometrii pe materiale și le transformă la final în câte un mesh pe material. */
export class Parts {
  private readonly bins = new Map<MaterialKey, BufferGeometry[]>()

  add(material: MaterialKey, ...geometries: BufferGeometry[]) {
    const bin = this.bins.get(material) ?? []
    bin.push(...geometries)
    this.bins.set(material, bin)
  }

  build(accent: Material): Mesh[] {
    const meshes: Mesh[] = []
    for (const [key, geometries] of this.bins) {
      // Unirea cere aceleași atribute peste tot; piesele au toate poziție, normală și uv.
      const merged = mergeGeometries(geometries.map((g) => (g.index ? g.toNonIndexed() : g)))
      for (const geometry of geometries) geometry.dispose()
      const mesh = new Mesh(merged, key === 'accent' ? accent : MATERIALS[key])
      mesh.name = key
      meshes.push(mesh)
    }
    return meshes
  }
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  const geometry = new BoxGeometry(w, h, d)
  geometry.translate(x, y + h / 2, z)
  return geometry
}

/** Cilindru cu baza la înălțimea `y`. Cu 8 segmente devine coloană octogonală. */
export function cylinder(radius: number, h: number, x: number, y: number, z: number, segments = 20) {
  let geometry: BufferGeometry = new CylinderGeometry(radius, radius, h, segments)
  if (segments <= 8) {
    // Cu normale netezite, opt fețe ar arăta ca un cilindru rotund; le vrem cu muchii, ca la o coloană octogonală.
    const faceted = geometry.toNonIndexed()
    faceted.computeVertexNormals()
    geometry.dispose()
    geometry = faceted
  }
  geometry.translate(x, y + h / 2, z)
  return geometry
}

/** Coloană cu bază și capitel. */
export function column(radius: number, h: number, x: number, z: number, segments = 20) {
  const r = radius
  return [
    box(r * 2.9, 0.5, r * 2.9, x, 0, z),
    cylinder(r * 1.2, 0.3, x, 0.5, z, segments),
    cylinder(r, h - 1.7, x, 0.8, z, segments),
    cylinder(r * 1.25, 0.35, x, h - 0.9, z, segments),
    box(r * 2.8, 0.55, r * 2.8, x, h - 0.55, z),
  ]
}

/**
 * A pleated curtain on an end wall (`x` = the plane it hangs in), facing +x. `s` runs across the curtain from 0 to 1,
 * `t` up from its foot to its top; `edges(t)` gives the two z edges at height t (a tied-back curtain narrows at the
 * tie and flares below it), `bottom(s)` the height of its lower hem (a swagged valance dips between its swags).
 * The folds are a sine in x, deeper where the cloth is gathered.
 */
export function pleatedDrape(
  x: number,
  top: number,
  edges: (t: number) => [number, number],
  bottom: (s: number) => number,
  folds: number,
  depth: number,
) {
  const across = Math.max(24, folds * 8)
  const geometry = new PlaneGeometry(1, 1, across, 40)
  const position = geometry.attributes.position
  const [z0, z1] = edges(1)
  const full = Math.abs(z1 - z0)
  for (let i = 0; i < position.count; i++) {
    const s = position.getX(i) + 0.5
    const t = position.getY(i) + 0.5
    const [a, b] = edges(t)
    const gather = Math.sqrt(full / Math.max(0.2, Math.abs(b - a)))
    const y0 = bottom(s)
    position.setXYZ(i, x + depth * gather * Math.sin(s * folds * Math.PI * 2), y0 + (top - y0) * t, a + (b - a) * s)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** Pardoseală: plan orizontal care privește în sus. */
export function floorPlane(w: number, d: number, x = 0, y = 0, z = 0) {
  const geometry = new PlaneGeometry(w, d)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(x, y, z)
  return geometry
}

/** Disc orizontal care privește în sus (covor rotund, blat). */
export function floorDisc(radius: number, x: number, y: number, z: number, segments = 64) {
  const geometry = new CircleGeometry(radius, segments)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(x, y, z)
  return geometry
}

/** Tavan: plan orizontal care privește în jos, deci invizibil de deasupra. */
export function ceilingPlane(w: number, d: number, x: number, y: number, z: number) {
  const geometry = new PlaneGeometry(w, d)
  geometry.rotateX(Math.PI / 2)
  geometry.translate(x, y, z)
  return geometry
}

/** Dreptunghi cu arc semicircular deasupra, cu baza în origine. */
function archShape(w: number, h: number) {
  const r = w / 2
  const straight = Math.max(h - r, 0.1)
  const shape = new Shape()
  shape.moveTo(-r, 0)
  shape.lineTo(r, 0)
  shape.lineTo(r, straight)
  shape.absarc(0, straight, r, 0, Math.PI, false)
  shape.lineTo(-r, 0)
  return new ShapeGeometry(shape, 14)
}

/**
 * Așază un panou plat pe un perete al sălii, cu fața spre interior.
 * `u` e poziția de-a lungul peretelui, `y` baza panoului, `inset` distanța față de perete.
 */
export function onWall(
  side: Side,
  length: number,
  depth: number,
  u: number,
  y: number,
  w: number,
  h: number,
  options: { arched?: boolean; inset?: number } = {},
) {
  const inset = options.inset ?? 0.05
  const geometry = options.arched ? archShape(w, h) : new PlaneGeometry(w, h).translate(0, h / 2, 0)
  if (side === '-z') geometry.translate(u, y, -depth / 2 + inset)
  else if (side === '+z') geometry.rotateY(Math.PI).translate(u, y, depth / 2 - inset)
  else if (side === '-x') geometry.rotateY(Math.PI / 2).translate(-length / 2 + inset, y, u)
  else geometry.rotateY(-Math.PI / 2).translate(length / 2 - inset, y, u)
  return geometry
}

/** O cutie lipită de perete (pilastru, lambriu, balcon), ieșită `out` metri spre interior. */
export function wallBox(
  side: Side,
  length: number,
  depth: number,
  u: number,
  y: number,
  w: number,
  h: number,
  out: number,
) {
  if (side === '-z') return box(w, h, out, u, y, -depth / 2 + out / 2)
  if (side === '+z') return box(w, h, out, u, y, depth / 2 - out / 2)
  if (side === '-x') return box(out, h, w, -length / 2 + out / 2, y, u)
  return box(out, h, w, length / 2 - out / 2, y, u)
}

/** Cei patru pereți, văzuți doar din interior. */
export function walls(length: number, height: number, depth: number) {
  return [
    onWall('-z', length, depth, 0, 0, length, height, { inset: 0 }),
    onWall('+z', length, depth, 0, 0, length, height, { inset: 0 }),
    onWall('-x', length, depth, 0, 0, depth, height, { inset: 0 }),
    onWall('+x', length, depth, 0, 0, depth, height, { inset: 0 }),
  ]
}

/** Candelabru: tijă, două cercuri și becuri. Întoarce separat partea aurie și becurile. */
export function chandelier(x: number, top: number, z: number, radius: number, drop: number) {
  const gold: BufferGeometry[] = []
  const bulbs: BufferGeometry[] = []
  gold.push(cylinder(0.05, drop, x, top - drop, z, 6))
  const rings: [number, number][] = [
    [radius, top - drop],
    [radius * 0.6, top - drop + radius * 0.45],
  ]
  for (const [r, y] of rings) {
    const ring = new TorusGeometry(r, Math.max(0.05, radius * 0.045), 6, 28)
    ring.rotateX(Math.PI / 2)
    ring.translate(x, y, z)
    gold.push(ring)
    const count = Math.max(6, Math.round(r * 9))
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      const bulb = new SphereGeometry(Math.max(0.09, radius * 0.085), 8, 6)
      bulb.translate(x + Math.cos(a) * r, y + 0.16, z + Math.sin(a) * r)
      bulbs.push(bulb)
    }
  }
  return { gold, bulbs }
}

/** Inel plin (blatul unei mese rotunde), între două raze și două înălțimi. */
export function ring(inner: number, outer: number, y0: number, y1: number, segments = 72) {
  const profile = [
    new Vector2(inner, y0),
    new Vector2(outer, y0),
    new Vector2(outer, y1),
    new Vector2(inner, y1),
    new Vector2(inner, y0),
  ]
  return new LatheGeometry(profile, segments)
}

/**
 * A coffered ceiling hung at `y`: a grid of ribs over a `w` × `d` area (X × Z) and a gilded rosette in each
 * field. Returns the ribs (`trim`) and the rosettes (`gold`) apart.
 */
export function coffers(w: number, d: number, x: number, y: number, z: number, cell: number) {
  const ribs: BufferGeometry[] = []
  const roses: BufferGeometry[] = []
  const nx = Math.max(1, Math.round(w / cell))
  const nz = Math.max(1, Math.round(d / cell))
  const cx = w / nx
  const cz = d / nz
  for (let i = 0; i <= nx; i++) ribs.push(box(0.28, 0.35, d, x - w / 2 + i * cx, y - 0.35, z))
  for (let j = 0; j <= nz; j++) ribs.push(box(w, 0.35, 0.28, x, y - 0.35, z - d / 2 + j * cz))
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const rose = new CylinderGeometry(Math.min(cx, cz) * 0.16, Math.min(cx, cz) * 0.22, 0.12, 12)
      rose.translate(x - w / 2 + (i + 0.5) * cx, y - 0.06, z - d / 2 + (j + 0.5) * cz)
      roses.push(rose)
    }
  }
  return { ribs, roses }
}

/**
 * A balustrade standing on `y`: plinth, turned balusters and a hand rail, `h` tall. It runs from `from` to `to`
 * along X at depth `at` (`along: 'x'`), or along Z at `x = at` (`along: 'z'`).
 */
export function balustrade(from: number, to: number, at: number, y: number, h = 1, along: 'x' | 'z' = 'x') {
  const length = Math.abs(to - from)
  const mid = (from + to) / 2
  // Built along X around the origin, then turned and moved into place.
  const parts: BufferGeometry[] = [box(length, 0.16, 0.36, 0, y, 0), box(length + 0.1, 0.14, 0.42, 0, y + h - 0.14, 0)]
  const count = Math.max(2, Math.round(length / 0.32))
  const profile = [
    new Vector2(0, 0),
    new Vector2(0.09, 0),
    new Vector2(0.06, 0.18),
    new Vector2(0.11, 0.42),
    new Vector2(0.05, 0.66),
    new Vector2(0.08, h - 0.3),
    new Vector2(0, h - 0.3),
  ]
  for (let i = 0; i <= count; i++) {
    parts.push(new LatheGeometry(profile, 6).translate(-length / 2 + (length * i) / count, y + 0.16, 0))
  }
  for (const part of parts) {
    if (along === 'z') part.rotateY(Math.PI / 2).translate(at, 0, mid)
    else part.translate(mid, 0, at)
  }
  return parts
}

/** A wall sconce: a gilded back plate and a lit globe in front of it. Returns the gold and glow parts. */
export function sconce(side: Side, length: number, depth: number, u: number, y: number) {
  const plate = wallBox(side, length, depth, u, y, 0.22, 0.5, 0.08)
  const globe = new SphereGeometry(0.17, 10, 8)
  const off = 0.32
  if (side === '-z') globe.translate(u, y + 0.45, -depth / 2 + off)
  else if (side === '+z') globe.translate(u, y + 0.45, depth / 2 - off)
  else if (side === '-x') globe.translate(-length / 2 + off, y + 0.45, u)
  else globe.translate(length / 2 - off, y + 0.45, u)
  return { gold: [plate], glow: [globe] }
}

/** A flat rectangular frame lying on the floor (a carpet border), `band` wide, at height `y`. */
export function floorFrame(w: number, d: number, band: number, x: number, y: number, z: number) {
  return [
    floorPlane(w, band, x, y, z - d / 2 + band / 2),
    floorPlane(w, band, x, y, z + d / 2 - band / 2),
    floorPlane(band, d - band * 2, x - w / 2 + band / 2, y, z),
    floorPlane(band, d - band * 2, x + w / 2 - band / 2, y, z),
  ]
}

/** A raised frame on a wall (panel moulding), `w` × `h`, with a bar `bar` wide. */
export function wallFrame(side: Side, length: number, depth: number, u: number, y: number, w: number, h: number, bar = 0.12, out = 0.16) {
  return [
    wallBox(side, length, depth, u, y, w, bar, out),
    wallBox(side, length, depth, u, y + h - bar, w, bar, out),
    wallBox(side, length, depth, u - w / 2 + bar / 2, y, bar, h, out),
    wallBox(side, length, depth, u + w / 2 - bar / 2, y, bar, h, out),
  ]
}
