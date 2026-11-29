// The Uranus neighbourhood before the palace, traced from the 1911 city plan.
//   node scripts/trace-uranus.mjs   → writes public/data/uranus.json
//
// Source of the street layout: "Planul orașului București, ediția oficială, 1911, scara 1:5000"
// (Serviciul Geografic al Armatei), public domain, on Wikimedia Commons as
// "București, harta 1911, Serviciul Geografic al Armatei.jpg" (10,000 × 8,487 px). The scan is only
// looked at; it is not stored in the repo.
//
// Every point below is a pixel on that scan. Five buildings that still stand where they stood in
// 1911 tie the plan to the model (Palace of Justice, Antim church, the Patriarchal Cathedral,
// Spiridon Nou church; their positions today come from OpenStreetMap): a similarity transform fits
// them within 5–16 m. The streets are traced by hand, a few metres off at best; the houses along them
// are generated (lots, depths and heights are illustrative, not surveyed).
//
// Output, in the model's system (tenths of a metre, +X north, +Z east, origin at the palace centre),
// in the same shapes as `oras.json`: streets as `[width, x, z, …]`, rings as `[x, z, …]`, houses as
// `[height, x, z ×4]`. The script also reads `oras.json`, so that the generated houses keep clear of the
// old buildings that still stand. Rerun it after `fetch-city.mjs`.
import { readFile, writeFile } from 'node:fs/promises'

// ——— From the plan's pixels to the model ———

/** Least-squares fit on the five landmarks: model (east + i·north) = A · (u − i·v) + B. */
const A = { re: 1.0017005402426427, im: 0.08181695424350112 }
const B = { re: -4544.728191312424, im: 4402.829753855309 }

/** A pixel on the plan → model `[x, z]` in metres (x north, z east). */
const toModel = ([u, v]) => {
  const east = A.re * u + A.im * v + B.re
  const north = A.im * u - A.re * v + B.im
  return [north, east]
}

// ——— What was traced ———

/**
 * The area cleared for the palace, the Civic Centre and Unirii Boulevard, drawn generously around
 * today's palace grounds, Izvor Park and the boulevard's blocks. Model metres `[x, z]`.
 * Inside it, today's large blocks and everything in the palace grounds are "newer" (see
 * `src/three/city/era.ts`); outside it, the city stays as it is today.
 */
const ZONE = [
  [520, -650],
  [600, 150],
  [560, 620],
  [115, 620],
  [115, 1300],
  [-200, 1300],
  [-200, 500],
  [-550, 350],
  [-600, -650],
]
/** The palace grounds: here nothing of today stands in the past. */
const CORE = [
  [450, -650],
  [450, 330],
  [-450, 330],
  [-450, -650],
]
/** Buildings that stood here before 1984 and still do (OpenStreetMap positions). */
const KEEP = [
  [-102, 539], // Antim Monastery church
  [-117, 509], // Antim Monastery
  [147, 1017], // Domnița Bălașa church
]
/** Churches moved in the 1980s: at their new places they belong to the present. */
const MOVED = [
  [484, 433], // Mihai Vodă church, moved in 1985
  [-257, 386], // Schitul Maicilor church
  [-105, 831], // Sfântul Ilie – Rahova church
]

/** Streets on the plan: name (only where the plan writes it), width in metres, pixel points. */
const STREETS = [
  { name: 'Mihai Vodă', w: 10, p: [[4620, 4200], [4700, 4300], [4760, 4410], [4800, 4500]] },
  { w: 10, p: [[3470, 4660], [3590, 4575], [3860, 4450], [4090, 4330], [4300, 4240], [4420, 4190]] },
  { name: 'Carol Davila', w: 9, p: [[3440, 4560], [3590, 4575]] },
  {
    name: 'Calea 13 Septembrie',
    w: 12,
    p: [[3950, 5290], [4060, 5060], [4150, 4870], [4175, 4760], [4200, 4560], [4195, 4420], [4190, 4330]],
  },
  { name: 'Uranus', w: 6, p: [[4040, 4580], [4100, 4500], [4160, 4420], [4190, 4380]] },
  { name: 'Saturn', w: 5, p: [[3960, 4560], [4100, 4400], [4130, 4360]] },
  { name: 'Puțul cu Apă Rece', w: 7, p: [[3920, 4660], [4050, 4590], [4150, 4520], [4200, 4450]] },
  { name: 'Izvor', w: 7, p: [[3890, 4440], [3900, 4560], [3910, 4680]] },
  { name: 'Fântânei', w: 5, p: [[4220, 4560], [4270, 4440]] },
  { w: 6, p: [[4000, 4250], [4140, 4340], [4240, 4370]] },
  { name: 'Militari', w: 7, p: [[4040, 4855], [4200, 4862], [4340, 4870]] },
  { name: 'Cazărmii', w: 8, p: [[3670, 4980], [4000, 4935], [4140, 4950], [4300, 4955]] },
  { w: 7, p: [[4380, 4790], [4450, 4770], [4690, 4780]] },
  { name: 'Plevnei', w: 9, p: [[3440, 4970], [3670, 4980]] },
  { name: 'Schitul Maicilor', w: 7, p: [[4270, 5000], [4440, 4920], [4520, 4880]] },
  { name: 'Meteorilor', w: 6, p: [[3890, 5220], [4240, 5230]] },
  { name: 'Arionoaia', w: 6, p: [[3940, 5280], [4240, 5270]] },
  { w: 5, p: [[3910, 5020], [4240, 5025]] },
  { w: 5, p: [[3910, 5100], [4240, 5105]] },
  { w: 5, p: [[3910, 5165], [4240, 5170]] },
  { w: 5, p: [[4060, 4960], [4060, 5280]] },
  { w: 5, p: [[4160, 4960], [4160, 5280]] },
  { name: 'Antim', w: 8, p: [[4330, 5280], [4500, 5120]] },
  { w: 7, p: [[4450, 4890], [4650, 4740], [4750, 4680]] },
  { name: 'Sapienței', w: 6, p: [[4450, 4310], [4570, 4330], [4680, 4320]] },
  { name: 'Poliției', w: 6, p: [[4700, 4350], [4700, 4500], [4690, 4590]] },
  { w: 5, p: [[4630, 4350], [4650, 4470]] },
  { name: 'Sfinții Apostoli', w: 6, p: [[4510, 4520], [4750, 4530]] },
  { name: 'Arsenalului', w: 6, p: [[4490, 4370], [4510, 4570], [4520, 4720]] },
  { name: 'Apolodor', w: 6, p: [[4630, 4680], [4780, 4590], [4870, 4530]] },
  { w: 5, p: [[4470, 4720], [4650, 4640]] },
  { w: 5, p: [[4880, 4720], [5000, 4710]] },
  { name: 'Calea Rahovei', w: 12, p: [[4650, 5090], [4850, 4940], [5010, 4820], [5130, 4720], [5210, 4620]] },
  { name: 'Bulevardul Maria', w: 14, p: [[4750, 5150], [5010, 5000], [5170, 4890], [5330, 4760]] },
  { name: 'Bibescu Vodă', w: 10, p: [[5270, 4820], [5410, 4980]] },
  { w: 5, p: [[4750, 5020], [4760, 5120]] },
  { w: 6, p: [[4830, 4680], [4850, 4880]] },
]

/**
 * Large plots on the plan, with no houses of their own: the monastery on its hill, the barracks
 * and schools of the Arsenal hill, the Bălașa asylum, the vegetable market and an open field.
 */
const PLOTS = [
  { kind: 'monastery', name: 'Mihai Vodă Monastery', p: [[4375, 4195], [4465, 4195], [4465, 4285], [4375, 4285]] },
  {
    kind: 'barracks',
    name: 'Alexandria barracks',
    p: [[4090, 4740], [4170, 4660], [4220, 4560], [4320, 4470], [4370, 4480], [4330, 4700], [4290, 4880], [4220, 4860], [4100, 4800]],
  },
  { kind: 'barracks', name: 'Cuza barracks', p: [[3700, 4810], [3940, 4810], [3940, 4920], [3700, 4920]] },
  { kind: 'barracks', name: 'Officers’ school', p: [[3510, 4800], [3690, 4800], [3690, 4910], [3510, 4910]] },
  { kind: 'institution', name: 'Bălașa asylum', p: [[4990, 4690], [5130, 4690], [5130, 4800], [4990, 4800]] },
  { kind: 'market', name: 'Vegetable market', p: [[5200, 4760], [5450, 4750], [5450, 4980], [5250, 4950]] },
  { kind: 'garden', p: [[3620, 4590], [3880, 4590], [3880, 4700], [3620, 4700]] },
]

/** The steep, hatched edge of the Arsenal hill on the plan: no houses on it. Pixel points. */
const SLOPE = [
  [3520, 4677], [3777, 4691], [3991, 4620], [4163, 4491], [4277, 4406], [4363, 4391],
  [4406, 4449], [4391, 4620], [4334, 4806], [4277, 4977],
]

/** Places named on the plan, for the labels: pixel points. */
const MARKS = {
  monastery: [4420, 4240],
  uranus: [4090, 4480],
  arsenal: [4300, 4640],
  market: [5320, 4860],
}

// ——— Geometry ———

const inside = (p, ring) => {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

const area = (ring) => {
  let a = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
  return Math.abs(a / 2)
}

const centroid = (ring) => ring.reduce((c, p) => [c[0] + p[0] / ring.length, c[1] + p[1] / ring.length], [0, 0])

/** Same rule as `isNewer` in `src/three/city/era.ts`. */
function isNewer(ring, height) {
  const c = centroid(ring)
  if (KEEP.some((k) => Math.hypot(k[0] - c[0], k[1] - c[1]) < 30 || inside(k, ring))) return false
  if (MOVED.some((m) => inside(m, ring) || Math.hypot(m[0] - c[0], m[1] - c[1]) < 12)) return true
  if (!inside(c, ZONE)) return false
  return inside(c, CORE) || area(ring) >= 450 || height >= 16
}

/** A number in 0..1, always the same for the same inputs: the model comes out the same on every run. */
const noise = (x, z, salt = 0) => {
  const v = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453
  return v - Math.floor(v)
}

// ——— Occupancy: 2 m cells over the zone ———

const CELL = 2
const xs = ZONE.map((p) => p[0])
const zs = ZONE.map((p) => p[1])
const X0 = Math.min(...xs) - 20
const Z0 = Math.min(...zs) - 20
const NX = Math.ceil((Math.max(...xs) + 20 - X0) / CELL)
const NZ = Math.ceil((Math.max(...zs) + 20 - Z0) / CELL)
const taken = new Uint8Array(NX * NZ)
const cellOf = (x, z) => [Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)]
const isTaken = (x, z) => {
  const [i, j] = cellOf(x, z)
  if (i < 0 || j < 0 || i >= NX || j >= NZ) return true
  return taken[i * NZ + j] === 1
}

// Outside the zone nothing is generated.
for (let i = 0; i < NX; i++) {
  for (let j = 0; j < NZ; j++) {
    if (!inside([X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL], ZONE)) taken[i * NZ + j] = 1
  }
}

/** Marks every cell whose centre is inside a convex or concave ring (model metres). */
function markRing(ring, pad = 0) {
  const rx = ring.map((p) => p[0])
  const rz = ring.map((p) => p[1])
  const [i0, j0] = cellOf(Math.min(...rx) - pad, Math.min(...rz) - pad)
  const [i1, j1] = cellOf(Math.max(...rx) + pad, Math.max(...rz) + pad)
  for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) {
    for (let j = Math.max(0, j0); j <= Math.min(NZ - 1, j1); j++) {
      const p = [X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL]
      if (inside(p, ring) || (pad > 0 && distanceToRing(p, ring) < pad)) taken[i * NZ + j] = 1
    }
  }
}

function distanceToSegment(p, a, b) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const l2 = dx * dx + dz * dz
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
}

const distanceToRing = (p, ring) =>
  Math.min(...ring.map((a, k) => distanceToSegment(p, a, ring[(k + 1) % ring.length])))

/** Marks a corridor of half-width `r` along a polyline. */
function markLine(points, r) {
  for (let k = 0; k + 1 < points.length; k++) {
    const a = points[k]
    const b = points[k + 1]
    const [i0, j0] = cellOf(Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r)
    const [i1, j1] = cellOf(Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r)
    for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) {
      for (let j = Math.max(0, j0); j <= Math.min(NZ - 1, j1); j++) {
        if (distanceToSegment([X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL], a, b) < r) taken[i * NZ + j] = 1
      }
    }
  }
}

// ——— Build ———

const city = JSON.parse(await readFile(new URL('../public/data/oras.json', import.meta.url), 'utf8'))
const ringOf = (flat) => {
  const ring = []
  for (let i = 0; i + 1 < flat.length; i += 2) ring.push([flat[i] / 10, flat[i + 1] / 10])
  return ring
}
const lineOf = (flat) => ringOf(flat.slice(1))

// Old buildings that still stand keep their place, with a little room around them.
let kept = 0
for (const [height, outer] of city.buildings) {
  const ring = ringOf(outer)
  if (!inside(centroid(ring), ZONE) || isNewer(ring, height / 10)) continue
  markRing(ring, 3)
  kept++
}
// The river, as it runs today.
for (const river of city.rivers) markLine(lineOf(river), river[0] / 20 + 4)

const streets = STREETS.map((s) => ({ ...s, m: s.p.map(toModel) }))
for (const s of streets) markLine(s.m, s.w / 2 + 1)
const slope = SLOPE.map(toModel)
markLine(slope, 20)
const plots = PLOTS.map((plot) => ({ ...plot, m: plot.p.map(toModel) }))
for (const plot of plots) markRing(plot.m, 2)

const houses = []

/** A rectangle from a front-left corner, the street direction `t` and the inward normal `n`. */
function rect(origin, t, n, width, depth) {
  return [
    origin,
    [origin[0] + t[0] * width, origin[1] + t[1] * width],
    [origin[0] + t[0] * width + n[0] * depth, origin[1] + t[1] * width + n[1] * depth],
    [origin[0] + n[0] * depth, origin[1] + n[1] * depth],
  ]
}

/** Tries a rectangle: free cells all over it → it is placed and its cells taken. */
function place(corners, height) {
  const [o, a, , d] = corners
  const t = [a[0] - o[0], a[1] - o[1]]
  const n = [d[0] - o[0], d[1] - o[1]]
  const steps = (v) => Math.max(2, Math.ceil(Math.hypot(v[0], v[1]) / (CELL * 0.7)))
  const su = steps(t)
  const sv = steps(n)
  const cells = new Set()
  for (let i = 0; i <= su; i++) {
    for (let k = 0; k <= sv; k++) {
      const x = o[0] + (t[0] * i) / su + (n[0] * k) / sv
      const z = o[1] + (t[1] * i) / su + (n[1] * k) / sv
      if (isTaken(x, z)) return false
      const [ci, cj] = cellOf(x, z)
      cells.add(ci * NZ + cj)
    }
  }
  for (const c of cells) taken[c] = 1
  houses.push([Math.round(height * 10), ...corners.flatMap((p) => [Math.round(p[0] * 10), Math.round(p[1] * 10)])])
  return true
}

// Main streets first: they get the taller houses and the first pick of the corners.
for (const street of [...streets].sort((a, b) => b.w - a.w)) {
  const main = street.w >= 9
  for (const side of [1, -1]) {
    for (let k = 0; k + 1 < street.m.length; k++) {
      const a = street.m[k]
      const b = street.m[k + 1]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const t = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
      const n = [-t[1] * side, t[0] * side]
      let s = 2
      while (s < length - 4) {
        const r = noise(a[0] + s, a[1] - s, side)
        const lot = 8 + r * 8
        const gap = noise(a[0] - s, a[1] + s, 3) < 0.45 ? 0.4 : 1.5 + noise(s, side, 4) * 3
        const front = Math.min(lot - gap, length - 2 - s)
        if (front < 5) break
        const setback = street.w / 2 + 1.2 + (noise(s, a[0], 5) < 0.6 ? 0 : noise(a[1], s, 6) * 4)
        const depth = (main ? 12 : 9) + noise(a[0], s, 7) * 7
        const floors = main
          ? 1 + Math.floor(noise(s, a[1], 8) * 3.2)
          : noise(s, a[1], 8) < 0.78
            ? 1
            : 2
        const height = floors * 3.4 + 0.8
        const origin = [a[0] + t[0] * s + n[0] * setback, a[1] + t[1] * s + n[1] * setback]
        const built = place(rect(origin, t, n, front, depth), height)
        if (built && noise(origin[0], origin[1], 9) < 0.45) {
          // The Bucharest "casă vagon": a long, narrow wing running back along one side of the lot.
          const wing = 4 + noise(origin[1], origin[0], 10) * 2.5
          const back = [origin[0] + n[0] * (depth + 0.6), origin[1] + n[1] * (depth + 0.6)]
          place(rect(back, t, n, wing, 8 + noise(back[0], back[1], 11) * 10), 3.4 + 0.8)
        }
        s += built ? lot : 3
      }
    }
  }
}

// The inside of the blocks: smaller houses, turned like the nearest street, wherever there is room.
const segments = streets.flatMap((s) => s.m.slice(0, -1).map((a, k) => [a, s.m[k + 1]]))
for (let x = X0; x < X0 + NX * CELL; x += 13) {
  for (let z = Z0; z < Z0 + NZ * CELL; z += 13) {
    const p = [x + (noise(x, z, 20) - 0.5) * 6, z + (noise(z, x, 21) - 0.5) * 6]
    let best = null
    let distance = Infinity
    for (const [a, b] of segments) {
      const d = distanceToSegment(p, a, b)
      if (d < distance) {
        distance = d
        best = [a, b]
      }
    }
    if (!best || distance > 110 || noise(p[0], p[1], 22) < 0.12) continue
    const [a, b] = best
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    const n = [-t[1], t[0]]
    const width = 8 + noise(p[0], p[1], 23) * 6
    const depth = 8 + noise(p[1], p[0], 24) * 6
    const origin = [p[0] - (t[0] * width) / 2 - (n[0] * depth) / 2, p[1] - (t[1] * width) / 2 - (n[1] * depth) / 2]
    const floors = noise(p[0], p[1], 25) < 0.85 ? 1 : 2
    place(rect(origin, t, n, width, depth), floors * 3.4 + 0.8)
  }
}

// The large plots: barracks and schools as ranges of long buildings around a yard; the asylum and the
// market hall as single volumes; the monastery's cells along its walls (its church comes from `oldSite.ts`).
const institutions = []
for (const plot of plots) {
  if (plot.kind === 'garden') continue
  const ring = plot.m
  const c = centroid(ring)
  if (plot.kind === 'market') {
    const halls = rectAround(c, 64, 26, ring)
    institutions.push([90, ...halls.flatMap((p) => [Math.round(p[0] * 10), Math.round(p[1] * 10)])])
    continue
  }
  const depth = plot.kind === 'monastery' ? 7 : 12
  const height = plot.kind === 'monastery' ? 6 : plot.kind === 'institution' ? 13 : 10
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k]
    const b = ring[(k + 1) % ring.length]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (length < 30) continue
    const t = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    // Inward normal: towards the plot's centre.
    let n = [-t[1], t[0]]
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    if ((c[0] - mid[0]) * n[0] + (c[1] - mid[1]) * n[1] < 0) n = [-n[0], -n[1]]
    const inset = 5
    const start = [a[0] + t[0] * inset + n[0] * 3, a[1] + t[1] * inset + n[1] * 3]
    const corners = rect(start, t, n, length - 2 * inset - 4, depth)
    institutions.push([height * 10, ...corners.flatMap((p) => [Math.round(p[0] * 10), Math.round(p[1] * 10)])])
  }
}

function rectAround(c, length, width, ring) {
  // Aligned with the ring's first edge.
  const a = ring[0]
  const b = ring[1]
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  const n = [-t[1], t[0]]
  const o = [c[0] - (t[0] * length) / 2 - (n[0] * width) / 2, c[1] - (t[1] * length) / 2 - (n[1] * width) / 2]
  return rect(o, t, n, length, width)
}

// Trees in the yards and gardens: on a loose grid, wherever there is room.
const trees = []
for (let x = X0; x < X0 + NX * CELL; x += 10) {
  for (let z = Z0; z < Z0 + NZ * CELL; z += 10) {
    const jx = x + (noise(x, z, 12) - 0.5) * 5
    const jz = z + (noise(z, x, 13) - 0.5) * 5
    if (!inside([jx, jz], ZONE)) continue
    const inGarden = plots.some((p) => p.kind === 'garden' && inside([jx, jz], p.m))
    const clear = [
      [0, 0],
      [3.5, 0],
      [-3.5, 0],
      [0, 3.5],
      [0, -3.5],
    ].every(([dx, dz]) => !isTaken(jx + dx, jz + dz))
    if (!clear && !inGarden) continue
    if (noise(jx, jz, 14) < (inGarden ? 0.6 : 0.3)) trees.push(Math.round(jx * 10), Math.round(jz * 10))
  }
}

const flat = (points) => points.flatMap((p) => [Math.round(p[0] * 10), Math.round(p[1] * 10)])
const named = (pixel) => toModel(pixel).map((v) => Math.round(v * 10))

const out = {
  source:
    'Streets after "Planul orașului București, ediția oficială, 1911" (Serviciul Geografic al Armatei, public domain); houses illustrative. Today’s city © OpenStreetMap contributors, ODbL.',
  zone: flat(ZONE),
  core: flat(CORE),
  keep: flat(KEEP),
  moved: flat(MOVED),
  streets: streets.map((s) => [Math.round(s.w * 10), ...flat(s.m)]),
  plots: plots.map((p) => ({ kind: p.kind, ring: flat(p.m) })),
  houses,
  institutions,
  trees,
  marks: Object.fromEntries(Object.entries(MARKS).map(([k, v]) => [k, named(v)])),
}

await writeFile(new URL('../public/data/uranus.json', import.meta.url), JSON.stringify(out))
console.log(
  `uranus.json: ${houses.length} houses, ${institutions.length} institution ranges, ${trees.length / 2} trees, ` +
    `${streets.length} streets; ${kept} old buildings kept in the zone; ` +
    `${(JSON.stringify(out).length / 1024).toFixed(0)} kB`,
)
console.log('marks', out.marks)
