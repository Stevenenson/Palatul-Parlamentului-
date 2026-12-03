import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Texture,
  TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * A carved, gilded picture frame round a hologram's video, in the manner of the palace's gilding: a moulded
 * profile (sight edge, a beaded inner edge, a cove, a raised torus, an outer bead), a dark velvet slip inside it,
 * leaf clusters on the corners, a shell crest on top and a smaller one below, and rosettes on the sides.
 *
 * The frame's opening follows the video (`setSize`): the moulding is rebuilt when the size changes, the
 * ornaments are only moved and scaled. Everything stands in the XY plane, facing +Z, centred on the picture.
 */

/** The moulding's cross-section: `[outward, forward]`, in frame widths, from the sight edge to the outer edge. */
const PROFILE: [number, number][] = [
  [0, 0.04],
  [0.05, 0.13],
  [0.1, 0.17],
  [0.16, 0.15],
  [0.21, 0.09],
  [0.33, 0.07],
  [0.43, 0.15],
  [0.53, 0.29],
  [0.62, 0.36],
  [0.71, 0.33],
  [0.78, 0.22],
  [0.84, 0.21],
  [0.9, 0.25],
  [0.96, 0.18],
  [1, 0.02],
]
/** How deep the moulding stands, as a share of the frame's width. */
const DEPTH = 0.62
/** Where the pearls of the inner bead sit on the profile. */
const PEARL_AT = 0.1

// Antique gilding: warm highlights, deep brown in the hollows (the frames in the palace's style are not yellow).
const GOLD_LIGHT = new Color('#e0bd6e')
const GOLD_DEEP = new Color('#2e1e0a')

/** Colours each vertex by how far forward it stands: the hollows of the carving darken, as on old gilding. */
function shade(geometry: BufferGeometry, front: number) {
  const position = geometry.getAttribute('position')
  const colors: number[] = []
  const c = new Color()
  for (let i = 0; i < position.count; i++) {
    const k = Math.min(1, Math.max(0, position.getZ(i) / front))
    c.copy(GOLD_DEEP).lerp(GOLD_LIGHT, Math.pow(k, 0.8))
    colors.push(c.r, c.g, c.b)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

/** The moulding for an opening `w` × `h`, `fw` wide: one ring of the rectangle per profile point, mitred corners. */
function moulding(w: number, h: number, fw: number) {
  const rings = PROFILE.map(([u, z]) => {
    const x = w / 2 + u * fw
    const y = h / 2 + u * fw
    return { corners: [[-x, -y], [x, -y], [x, y], [-x, y]], z: z * fw * DEPTH }
  })
  const positions: number[] = []
  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r]
    const b = rings[r + 1]
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4
      const [a0x, a0y] = a.corners[k]
      const [a1x, a1y] = a.corners[n]
      const [b0x, b0y] = b.corners[k]
      const [b1x, b1y] = b.corners[n]
      // Two triangles facing +Z (the inner ring goes anticlockwise, the outer one lies outside it).
      positions.push(a0x, a0y, a.z, b0x, b0y, b.z, b1x, b1y, b.z)
      positions.push(a0x, a0y, a.z, b1x, b1y, b.z, a1x, a1y, a.z)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** The pearls along the inner bead, about two per frame width. */
function pearls(w: number, h: number, fw: number) {
  const x = w / 2 + PEARL_AT * fw
  const y = h / 2 + PEARL_AT * fw
  const z = 0.18 * fw * DEPTH
  const r = fw * 0.045
  const step = r * 2.6
  const parts: BufferGeometry[] = []
  const side = (x0: number, y0: number, x1: number, y1: number) => {
    const length = Math.hypot(x1 - x0, y1 - y0)
    const count = Math.max(2, Math.floor(length / step))
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count
      parts.push(new SphereGeometry(r, 6, 4).translate(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z))
    }
  }
  side(-x, -y, x, -y)
  side(x, -y, x, y)
  side(x, y, -x, y)
  side(-x, y, -x, -y)
  const merged = mergeGeometries(parts.map((p) => p.deleteAttribute('uv')))
  for (const p of parts) p.dispose()
  return merged
}

/**
 * The carving along the raised torus: a running row of small leaves, each lying along its side, like the
 * leaf-and-berry mouldings of gilded frames.
 */
function carving(w: number, h: number, fw: number) {
  const u = 0.6
  const x = w / 2 + u * fw
  const y = h / 2 + u * fw
  const z = 0.33 * fw * DEPTH
  const size = fw * 0.13
  const parts: BufferGeometry[] = []
  const side = (x0: number, y0: number, x1: number, y1: number) => {
    const length = Math.hypot(x1 - x0, y1 - y0)
    const angle = Math.atan2(y1 - y0, x1 - x0)
    const count = Math.max(3, Math.floor(length / (size * 2.2)))
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count
      const bud = new SphereGeometry(1, 7, 5).scale(size * 1.1, size * 0.55, size * 0.4)
      bud.rotateZ(angle + (i % 2 ? 0.35 : -0.35))
      bud.translate(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z)
      parts.push(bud)
    }
  }
  side(-x, -y, x, -y)
  side(x, -y, x, y)
  side(x, y, -x, y)
  side(-x, y, -x, -y)
  const merged = mergeGeometries(parts.map((p) => p.deleteAttribute('uv')))
  for (const p of parts) p.dispose()
  return merged
}

/** A leaf: a rounded, swelling lobe (like carved acanthus), lying in the plane and reaching out along +X. */
function leaf(length: number, width: number) {
  const g = new SphereGeometry(1, 10, 6)
  g.scale(length / 2, width, width * 0.7)
  g.translate(length / 2, 0, 0)
  return g
}

/** A C-scroll: most of a torus, lying in the plane. */
function scroll(radius: number, tube: number) {
  return new TorusGeometry(radius, tube, 6, 18, Math.PI * 1.45)
}

/**
 * The corner ornament, for a frame one unit wide: a domed boss in a ring, with leaves fanning out of the corner.
 * It points along +X+Y (the top right corner); the others are turned copies.
 */
function cornerOrnament() {
  const parts: BufferGeometry[] = []
  parts.push(new SphereGeometry(0.3, 12, 8).scale(1, 1, 0.55))
  parts.push(new TorusGeometry(0.34, 0.06, 6, 20))
  for (const [angle, length] of [
    [Math.PI / 4, 0.95],
    [Math.PI / 4 - 0.55, 0.7],
    [Math.PI / 4 + 0.55, 0.7],
    [Math.PI / 4 - 1.05, 0.5],
    [Math.PI / 4 + 1.05, 0.5],
  ]) {
    parts.push(leaf(length, 0.16).rotateZ(angle))
  }
  for (const s of [-1, 1]) {
    parts.push(scroll(0.16, 0.035).rotateZ(Math.PI / 4 + s * 1.9).translate(Math.cos(Math.PI / 4 + s * 0.9) * 0.55, Math.sin(Math.PI / 4 + s * 0.9) * 0.55, 0.05))
  }
  return parts
}

/** The shell crest, one unit wide at its base: a fan of ribs over a half disc, with a scroll on each side. */
function crest(scale = 1) {
  const parts: BufferGeometry[] = []
  const ribs = 11
  for (let i = 0; i < ribs; i++) {
    const angle = (i / (ribs - 1)) * Math.PI
    parts.push(leaf(0.85, 0.11).rotateZ(angle))
  }
  // The upper half of a low dome, bulging forward: the shell's body.
  parts.push(new SphereGeometry(0.62, 14, 6, Math.PI, Math.PI, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.35))
  parts.push(new SphereGeometry(0.16, 10, 8).scale(1, 1, 0.7))
  for (const s of [-1, 1]) {
    // Mirrored by angle, not by a negative scale (which would turn the faces inside out).
    parts.push(scroll(0.24, 0.05).rotateZ(s > 0 ? -0.4 : Math.PI + 0.4 - Math.PI * 1.45).translate(s * 0.95, 0.12, 0.02))
    parts.push(leaf(0.55, 0.12).rotateZ(s > 0 ? -0.15 : Math.PI + 0.15).translate(s * 0.55, -0.05, 0.02))
  }
  for (const p of parts) p.scale(scale, scale, scale)
  return parts
}

/** A rosette for the middle of the sides. */
function rosette() {
  const parts: BufferGeometry[] = [new SphereGeometry(0.16, 10, 8).scale(1, 1, 0.7)]
  for (let i = 0; i < 6; i++) parts.push(leaf(0.3, 0.1).rotateZ((i / 6) * Math.PI * 2))
  return parts
}

/** Merges ornament parts into one geometry, coloured like the moulding. */
function ornament(parts: BufferGeometry[]) {
  const merged = mergeGeometries(
    parts.map((p) => {
      const plain = p.index ? p.toNonIndexed() : p
      if (plain.getAttribute('uv')) plain.deleteAttribute('uv')
      return plain
    }),
  )
  for (const p of parts) p.dispose()
  merged.computeVertexNormals()
  return shade(merged, 0.4)
}

export type OrnateFrame = {
  group: Group
  /** The opening, in metres: the size of the picture it frames. */
  setSize: (width: number, height: number) => void
  dispose: () => void
}

/** `environment`: a small reflection map for the gilding (see `Holograms.tsx`); the scene itself has none. */
export function buildOrnateFrame(environment: Texture | null): OrnateFrame {
  const gold = new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.9,
    roughness: 0.36,
    envMap: environment,
    envMapIntensity: 0.95,
  })
  const velvet = new MeshStandardMaterial({ color: '#2a1714', roughness: 1 })

  const group = new Group()
  const mould = new Mesh(new BufferGeometry(), gold)
  const beads = new Mesh(new BufferGeometry(), gold)
  const leaves = new Mesh(new BufferGeometry(), gold)
  const slip = new Mesh(new BufferGeometry(), velvet)
  group.add(mould, beads, leaves, slip)

  const cornerGeometry = ornament(cornerOrnament())
  const crestGeometry = ornament(crest())
  const rosetteGeometry = ornament(rosette())
  const corners = [0, 1, 2, 3].map((k) => {
    const mesh = new Mesh(cornerGeometry, gold)
    // Top right, top left, bottom left, bottom right.
    mesh.rotation.z = (k * Math.PI) / 2
    group.add(mesh)
    return mesh
  })
  const top = new Mesh(crestGeometry, gold)
  const bottom = new Mesh(crestGeometry, gold)
  bottom.rotation.z = Math.PI
  const sides = [0, 1].map((k) => {
    const mesh = new Mesh(rosetteGeometry, gold)
    mesh.rotation.z = k * Math.PI
    group.add(mesh)
    return mesh
  })
  group.add(top, bottom)

  let built = { w: 0, h: 0 }
  return {
    group,
    setSize(w, h) {
      if (Math.abs(w - built.w) < 0.01 && Math.abs(h - built.h) < 0.01) return
      built = { w, h }
      // As wide as a real gilded frame on a picture this size: about a seventh of its shorter side.
      const fw = Math.min(w, h) * 0.14
      const slipWidth = fw * 0.12
      // The velvet slip is a thin band inside the moulding, just round the picture.
      const sw = w + slipWidth * 2
      const sh = h + slipWidth * 2
      mould.geometry.dispose()
      mould.geometry = shade(moulding(sw, sh, fw), fw * DEPTH * 0.36)
      beads.geometry.dispose()
      beads.geometry = shade(pearls(sw, sh, fw), fw * DEPTH * 0.2)
      leaves.geometry.dispose()
      leaves.geometry = shade(carving(sw, sh, fw), fw * DEPTH * 0.5)
      slip.geometry.dispose()
      const band = moulding(w, h, slipWidth)
      band.scale(1, 1, 0.2)
      slip.geometry = band

      const ox = sw / 2 + fw * 0.5
      const oy = sh / 2 + fw * 0.5
      const z = fw * DEPTH * 0.3
      corners.forEach((mesh, k) => {
        mesh.position.set(k === 0 || k === 3 ? ox : -ox, k < 2 ? oy : -oy, z)
        mesh.scale.setScalar(fw * 1.45)
      })
      top.position.set(0, sh / 2 + fw * 0.95, z)
      top.scale.setScalar(fw * 1.9)
      bottom.position.set(0, -sh / 2 - fw * 0.85, z)
      bottom.scale.setScalar(fw * 1.2)
      sides.forEach((mesh, k) => {
        mesh.position.set(k === 0 ? sw / 2 + fw * 0.62 : -sw / 2 - fw * 0.62, 0, z + fw * 0.1)
        mesh.scale.setScalar(fw * 1.3)
      })
    },
    dispose() {
      for (const mesh of [mould, beads, leaves, slip]) mesh.geometry.dispose()
      cornerGeometry.dispose()
      crestGeometry.dispose()
      rosetteGeometry.dispose()
      gold.dispose()
      velvet.dispose()
    },
  }
}
