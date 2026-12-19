import { Color, Group, MeshStandardMaterial, SphereGeometry } from 'three'
import type { RoomSpec } from '../../content/rooms'
import {
  Parts,
  balustrade,
  box,
  coffers,
  ceilingPlane,
  chandelier,
  column,
  cylinder,
  floorDisc,
  floorFrame,
  floorPlane,
  onWall,
  pleatedDrape,
  ring,
  sconce,
  wallBox,
  wallFrame,
  walls,
  type Side,
} from './kit'
import { BOARD } from './demolitionBoard'

/**
 * Sălile ca machete stilizate, construite din cod. Originea fiecărei săli e centrul
 * pardoselii; X merge de-a lungul lățimii (`size[0]`), Z de-a lungul adâncimii (`size[2]`).
 * Formele urmează descrierile din articolul citat în `content/rooms.ts`; proporțiile
 * elementelor de decor sunt aproximative.
 */

function addSconce(parts: Parts, side: Side, L: number, D: number, u: number, y: number) {
  const { gold, glow } = sconce(side, L, D, u, y)
  parts.add('gold', ...gold)
  parts.add('glow', ...glow)
}

function addCoffers(parts: Parts, w: number, d: number, x: number, y: number, z: number, cell: number) {
  const { ribs, roses } = coffers(w, d, x, y, z, cell)
  parts.add('trim', ...ribs)
  parts.add('gold', ...roses)
}

/** Curtains on both sides of a window `w` wide whose sill is at `y`, `h` tall. */
function addCurtains(parts: Parts, side: Side, L: number, D: number, u: number, y: number, w: number, h: number) {
  for (const s of [-1, 1]) parts.add('drape', wallBox(side, L, D, u + s * (w / 2 + 0.25), y - 0.2, 0.7, h + 0.6, 0.3))
  parts.add('gold', wallBox(side, L, D, u, y + h + 0.45, w + 1.6, 0.2, 0.36))
}

function addChandelier(parts: Parts, x: number, top: number, z: number, radius: number, drop: number) {
  const { gold, bulbs } = chandelier(x, top, z, radius, drop)
  parts.add('gold', ...gold)
  parts.add('glow', ...bulbs)
}

/** Podeaua, pereții, tavanul și plinta: ce au toate sălile. */
function addEnvelope(parts: Parts, L: number, H: number, D: number, ceiling = true) {
  parts.add('floor', floorPlane(L, D))
  parts.add('shell', ...walls(L, H, D))
  if (ceiling) parts.add('shell', ceilingPlane(L, D, 0, H, 0))
  for (const side of ['-x', '+x', '-z', '+z'] as Side[]) {
    const run = side.endsWith('z') ? L : D
    parts.add('trim', wallBox(side, L, D, 0, 0, run, 0.45, 0.12))
    parts.add('trim', wallBox(side, L, D, 0, H - 0.7, run, 0.7, 0.35))
    // A gilded fillet under the cornice, and a second, stepped band below it.
    parts.add('gold', wallBox(side, L, D, 0, H - 0.82, run, 0.12, 0.4))
    parts.add('trim', wallBox(side, L, D, 0, H - 1.15, run, 0.3, 0.2))
  }
}

/** Suportul hologramei: soclu cu proiector pentru „masă”, ramă pentru „perete”. */
function addMount(parts: Parts, room: RoomSpec) {
  const [x, y, z] = room.hologram.at
  const w = room.hologram.width
  if (room.hologram.kind === 'table') {
    parts.add('mount', cylinder(w * 0.2, 0.16, x, y + 0.92, z, 40))
    parts.add('gold', ring(w * 0.2, w * 0.215, y + 0.9, y + 1.1, 48).translate(x, 0, z))
    return
  }
  // The board: a dark backing a little larger than the drawing, which sits on it (`DemolitionBoard`).
  if (room.hologram.kind === 'board') {
    const h = (w * BOARD.height) / BOARD.width
    parts.add('mount', box(w + 0.3, h + 0.3, 0.08, x, y - 0.15, z + 0.04))
    return
  }
  // The 1:1 models room: the photo's frame and the plinth are drawn with the photo and the model (`ModelExhibit`).
  if (room.hologram.kind === 'plinth') return
  // Rama stă pe perete, cu fața spre cameră; holograma se desenează în fața ei.
  const h = (w * 9) / 16
  const frame = box(w + 0.5, h + 0.5, 0.14, 0, y - 0.25, 0)
  frame.rotateY(room.hologram.yaw)
  frame.translate(x, 0, z)
  parts.add('mount', frame)
}

/** Galeria de Onoare: culoar lung cu două șiruri de coloane octogonale, lustre și un covor roșu. */
function gallery(parts: Parts, room: RoomSpec) {
  const [L, H, D] = room.size
  addEnvelope(parts, L, H, D)

  // Pardoseala „în formă de covor” din zona centrală și covorul roșu de pe ea.
  parts.add('inlay', floorPlane(L - 6, 7.6, 0, 0.02, 0))
  parts.add('accent', floorPlane(L - 14, 4.4, 0, 0.05, 0))
  parts.add('inlay', floorPlane(L - 2, 0.35, 0, 0.02, 7.4), floorPlane(L - 2, 0.35, 0, 0.02, -7.4))

  // 34 de coloane octogonale: 17 pe fiecare parte.
  const perRow = 17
  const spacing = (L - 6) / (perRow - 1)
  for (let i = 0; i < perRow; i++) {
    const x = -(L - 6) / 2 + i * spacing
    for (const z of [-5.3, 5.3]) parts.add('trim', ...column(0.72, H - 0.7, x, z, 8))
    // Arcul transversal dintre coloane, redus la o grindă.
    parts.add('trim', box(0.9, 0.6, D, x, H - 1.3, 0))
  }
  parts.add('trim', box(L, 0.6, 0.9, 0, H - 1.3, -5.3), box(L, 0.6, 0.9, 0, H - 1.3, 5.3))

  // Coffers between the transverse beams, over the central aisle and the two side bays.
  addCoffers(parts, L - 6, 9.7, 0, H, 0, 3)
  addCoffers(parts, L - 6, 3.2, 0, H, 7.3, 3)
  addCoffers(parts, L - 6, 3.2, 0, H, -7.3, 3)

  // A gilded border along the red carpet, and marble lozenges between the columns.
  parts.add('gold', ...floorFrame(L - 14, 4.4, 0.16, 0, 0.06, 0))
  for (let i = 0; i < perRow - 1; i++) {
    const x = -(L - 6) / 2 + (i + 0.5) * spacing
    for (const z of [-5.3, 5.3]) {
      const lozenge = floorPlane(1.5, 1.5, 0, 0.03, 0).rotateY(Math.PI / 4).translate(x, 0, z)
      parts.add('inlay', lozenge)
    }
  }

  // Pilasters on both walls, facing the columns, each with a pair of sconces.
  for (let i = 0; i < perRow; i++) {
    const x = -(L - 6) / 2 + i * spacing
    for (const side of ['-z', '+z'] as Side[]) {
      parts.add('trim', wallBox(side, L, D, x, 0, 1.1, H - 1.15, 0.22))
      if (Math.abs(x) > 4) addSconce(parts, side, L, D, x, 4.2)
    }
  }

  // The two monumental staircases, one at each end, rising towards the end walls between balustrades.
  for (const end of [-1, 1]) {
    const steps = 14
    for (let k = 0; k < steps; k++) {
      const x = end * (L / 2 - 1 - (steps - k) * 0.42)
      parts.add('trim', box(0.42, 0.17 * (k + 1), 8, x, 0, 0))
    }
    const x0 = end * (L / 2 - 1 - steps * 0.42)
    const x1 = end * (L / 2 - 1)
    for (const z of [-4.2, 4.2]) {
      parts.add('trim', box(0.5, 1.1, 0.5, x0, 0, z))
      parts.add('trim', ...balustrade(x0, x1, z, 0.9, 1))
    }
  }

  // 14 ferestre și uși-fereastră pe latura dinspre fațadă, uși de lemn pe cealaltă.
  for (let i = 0; i < 14; i++) {
    const x = -(L - 16) / 2 + (i * (L - 16)) / 13
    parts.add('glow', onWall('+z', L, D, x, 0.5, 3.2, 8, { arched: true }))
    parts.add('trim', wallBox('+z', L, D, x, 0, 4.1, 0.5, 0.25))
    addCurtains(parts, '+z', L, D, x, 0.5, 3.2, 8)
  }
  for (let i = 0; i < 8; i++) {
    const x = -(L - 30) / 2 + (i * (L - 30)) / 7
    parts.add('wood', onWall('-z', L, D, x, 0.45, 2.6, 5.2, { arched: true }))
  }

  // 67 de lustre: 17 mari pe ax și câte 25 mai mici pe fiecare latură.
  for (let i = 0; i < 17; i++) {
    const x = -(L - 6) / 2 + i * spacing
    // None right over the hologram: the panel reaches up into that space.
    if (Math.abs(x - room.hologram.at[0]) < 3) continue
    addChandelier(parts, x, H - 1.3, 0, 1.25, 2.6)
  }
  for (let i = 0; i < 25; i++) {
    const x = -(L - 10) / 2 + (i * (L - 10)) / 24
    addChandelier(parts, x, H - 0.7, 7.3, 0.55, 1.5)
    addChandelier(parts, x, H - 0.7, -7.3, 0.55, 1.5)
  }
}

/** Sala Unirii: navă centrală sub un luminator de sticlă, două nave laterale și covorul mare. */
function hall(parts: Parts, room: RoomSpec) {
  const [L, H, D] = room.size
  const nave = 18
  const sideHeight = 12.5
  addEnvelope(parts, L, H, D, false)

  // Tavanul: sticlă peste nava centrală, tavane mai joase peste navele laterale.
  const side = (D - nave) / 2
  parts.add('sky', ceilingPlane(L - 4, nave - 2, 0, H - 0.02, 0))
  parts.add('shell', ceilingPlane(L, 1, 0, H, nave / 2 - 0.5), ceilingPlane(L, 1, 0, H, -nave / 2 + 0.5))
  parts.add('shell', ceilingPlane(2, nave, L / 2 - 1, H, 0), ceilingPlane(2, nave, -L / 2 + 1, H, 0))
  for (const z of [nave / 2 + side / 2, -nave / 2 - side / 2]) {
    parts.add('shell', ceilingPlane(L, side, 0, sideHeight, z))
  }
  // Grila aurie a luminatorului: main bars, and a finer grid of glazing bars between them.
  for (let i = 0; i <= 8; i++) {
    const x = -(L - 4) / 2 + (i * (L - 4)) / 8
    parts.add('gold', box(0.22, 0.22, nave - 2, x, H - 0.3, 0))
  }
  for (const z of [-(nave - 2) / 2, 0, (nave - 2) / 2]) parts.add('gold', box(L - 4, 0.22, 0.22, 0, H - 0.3, z))
  for (let i = 0; i < 32; i++) {
    const x = -(L - 4) / 2 + ((i + 0.5) * (L - 4)) / 32
    parts.add('gold', box(0.07, 0.08, nave - 2, x, H - 0.16, 0))
  }
  for (let j = 1; j < 8; j++) {
    const z = -(nave - 2) / 2 + (j * (nave - 2)) / 8
    if (j !== 4) parts.add('gold', box(L - 4, 0.08, 0.07, 0, H - 0.16, z))
  }
  // A gilded frame round the skylight, and coffers on the side naves' ceilings.
  parts.add('gold', box(L - 3.4, 0.3, 0.4, 0, H - 0.5, nave / 2 - 0.8), box(L - 3.4, 0.3, 0.4, 0, H - 0.5, -nave / 2 + 0.8))
  for (const z of [nave / 2 + side / 2, -nave / 2 - side / 2]) addCoffers(parts, L, side, 0, sideHeight, z, 3)

  // Colonadele care despart navele, cu antablamentul lor. The two columns nearest the screen on each side are left
  // out (at the user's request, so nothing stands in front of the picture), and the entablature stops at the first
  // column that remains.
  const firstColumn = -12
  for (const z of [nave / 2, -nave / 2]) {
    for (let i = 2; i < 9; i++) {
      const x = -24 + i * 6
      parts.add('trim', ...column(0.62, sideHeight, x, z, 20))
    }
    const from = firstColumn - 0.9
    parts.add('trim', box(L / 2 - from, H - sideHeight, 1.5, (from + L / 2) / 2, sideHeight, z))
  }
  addStageCurtains(parts, room, L, H, D)

  // Covorul de 1.100 m² din partea centrală, with a gilded border and a central medallion.
  parts.add('accent', floorPlane(L - 10, nave - 3.4, 0, 0.05, 0))
  parts.add('inlay', floorPlane(L - 8.6, nave - 2, 0, 0.02, 0))
  parts.add('gold', ...floorFrame(L - 10.6, nave - 4, 0.22, 0, 0.06, 0))
  parts.add('gold', ...floorFrame(L - 12.6, nave - 6, 0.08, 0, 0.06, 0))
  parts.add('inlay', floorDisc(3.2, 0, 0.06, 0, 48))
  parts.add('gold', ring(3.2, 3.4, 0.055, 0.07, 48))

  // Ieșirile spre parc, pe o latură.
  for (let i = 0; i < 7; i++) {
    const x = -21 + i * 7
    parts.add('glow', onWall('+z', L, D, x, 0.45, 3.4, 9.4, { arched: true }))
    addCurtains(parts, '+z', L, D, x, 0.45, 3.4, 9.4)
  }
  // Pilasters with sconces between the openings of both side walls.
  for (let i = 0; i < 8; i++) {
    const x = -24.5 + i * 7
    for (const s of ['-z', '+z'] as Side[]) {
      parts.add('trim', wallBox(s, L, D, x, 0, 1, sideHeight, 0.2))
      addSconce(parts, s, L, D, x, 4.6)
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = -21 + i * 7
    parts.add('wood', onWall('-z', L, D, x, 0.45, 2.8, 6.2, { arched: true }))
  }
  for (const z of [nave / 2 + side / 2, -nave / 2 - side / 2]) {
    for (let i = 0; i < 4; i++) addChandelier(parts, -18 + i * 12, sideHeight, z, 0.7, 2)
  }
}

/**
 * Red stage curtains round the screen on the hall's end wall, as in a theatre or a cinema: a swagged valance above
 * the frame, and a curtain on each side, tied back so that its inner edge never comes over the frame.
 */
function addStageCurtains(parts: Parts, room: RoomSpec, L: number, H: number, D: number) {
  const { at, width } = room.hologram
  const frameTop = at[1] - 0.25 + (width * 9) / 16 + 0.5
  const clear = width / 2 + 0.25 + 0.3
  const wall = -L / 2
  const outer = D / 2 - 0.35
  const tie = 0.32
  const smooth = (a: number, b: number, t: number) => a + (b - a) * (t * t * (3 - 2 * t))
  for (const sign of [-1, 1]) {
    // From the top the cloth falls straight, then swings out to the tie; below the tie it flares a little.
    const inner = (t: number) =>
      t >= tie ? smooth(clear + 1.6, clear, (t - tie) / (1 - tie)) : smooth(clear + 0.9, clear + 1.6, t / tie)
    const edges = (t: number): [number, number] => [sign * inner(t), sign * outer]
    parts.add('velvet', pleatedDrape(wall + 0.75, H - 0.6, edges, () => 0, 9, 0.16))
    // The tie-back: a gilded band round the gathered cloth.
    const z = sign * (inner(tie) + outer) / 2
    parts.add('gold', box(0.9, 0.22, Math.abs(outer - inner(tie)) + 0.2, wall + 0.75, tie * (H - 0.6) - 0.11, z))
  }
  // The valance: five swags across the wall, its hem dipping between them, just clear of the frame.
  const swags = 5
  const hem = (s: number) => frameTop + 0.15 + 0.45 * (1 - Math.abs(Math.sin(s * swags * Math.PI)))
  parts.add('velvet', pleatedDrape(wall + 1.05, H, () => [-D / 2 + 0.1, D / 2 - 0.1], hem, 40, 0.07))
  parts.add('gold', box(0.3, 0.25, D - 0.2, wall + 1.1, H - 0.25, 0))
}

/** Sala Drepturilor Omului: lambriu de stejar, masă rotundă cu 60 de scaune și candelabrul mare. */
function round(parts: Parts, room: RoomSpec) {
  const [L, H, D] = room.size
  addEnvelope(parts, L, H, D)

  // Lambriul și modulul de doi pilaștri de stejar, repetat la 6 m.
  const sides: Side[] = ['-x', '+x', '-z', '+z']
  for (const side of sides) {
    const run = side.endsWith('z') ? L : D
    parts.add('wood', wallBox(side, L, D, 0, 0.45, run, 6.4, 0.1))
    parts.add('woodDark', wallBox(side, L, D, 0, 6.85, run, 0.3, 0.2))
    for (const u of [-9, -3, 3, 9]) {
      for (const offset of [-0.55, 0.55]) {
        parts.add('woodDark', wallBox(side, L, D, u + offset, 0.45, 0.5, 8.6, 0.28))
      }
    }
  }
  // Framed fields in the oak panelling, between the pilaster pairs (the window wall keeps its windows).
  for (const side of ['-x', '-z', '+z'] as Side[]) {
    for (const u of [-11.25, -6, 0, 6, 11.25]) {
      const w = Math.abs(u) > 11 ? 1.6 : 4
      parts.add('woodDark', ...wallFrame(side, L, D, u, 1, w, 2.4, 0.1, 0.16))
      parts.add('woodDark', ...wallFrame(side, L, D, u, 3.8, w, 2.6, 0.1, 0.16))
    }
  }
  // Sconces on the pilasters.
  for (const side of sides) for (const u of [-9, -3, 3, 9]) addSconce(parts, side, L, D, u, 7.3)
  // Cinci ferestre pe o latură.
  for (let i = 0; i < 5; i++) {
    parts.add('glow', onWall('+x', L, D, -12 + i * 6, 1.6, 2.6, 5.6, { arched: true, inset: 0.14 }))
    addCurtains(parts, '+x', L, D, -12 + i * 6, 1.6, 2.6, 5.6)
  }
  // A coffered ceiling with a round, gilded recess over the table.
  addCoffers(parts, L - 1, D - 1, 0, H, 0, 4)
  parts.add('gold', ring(5.4, 5.8, H - 0.5, H - 0.35, 72))

  // Covorul, masa rotundă și scaunele.
  parts.add('accent', floorDisc(9.4, 0, 0.05, 0))
  parts.add('inlay', floorDisc(10.2, 0, 0.02, 0))
  // The carpet's border: a gilded band and a fine inner line.
  parts.add('gold', ring(9.0, 9.25, 0.05, 0.065, 96), ring(8.4, 8.48, 0.05, 0.065, 96))
  parts.add('wood', ring(3.5, 5.5, 0.72, 0.82))
  parts.add('woodDark', ring(3.62, 3.7, 0, 0.72), ring(5.3, 5.38, 0, 0.72))
  const chairs = 60
  for (let i = 0; i < chairs; i++) {
    const a = (i / chairs) * Math.PI * 2
    const seat = box(0.46, 0.1, 0.46, 0, 0.44, 6.15)
    const back = box(0.46, 0.62, 0.08, 0, 0.5, 6.4)
    parts.add('gold', box(0.5, 0.06, 0.1, 0, 1.12, 6.4).rotateY(a))
    const legs = box(0.4, 0.44, 0.4, 0, 0, 6.15)
    for (const part of [seat, back]) parts.add('woodDark', part.rotateY(a))
    parts.add('wood', legs.rotateY(a))
  }

  // Candelabrul de circa 2 tone, deasupra mesei.
  // Both tiers hang high, clear of the hologram over the table.
  addChandelier(parts, 0, H - 0.6, 0, 2.5, 1.6)
  addChandelier(parts, 0, H - 0.7, 0, 1.5, 0.9)
}

/** Sala A.I. Cuza: cea mai înaltă, cu 7 luminatoare, coloane de marmură, logie și balconul orchestrei. */
function plenary(parts: Parts, room: RoomSpec) {
  const [L, H, D] = room.size
  addEnvelope(parts, L, H, D, false)

  // Plafonul cu 7 luminatoare ritmate pe traversele sălii.
  const strip = 4.4
  const pitch = L / 7
  for (let i = 0; i < 7; i++) {
    const x = -L / 2 + pitch * (i + 0.5)
    parts.add('sky', ceilingPlane(strip, D - 6, x, H - 0.02, 0))
    parts.add('gold', box(strip + 0.5, 0.25, 0.25, x, H - 0.4, D / 2 - 3), box(strip + 0.5, 0.25, 0.25, x, H - 0.4, -D / 2 + 3))
    parts.add('gold', box(0.25, 0.25, D - 6, x - strip / 2, H - 0.4, 0), box(0.25, 0.25, D - 6, x + strip / 2, H - 0.4, 0))
  }
  for (let i = 0; i <= 7; i++) {
    const x = -L / 2 + pitch * i
    const w = i === 0 || i === 7 ? (pitch - strip) / 2 : pitch - strip
    const cx = i === 0 ? x + w / 2 : i === 7 ? x - w / 2 : x
    parts.add('shell', ceilingPlane(w, D, cx, H, 0))
  }
  parts.add('shell', ceilingPlane(L, 3, 0, H, D / 2 - 1.5), ceilingPlane(L, 3, 0, H, -D / 2 + 1.5))
  // Coffers on the ceiling bands between the skylights.
  for (let i = 0; i < 6; i++) {
    const x = -L / 2 + pitch * (i + 1)
    addCoffers(parts, pitch - strip - 0.4, D - 6, x, H, 0, 2.8)
  }

  // Coloanele de marmură de pe laturile lungi.
  for (let i = 0; i <= 8; i++) {
    const x = -L / 2 + 2 + (i * (L - 4)) / 8
    for (const z of [-D / 2 + 1.4, D / 2 - 1.4]) parts.add('trim', ...column(0.8, H - 0.7, x, z, 24))
  }

  // Logia spre Piața Constituției: cinci arcade luminate.
  for (let i = 0; i < 5; i++) {
    const x = -22 + i * 11
    parts.add('glow', onWall('+z', L, D, x, 0.5, 5.4, 14, { arched: true }))
  }
  // Curtains in the loggia's arcades, and a low balustrade across each of them.
  for (let i = 0; i < 5; i++) {
    const x = -22 + i * 11
    addCurtains(parts, '+z', L, D, x, 0.5, 5.4, 14)
    parts.add('trim', ...balustrade(x - 2.6, x + 2.6, D / 2 - 0.4, 0, 1.1))
  }
  // Pilasters with sconces on the walls at the two ends; on the hologram's wall, only outside its frame.
  for (const s of ['-x', '+x'] as Side[]) {
    for (const u of s === '+x' ? [-13.5, 13.5] : [-13, -4.5, 4.5, 13]) {
      parts.add('trim', wallBox(s, L, D, u, 0, 1.2, H - 1.15, 0.25))
      addSconce(parts, s, L, D, u, 5.5)
    }
  }
  // Balconul orchestrei, pe peretele opus logiei, mai sus de sală, with its balustrade.
  parts.add('trim', wallBox('-z', L, D, -4, 8.4, 13, 0.4, 3.4))
  parts.add('trim', ...balustrade(-10.3, 2.3, -D / 2 + 3.2, 8.8, 1.1))
  parts.add('gold', wallBox('-z', L, D, -4, 8.8, 13, 1.1, 0.12).translate(0, 0, 3.28))
  parts.add('wood', onWall('-z', L, D, -4, 8.85, 4.2, 5.2, { arched: true }))
  parts.add('wood', onWall('-x', L, D, -9, 0.45, 3.2, 6.6, { arched: true }), onWall('-x', L, D, 9, 0.45, 3.2, 6.6, { arched: true }))

  parts.add('accent', floorPlane(L - 20, D - 13, 0, 0.05, 1.5))
  parts.add('inlay', floorPlane(L - 18.4, D - 11.4, 0, 0.02, 1.5))
  parts.add('gold', ...floorFrame(L - 20.6, D - 13.6, 0.2, 0, 0.06, 1.5))
}

/** A small seeded random generator: the ruin is the same on every visit. */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** A heap of broken brick, stone and plaster: tilted blocks, bigger and lower at the edge, piled in the middle. */
function addRubble(parts: Parts, random: () => number, x: number, z: number, radius: number, height: number, count: number) {
  const kinds = ['brick', 'rubble', 'rubble', 'ashTrim'] as const
  for (let i = 0; i < count; i++) {
    const r = radius * Math.sqrt(random())
    const a = random() * Math.PI * 2
    const rise = height * (1 - r / radius) * (0.4 + random() * 0.6)
    const size = 0.18 + random() * 0.55
    const block = box(size * (0.8 + random()), size * (0.5 + random() * 0.5), size, 0, -size * 0.25, 0)
    block.rotateX((random() - 0.5) * 1.2)
    block.rotateY(random() * Math.PI)
    block.rotateZ((random() - 0.5) * 1.2)
    block.translate(x + Math.cos(a) * r, rise, z + Math.sin(a) * r)
    parts.add(kinds[Math.floor(random() * kinds.length)], block)
  }
}

/**
 * The demolitions room: not a real hall, but an exhibition set up in a building being torn down. The end wall is
 * whole and carries the investigation board (`demolitionBoard.ts`); on the other walls the cornice is broken.
 * Rubble lies in heaps along the walls, a beam has come down and a hole is knocked through the back wall. Two
 * benches face the board. Everything is seeded, so the room is the same on every visit.
 */
function archive(parts: Parts, room: RoomSpec) {
  const [L, H, D] = room.size
  const random = seeded(1984)
  parts.add('ashFloor', floorPlane(L, D))
  parts.add('ashShell', ...walls(L, H, D))
  parts.add('ashShell', ceilingPlane(L, D, 0, H, 0))

  const sides: Side[] = ['-x', '+x', '-z', '+z']
  for (const side of sides) {
    const run = side.endsWith('z') ? L : D
    parts.add('ashTrim', wallBox(side, L, D, 0, 0, run, 0.45, 0.12))
    if (side === '-z') {
      parts.add('ashTrim', wallBox(side, L, D, 0, H - 0.7, run, 0.7, 0.35))
      continue
    }
    // The cornice survives in pieces; between them the wall shows where it broke off.
    let u = -run / 2
    while (u < run / 2) {
      const piece = Math.min(run / 2 - u, 1.5 + random() * 4)
      if (random() > 0.35) parts.add('ashTrim', wallBox(side, L, D, u + piece / 2, H - 0.7, piece, 0.7, 0.35))
      else parts.add('brick', onWall(side, L, D, u + piece / 2, H - 0.9, piece * 0.9, 0.9, { inset: 0.02 }))
      u += piece
    }
  }

  // A hole knocked through the back wall: dark, with its brick edge.
  parts.add('brick', onWall('+z', L, D, 1.5, 1.1, 3.4, 3.6, { inset: 0.01 }))
  parts.add('crack', onWall('+z', L, D, 1.5, 1.35, 2.8, 3.1, { inset: 0.025 }))

  // Heaps of rubble in the corners and along the walls, clear of the board and the benches.
  addRubble(parts, random, -9.2, 10.2, 2.4, 1.5, 70)
  addRubble(parts, random, 9, 9.4, 2.8, 1.9, 90)
  addRubble(parts, random, -9.6, -1, 1.7, 0.9, 40)
  addRubble(parts, random, 9.6, -5, 1.5, 0.7, 34)
  addRubble(parts, random, 1.5, 11.6, 1.6, 0.6, 30)
  // Two low heaps at the foot of the board, in view while it is read; they stay under its lower edge.
  addRubble(parts, random, -9.4, -10.6, 1.6, 1.1, 45)
  addRubble(parts, random, 9.2, -10.8, 1.9, 1.2, 50)
  addRubble(parts, random, -2.5, -11.2, 0.9, 0.5, 16)
  // Small pieces scattered over the floor.
  for (let i = 0; i < 60; i++) {
    const size = 0.08 + random() * 0.18
    const chip = box(size, size * 0.6, size * (0.6 + random()), 0, 0, 0)
    chip.rotateY(random() * Math.PI)
    chip.translate((random() - 0.5) * (L - 2), 0, (random() - 0.5) * (D - 3))
    parts.add(random() < 0.4 ? 'brick' : 'rubble', chip)
  }

  // A ceiling beam that has come down: one end on the floor, the other on the heap by the wall.
  const beam = box(8.5, 0.45, 0.45, 0, -0.225, 0)
  beam.rotateZ(0.34)
  beam.rotateY(0.5)
  beam.translate(5.4, 1.6, 7.4)
  parts.add('ashWood', beam)

  // Cracks in the floor.
  for (const [x, z, w, a] of [
    [-3, 6, 5, 0.4],
    [-1.2, 7.8, 2.6, -0.7],
    [4, -4, 4, -0.3],
    [-5.5, -6.5, 3.2, 1.1],
  ]) {
    parts.add('crack', floorPlane(w, 0.05, 0, 0.012, 0).rotateY(a).translate(x, 0, z))
  }

  // No glowing strips: the room is dark, lit only by the lamps aimed at the board (`ArchiveLights`).

  // Two benches facing the board.
  for (const z of [-2.5, 2.5]) {
    parts.add('ashWood', box(4.2, 0.1, 0.9, 0, 0.42, z))
    parts.add('mount', box(0.16, 0.42, 0.7, -1.7, 0, z), box(0.16, 0.42, 0.7, 1.7, 0, z))
  }
}

/**
 * A plain room of the archive (the construction, the 1:1 models): the grey of the archive, a skirting and a
 * cornice, two light strips on the ceiling. Its slides hang on the end wall.
 */
function studio(parts: Parts, room: RoomSpec) {
  const [L, H, D] = room.size
  parts.add('ashFloor', floorPlane(L, D))
  parts.add('ashShell', ...walls(L, H, D))
  parts.add('ashShell', ceilingPlane(L, D, 0, H, 0))
  const sides: Side[] = ['-x', '+x', '-z', '+z']
  for (const side of sides) {
    const run = side.endsWith('z') ? L : D
    parts.add('ashTrim', wallBox(side, L, D, 0, 0, run, 0.45, 0.12))
    parts.add('ashTrim', wallBox(side, L, D, 0, H - 0.7, run, 0.7, 0.35))
  }
  for (const x of [-4.5, 4.5]) parts.add('glow', ceilingPlane(0.25, D - 5, x, H - 0.02, 0))
}

/**
 * The 1:1 models: a gallery with dark green-grey walls dressed like a hall of the palace. On the back wall a
 * panelled wainscot under a gilded dado rail, two pilasters with gilded capitals and sconces either side of the
 * photo, and a cornice with a gilded bead. On the concrete floor a red carpet with a gold border and a medallion, on
 * which the plinth stands.
 */
function exhibit(parts: Parts, room: RoomSpec) {
  const [L, H, D] = room.size
  parts.add('exhibitFloor', floorPlane(L, D))
  parts.add('exhibitWall', ...walls(L, H, D))
  parts.add('exhibitWall', ceilingPlane(L, D, 0, H, 0))
  const sides: Side[] = ['-x', '+x', '-z', '+z']
  for (const side of sides) parts.add('exhibitTrim', wallBox(side, L, D, 0, 0, side.endsWith('z') ? L : D, 0.12, 0.04))
  for (const x of [-3.5, 3.5]) parts.add('glow', ceilingPlane(0.2, D - 6, x, H - 0.02, 0))

  // The back wall: wainscot panels, the dado rail, the cornice.
  const dado = 1.05
  parts.add('exhibitPanel', wallBox('-z', L, D, 0, 0.12, L, dado - 0.12, 0.06))
  for (let u = -L / 2 + 1.1; u < L / 2 - 1; u += 2.2) parts.add('gold', ...wallFrame('-z', L, D, u, 0.3, 1.7, 0.55, 0.03, 0.08))
  parts.add('gold', wallBox('-z', L, D, 0, dado, L, 0.06, 0.1))
  parts.add('exhibitPanel', wallBox('-z', L, D, 0, H - 0.75, L, 0.45, 0.22), wallBox('-z', L, D, 0, H - 0.3, L, 0.3, 0.34))
  parts.add('gold', wallBox('-z', L, D, 0, H - 0.79, L, 0.04, 0.24))
  // The pilasters, clear of the widest photo's frame (`ModelExhibit`), with gilded bases and capitals, and a sconce.
  for (const u of [-4.35, 4.35]) {
    parts.add('exhibitPanel', wallBox('-z', L, D, u, dado, 0.62, H - 0.75 - dado, 0.16))
    parts.add('gold', wallBox('-z', L, D, u, dado + 0.06, 0.72, 0.16, 0.2), wallBox('-z', L, D, u, H - 1.15, 0.74, 0.4, 0.22))
    parts.add('gold', ...wallFrame('-z', L, D, u, dado + 0.5, 0.36, H - 0.75 - dado - 1.4, 0.025, 0.18))
    // A small sconce on the pilaster's face: a gilded plate, an arm, a candle cup and a little lit globe.
    const face = -D / 2 + 0.16
    parts.add('gold', box(0.14, 0.34, 0.04, u, 3.0, face + 0.02), box(0.04, 0.04, 0.22, u, 3.12, face + 0.13))
    parts.add('gold', cylinder(0.05, 0.06, u, 3.1, face + 0.25, 16))
    parts.add('glow', new SphereGeometry(0.075, 16, 12).translate(u, 3.24, face + 0.25))
  }

  // The carpet: from the back wall towards the camera, a gold border, an inner gold line and a medallion.
  const cw = 6
  const cd = 10.6
  const cz = -D / 2 + 0.4 + cd / 2
  parts.add('carpet', floorPlane(cw, cd, 0, 0.012, cz))
  parts.add('gold', ...floorFrame(cw, cd, 0.2, 0, 0.016, cz))
  parts.add('gold', ...floorFrame(cw - 0.8, cd - 0.8, 0.04, 0, 0.016, cz))
  parts.add('gold', floorDisc(1.0, 0, 0.016, cz + 0.6, 64))
  parts.add('carpet', floorDisc(0.92, 0, 0.02, cz + 0.6, 64))
  parts.add('gold', floorDisc(0.35, 0, 0.024, cz + 0.6, 32))
}

const BUILDERS: Record<RoomSpec['style'], (parts: Parts, room: RoomSpec) => void> = {
  gallery,
  hall,
  round,
  plenary,
  archive,
  studio,
  exhibit,
}

export type BuiltRoom = { group: Group; accent: MeshStandardMaterial; dispose: () => void }

export function buildRoom(room: RoomSpec): BuiltRoom {
  const parts = new Parts()
  BUILDERS[room.style](parts, room)
  addMount(parts, room)

  // Covoarele sunt suprafețe mari: accentul sălii se amestecă pe jumătate cu pardoseala, ca să nu inunde ecranul.
  const tone = new Color(room.accent).lerp(new Color('#ece8df'), 0.5)
  const accent = new MeshStandardMaterial({ color: tone, roughness: 0.95 })
  const group = new Group()
  group.name = room.id
  group.position.set(...room.floor)
  const meshes = parts.build(accent)
  group.add(...meshes)

  const dispose = () => {
    for (const mesh of meshes) mesh.geometry.dispose()
    accent.dispose()
  }
  return { group, accent, dispose }
}
