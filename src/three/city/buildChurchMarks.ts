import {
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RingGeometry,
  Shape,
  Vector2,
} from 'three'
import type { Church } from '../../content/churches'
import { PALACE } from '../palace/massing'
import type { CityData } from './buildCity'

/**
 * The moved churches, picked out on today's city: their OpenStreetMap footprints redrawn in bronze, a little
 * taller and wider than the white model, and a thin ring on the ground that breathes slowly. All of it shows only
 * while "Moved churches" is on; the open church is brighter, the others step back.
 */

const BRONZE = new Color('#b0824a')
const BRONZE_LIGHT = new Color('#d8a25c')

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

/** A footprint raised to `height`, slightly grown around its middle so it covers the white volume. */
function volume(ring: P[], height: number) {
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length
  const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length
  const grow = 1.06
  // Shape space (x, −z), extruded along its own z, then turned so that the extrusion goes up.
  const shape = new Shape(ring.map(([x, z]) => new Vector2(cx + (x - cx) * grow, -(cz + (z - cz) * grow))))
  const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

export type ChurchMarks = {
  group: Group
  /** `shown`: 0..1, the mode; `open`: the church in focus or `null`; `time` in seconds, for the ring's breath. */
  update: (shown: number, open: number | null, time: number, still: boolean) => void
  dispose: () => void
}

export function buildChurchMarks(city: CityData, churches: Church[]): ChurchMarks {
  const group = new Group()
  group.position.y = PALACE.ground
  group.visible = false

  const items = churches.map((church) => {
    const material = new MeshLambertMaterial({ color: BRONZE, transparent: true, opacity: 0 })
    const ringMaterial = new MeshBasicMaterial({
      color: BRONZE,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
    })
    const pulseMaterial = ringMaterial.clone()
    const item = new Group()

    for (const point of church.marks) {
      for (const [tall, outer] of city.buildings) {
        const ring = ringOf(outer)
        if (!inside(point, ring)) continue
        const mesh = new Mesh(volume(ring, tall / 10 + 0.8), material)
        mesh.renderOrder = 2
        item.add(mesh)
        break
      }
    }

    const ring = new Mesh(new RingGeometry(26, 27.6, 64), ringMaterial)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(church.at[0], 0.6, church.at[2])
    ring.renderOrder = 3
    const pulse = new Mesh(new RingGeometry(26, 27, 64), pulseMaterial)
    pulse.rotation.x = -Math.PI / 2
    pulse.position.copy(ring.position)
    pulse.renderOrder = 3
    item.add(ring, pulse)
    group.add(item)
    return { material, ringMaterial, pulseMaterial, pulse, item }
  })

  return {
    group,
    update(shown, open, time, still) {
      group.visible = shown > 0.004
      if (!group.visible) return
      items.forEach(({ material, ringMaterial, pulseMaterial, pulse }, i) => {
        const focused = open === i
        const weight = open === null ? 1 : focused ? 1 : 0.35
        material.opacity = shown * weight * 0.95
        material.color.copy(focused ? BRONZE_LIGHT : BRONZE)
        ringMaterial.opacity = shown * weight * 0.85
        // The breath: the outer ring grows and fades, once every 2.4 s (staggered from church to church).
        const phase = still ? 0.35 : ((time / 2.4 + i * 0.17) % 1 + 1) % 1
        const scale = 1 + phase * (focused ? 0.9 : 0.6)
        pulse.scale.set(scale, scale, 1)
        pulseMaterial.opacity = shown * weight * 0.6 * (1 - MathUtils.smoothstep(phase, 0.1, 1))
      })
    },
    dispose() {
      for (const { material, ringMaterial, pulseMaterial, item } of items) {
        item.traverse((object) => (object as Mesh).geometry?.dispose())
        material.dispose()
        ringMaterial.dispose()
        pulseMaterial.dispose()
      }
    },
  }
}
