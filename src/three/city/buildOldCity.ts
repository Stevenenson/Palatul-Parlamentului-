import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three'
import { buildOldSite, terrainHeight } from '../../history/stage/oldSite'
import { PALACE } from '../palace/massing'
import { COURT, LEAF, PARK, PATH, STREET, TREE_UNIT, treeGeometry } from './buildCity'
import { type PastData, demolishAt, hillAt, moveAt, outlineAt, spurAt } from './era'

/**
 * The Uranus neighbourhood before the palace, for the top of the tour: the old streets traced from
 * the 1911 plan, low houses along them, the barracks and schools on the Arsenal hill, and the hill
 * itself with Mihai Vodă Monastery (the same model as on the history page, `oldSite.ts`).
 *
 * The houses are one mesh. Each vertex knows the foot of its house (`aBase`) and when its house falls
 * (`aOrder`, from the palace outward), so a single number, `uDemolish`, plays the whole demolition on
 * the graphics card: house after house sinks into the ground.
 */

const WALL = new Color('#f5f3ee')
/** Old roofs: a faded tile tone, so the old city reads apart from today's white blocks. */
const ROOF = new Color('#dcc9b1')
const FOOT = 0.84
/** How far the walls reach below the ground, so houses on a slope never float. */
const SINK = 3

const noise = (x: number, z: number, salt = 0) => {
  const v = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453
  return v - Math.floor(v)
}

type P = [number, number]

function buildHouses(houses: number[][]) {
  const positions: number[] = []
  const colors: number[] = []
  const bases: number[] = []
  const orders: number[] = []
  const v = new Vector3()
  const ab = new Vector3()
  const ac = new Vector3()

  for (const house of houses) {
    const height = house[0] / 10
    const c: P[] = [0, 1, 2, 3].map((k) => [house[1 + k * 2] / 10, house[2 + k * 2] / 10])
    const cx = (c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4
    const cz = (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4
    const base = Math.min(...c.map(([x, z]) => terrainHeight(x, z)))
    const bottom = base - SINK
    const top = base + height
    const order = MathUtils.clamp(Math.hypot(cx, cz) / 1300, 0, 1) * 0.82 + noise(cx, cz) * 0.18

    /** A triangle, turned so it faces away from the house's centre line (`out`). */
    const tri = (a: number[], b: number[], d: number[], out: Vector3, color: Color, shade: number[]) => {
      ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      ac.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])
      v.crossVectors(ab, ac)
      const flip = v.dot(out) < 0
      const order3 = flip ? [a, d, b] : [a, b, d]
      const shades = flip ? [shade[0], shade[2], shade[1]] : shade
      order3.forEach((p, k) => {
        positions.push(p[0], p[1], p[2])
        colors.push(color.r * shades[k], color.g * shades[k], color.b * shades[k])
        bases.push(base)
        orders.push(order)
      })
    }

    // Walls.
    for (let k = 0; k < 4; k++) {
      const [ax, az] = c[k]
      const [bx, bz] = c[(k + 1) % 4]
      const out = new Vector3((ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz)
      const a0 = [ax, bottom, az]
      const b0 = [bx, bottom, bz]
      const a1 = [ax, top, az]
      const b1 = [bx, top, bz]
      tri(a0, b0, b1, out, WALL, [FOOT, FOOT, 1])
      tri(a0, b1, a1, out, WALL, [FOOT, 1, 1])
    }

    // A gable roof along the longer side.
    const front = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1])
    const depth = Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1])
    // Ridge from the middle of one short side to the middle of the other.
    const [p0, p1, p2, p3] = front >= depth ? [c[0], c[1], c[2], c[3]] : [c[1], c[2], c[3], c[0]]
    const pitch = Math.min(3.6, Math.min(front, depth) * 0.3)
    const r0 = [(p0[0] + p3[0]) / 2, top + pitch, (p0[1] + p3[1]) / 2]
    const r1 = [(p1[0] + p2[0]) / 2, top + pitch, (p1[1] + p2[1]) / 2]
    const e = (p: P) => [p[0], top, p[1]]
    const up = (x: number, z: number) => new Vector3(x - cx, 4, z - cz)
    // The two slopes, each towards its own long side.
    const s1 = up((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
    tri(e(p0), e(p1), r1, s1, ROOF, [1, 1, 1])
    tri(e(p0), r1, r0, s1, ROOF, [1, 1, 1])
    const s2 = up((p2[0] + p3[0]) / 2, (p2[1] + p3[1]) / 2)
    tri(e(p3), r1, e(p2), s2, ROOF, [1, 1, 1])
    tri(e(p3), r0, r1, s2, ROOF, [1, 1, 1])
    // The gables, in the wall colour.
    tri(e(p0), r0, e(p3), new Vector3(r0[0] - cx, 0, r0[2] - cz), WALL, [1, 1, 1])
    tri(e(p1), e(p2), r1, new Vector3(r1[0] - cx, 0, r1[2] - cz), WALL, [1, 1, 1])
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('aBase', new Float32BufferAttribute(bases, 1))
  geometry.setAttribute('aOrder', new Float32BufferAttribute(orders, 1))
  geometry.computeVertexNormals()
  return geometry
}

/** The houses' material: Lambert, plus the demolition, done per vertex. */
function demolitionMaterial() {
  const uniforms = { uDemolish: { value: 0 }, uAmount: { value: 1 } }
  const material = new MeshLambertMaterial({ vertexColors: true, transparent: true })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aBase;\nattribute float aOrder;\nuniform float uDemolish;\nuniform float uAmount;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float start = aOrder * 0.6;
        float standing = 1.0 - smoothstep(start, start + 0.4, uDemolish);
        transformed.y = aBase + (transformed.y - aBase) * max(0.001, standing * uAmount);`,
      )
  }
  return { material, uniforms }
}

/** Old streets and plots, draped over the hill: thin coloured strips just above the ground. */
function buildGround(past: PastData) {
  const positions: number[] = []
  const colors: number[] = []
  const at = (x: number, z: number, lift: number) => [x, terrainHeight(x, z) + lift, z]
  const push = (p: number[], color: Color) => {
    positions.push(p[0], p[1], p[2])
    colors.push(color.r, color.g, color.b)
  }

  const street = new Color(STREET)
  for (const line of past.streets) {
    const half = line[0] / 20
    for (let i = 1; i + 3 < line.length; i += 2) {
      const ax = line[i] / 10
      const az = line[i + 1] / 10
      const bx = line[i + 2] / 10
      const bz = line[i + 3] / 10
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 0.1) continue
      const nx = (-(bz - az) / length) * half
      const nz = ((bx - ax) / length) * half
      const steps = Math.max(1, Math.ceil(length / 8))
      // A little past each end, so corners close.
      const ex = ((bx - ax) / length) * half
      const ez = ((bz - az) / length) * half
      for (let s = 0; s < steps; s++) {
        const f0 = s / steps
        const f1 = (s + 1) / steps
        const x0 = ax + (bx - ax) * f0 - (s === 0 ? ex : 0)
        const z0 = az + (bz - az) * f0 - (s === 0 ? ez : 0)
        const x1 = ax + (bx - ax) * f1 + (s === steps - 1 ? ex : 0)
        const z1 = az + (bz - az) * f1 + (s === steps - 1 ? ez : 0)
        const l0 = at(x0 + nx, z0 + nz, 0.25)
        const r0 = at(x0 - nx, z0 - nz, 0.25)
        const l1 = at(x1 + nx, z1 + nz, 0.25)
        const r1 = at(x1 - nx, z1 - nz, 0.25)
        for (const p of [l0, r1, l1, l0, r0, r1]) push(p, street)
      }
    }
  }

  // Plots: yards on a grid of small cells, so they follow the hill too.
  const tones: Record<string, Color> = {
    market: new Color(PATH),
    garden: new Color(PARK),
    monastery: new Color(COURT),
    barracks: new Color(COURT),
    institution: new Color(COURT),
  }
  for (const plot of past.plots) {
    const ring: P[] = []
    for (let i = 0; i + 1 < plot.ring.length; i += 2) ring.push([plot.ring[i] / 10, plot.ring[i + 1] / 10])
    const xs = ring.map((p) => p[0])
    const zs = ring.map((p) => p[1])
    const cell = 6
    for (let x = Math.min(...xs); x < Math.max(...xs); x += cell) {
      for (let z = Math.min(...zs); z < Math.max(...zs); z += cell) {
        if (!inside([x + cell / 2, z + cell / 2], ring)) continue
        const a = at(x, z, 0.2)
        const b = at(x + cell, z, 0.2)
        const c = at(x + cell, z + cell, 0.2)
        const d = at(x, z + cell, 0.2)
        for (const p of [a, c, b, a, d, c]) push(p, tones[plot.kind])
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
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

function buildTrees(spots: number[], material: MeshLambertMaterial) {
  const count = spots.length / 2
  if (count === 0) return null
  const mesh = new InstancedMesh(treeGeometry(), material, count)
  const matrix = new Matrix4()
  const position = new Vector3()
  const rotation = new Quaternion()
  const scale = new Vector3()
  const up = new Vector3(0, 1, 0)
  const leaf = new Color(LEAF)
  const tint = new Color()
  for (let i = 0; i < count; i++) {
    const x = spots[i * 2] / 10
    const z = spots[i * 2 + 1] / 10
    const height = MathUtils.lerp(6, 12, noise(x, z))
    const girth = (height / TREE_UNIT) * MathUtils.lerp(0.95, 1.35, noise(x, z, 1))
    position.set(x, terrainHeight(x, z), z)
    rotation.setFromAxisAngle(up, noise(x, z, 2) * Math.PI * 2)
    scale.set(girth, height / TREE_UNIT, girth)
    mesh.setMatrixAt(i, matrix.compose(position, rotation, scale))
    mesh.setColorAt(i, tint.copy(leaf).multiplyScalar(MathUtils.lerp(0.9, 1.08, noise(x, z, 3))))
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
  return mesh
}

export type OldCity = {
  group: Group
  /**
   * `amount`: 1 = the model is up (the city stops of the tour), 0 = sunk into the paper.
   * `era`: 0 before 1984, 1 today (see `era.ts`). `plan` (0..1): the plan of what was built is drawn over it,
   * so the old fabric steps back, like a survey under tracing paper. Returns `true` when something that casts a
   * shadow moved.
   */
  update: (amount: number, era: number, plan?: number) => boolean
  dispose: () => void
}

export function buildOldCity(past: PastData): OldCity {
  const group = new Group()

  const town = new Group()
  town.position.y = PALACE.ground
  const { material: houseMaterial, uniforms } = demolitionMaterial()
  const houses = new Mesh(buildHouses([...past.houses, ...past.institutions]), houseMaterial)
  houses.renderOrder = 1
  // The houses can sink below their bounding box; it never matters for culling at this scale.
  houses.frustumCulled = false

  const flat = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide })
  const ground = new Mesh(buildGround(past), flat)
  ground.renderOrder = -1

  const leaves = new MeshLambertMaterial({ transparent: true, vertexColors: true })
  const trees = buildTrees(past.trees, leaves)
  const yard = new Group()
  if (trees) {
    trees.renderOrder = 1
    yard.add(trees)
  }
  town.add(ground, houses, yard)

  // The hill, with Mihai Vodă church on its spur and the monastery's precinct: the history page's model.
  const site = buildOldSite()
  group.add(site.group, town)

  let last = { amount: -1, era: -1, plan: -1 }

  return {
    group,
    update(amount, era, plan = 0) {
      if (amount === last.amount && era === last.era && plan === last.plan) return false
      const moved = amount !== last.amount || era !== last.era
      last = { amount, era, plan }
      const ghost = 1 - 0.5 * plan
      const demolish = demolishAt(era)
      group.visible = amount > 0.004 && era < 0.999
      if (!group.visible) return true

      uniforms.uDemolish.value = demolish
      uniforms.uAmount.value = amount
      houses.visible = demolish < 0.999
      houseMaterial.opacity = MathUtils.smoothstep(amount, 0, 0.3) * (1 - MathUtils.smoothstep(demolish, 0.85, 1)) * ghost
      flat.opacity = MathUtils.smoothstep(amount, 0, 0.45) * (1 - MathUtils.smoothstep(demolish, 0.3, 0.8))
      ground.visible = flat.opacity > 0.004
      const standing = 1 - MathUtils.smoothstep(demolish, 0, 0.6)
      yard.visible = standing > 0.004
      yard.scale.y = Math.max(0.001, standing * amount)
      leaves.opacity = MathUtils.smoothstep(amount * standing, 0, 0.3) * ghost

      // The hill sinks with the rest of the model when the tour leaves the city; the church moves with the story.
      const move = moveAt(era)
      site.set({
        main: hillAt(era) * amount,
        spur: spurAt(era) * amount,
        move,
        outline: outlineAt(era) * amount,
        // At its new place, today's city draws the church (from OpenStreetMap).
        church: amount > 0.5 && era < 0.96,
      })
      return moved
    },
    dispose() {
      houses.geometry.dispose()
      houseMaterial.dispose()
      ground.geometry.dispose()
      flat.dispose()
      trees?.geometry.dispose()
      leaves.dispose()
      site.dispose()
    },
  }
}
