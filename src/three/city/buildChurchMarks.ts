import {
  Color,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RingGeometry,
} from 'three'
import type { Church } from '../../content/churches'
import { PALACE } from '../palace/massing'

/**
 * The moved churches, picked out on today's city: a bronze ring on the ground around each one, with a second ring
 * that breathes slowly outwards. It shows only while "Moved churches" is on; the open church's ring is the
 * strongest, the others step back. The churches themselves are detailed models (`buildChurches.ts`).
 */

const BRONZE = new Color('#b0824a')
const BRONZE_LIGHT = new Color('#d8a25c')

export type ChurchMarks = {
  group: Group
  /** `shown`: 0..1, the mode; `open`: the church in focus or `null`; `time` in seconds, for the ring's breath. */
  update: (shown: number, open: number | null, time: number, still: boolean) => void
  dispose: () => void
}

export function buildChurchMarks(churches: Church[]): ChurchMarks {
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

    // The churches themselves are detailed models (`buildChurches.ts`); here only the ring on the ground.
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
