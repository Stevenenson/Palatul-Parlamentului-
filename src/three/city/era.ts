import { MathUtils } from 'three'

/**
 * The time journey at the top of the tour. `era` runs from 0 (the Uranus neighbourhood, before
 * 1984) through 0.5 (the building site, 1984–89) to 1 (today). Everything that changes with time
 * reads its own amount from here, so the steps of the story stay in one place.
 */

/** The data of the old neighbourhood, from `scripts/trace-uranus.mjs` (`public/data/uranus.json`). */
export type PastData = {
  source: string
  /** The area cleared in the 1980s, `[x, z, …]` in tenths of a metre. */
  zone: number[]
  /** The palace grounds: nothing of today stands there in the past. */
  core: number[]
  /** Points on old buildings that still stand. */
  keep: number[]
  /** Points on churches moved in the 1980s, at their new places. */
  moved: number[]
  /** Old streets: `[width, x, z, …]`. */
  streets: number[][]
  plots: { kind: 'monastery' | 'barracks' | 'institution' | 'market' | 'garden'; ring: number[] }[]
  /** Houses: `[height, x, z ×4]`, a rectangle each. */
  houses: number[][]
  /** Barracks, schools, the asylum, the market hall: same shape as the houses. */
  institutions: number[][]
  trees: number[]
  /** Named places, `[x, z]` in tenths of a metre. */
  marks: Record<'monastery' | 'uranus' | 'arsenal' | 'market', [number, number]>
}

// ——— The story, step by step ———

/** The old houses go: demolition starts as soon as we leave 1984. */
export const demolishAt = (era: number) => MathUtils.smoothstep(era, 0.08, 0.42)
/** Mihai Vodă church rolls to its new place. */
export const moveAt = (era: number) => MathUtils.smoothstep(era, 0.16, 0.42)
/** The Arsenal hill is cut into terraces for the palace. */
export const hillAt = (era: number) => 1 - MathUtils.smoothstep(era, 0.22, 0.5)
/** The smaller hill, with the monastery, is levelled after the church has left. */
export const spurAt = (era: number) => 1 - MathUtils.smoothstep(era, 0.36, 0.52)
/** The palace rises on the cut hill. */
export const riseAt = (era: number) => MathUtils.smoothstep(era, 0.25, 0.9)
/** The rest of the Civic Centre: boulevard blocks, parks, the cathedral. */
export const newerAt = (era: number) => MathUtils.smoothstep(era, 0.55, 0.96)
/** The dashed outline of the palace to come, drawn while the site is being cleared. */
export const outlineAt = (era: number) =>
  MathUtils.smoothstep(era, 0.12, 0.3) * (1 - MathUtils.smoothstep(era, 0.55, 0.75))

// ——— Which parts of today's city are newer than the old neighbourhood ———

type Point = [number, number]

const pointsOf = (flat: number[]): Point[] => {
  const out: Point[] = []
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i] / 10, flat[i + 1] / 10])
  return out
}

function inside(p: Point, ring: Point[]) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

export type NewerTest = {
  /** A building of today (`ring` in tenths of a metre, `height` in metres): was it built for the Civic Centre? */
  building: (ring: number[], height: number) => boolean
  /** A ground feature (street, park, tree) at `x, z` in metres: is it in the cleared area? */
  ground: (x: number, z: number) => boolean
}

/**
 * The same rule as `isNewer` in `scripts/trace-uranus.mjs`: inside the cleared area, everything in the
 * palace grounds and every large block is newer; the old buildings that still stand are not; the
 * moved churches are, at their new places.
 */
export function newerTest(past: PastData): NewerTest {
  const zone = pointsOf(past.zone)
  const core = pointsOf(past.core)
  const keep = pointsOf(past.keep)
  const moved = pointsOf(past.moved)
  return {
    building(flat, height) {
      const ring = pointsOf(flat)
      let cx = 0
      let cz = 0
      for (const p of ring) {
        cx += p[0] / ring.length
        cz += p[1] / ring.length
      }
      const c: Point = [cx, cz]
      if (keep.some((k) => Math.hypot(k[0] - cx, k[1] - cz) < 30 || inside(k, ring))) return false
      if (moved.some((m) => inside(m, ring) || Math.hypot(m[0] - cx, m[1] - cz) < 12)) return true
      if (!inside(c, zone)) return false
      let area = 0
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
      }
      return inside(c, core) || Math.abs(area / 2) >= 450 || height >= 16
    },
    ground: (x, z) => inside([x, z], zone),
  }
}
