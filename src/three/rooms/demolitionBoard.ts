import type { DemolitionPhoto } from '../../content/demolitions'
import type { PastData } from '../city/era'

/**
 * The investigation board on the end wall of "The demolitions". A thick red string runs from print to print, in
 * the order of `DEMOLITION_PHOTOS`, and the camera follows it: the whole board first, then each photo close up.
 * The fact notes fill the gaps between the prints, tied to nothing but each other and the map. A smaller sheet
 * with the 1911 street plan shows the palace and the Mihai Vodă monastery.
 *
 * The board itself (background, map, notes, strings) is one canvas; the prints are separate meshes with their own
 * sharper textures (`drawPrint`), so a photo stays as sharp as its file allows when the camera comes close.
 *
 * Every sentence on it comes from the History chapter "The demolitions" (`history.ts`, `capitol-demolarile`) or
 * from the room's facts. A string ends on a map pin only where the place is known.
 *
 * Units are centimetres on the wall, from the board's top-left corner.
 */
export const BOARD = { width: 2000, height: 720 }

/** The part of the old city shown on the map, in metres of the scene (x to the right, z down = south). */
const MAP_AREA = { x0: -700, x1: 820, z0: -380, z1: 660 }
/** Where the map sits on the board. */
const MAP = { x: 46, y: 436, w: 400, h: 0 }
MAP.h = (MAP.w * (MAP_AREA.z1 - MAP_AREA.z0)) / (MAP_AREA.x1 - MAP_AREA.x0)
/** The map sheet's tilt, in radians. */
const MAP_TILT = (0.8 * Math.PI) / 180

/** A print: white border, the photo in a fixed 16:10 window (letterboxed if needed), and a typed label. */
export const PRINT = { border: 14, photoAspect: 1.6, label: 64 }
export function printSize(width: number) {
  const photoH = width / PRINT.photoAspect
  return { w: width + PRINT.border * 2, h: photoH + PRINT.border * 2 + PRINT.label, photoH }
}

/** Places pinned on the map, in metres: the same points the tour uses for its labels and churches. */
const PLACES = {
  palace: [0, 0],
  /** "Mihai Vodă Monastery" on the 1911 plan (`PAST_LABELS` in `city.ts`). */
  monastery: [517, 230],
  /** The church where it stands today, after the move (`churches.ts`). */
  church: [484, 433],
} as const

type Note = {
  id: string
  x: number
  y: number
  w: number
  tilt: number
  paper: 'white' | 'yellow' | 'card'
  head: string
  body: string
}

/** The notes: wording from the History chapter "The demolitions" and the room's facts, nothing else. */
const NOTES: Note[] = [
  { id: 'area', x: 512, y: 50, w: 200, tilt: -2.5, paper: 'yellow', head: 'over 7 km²', body: 'of the old city demolished' },
  { id: 'people', x: 990, y: 440, w: 210, tilt: 2.2, paper: 'yellow', head: 'over 40,000', body: 'people moved' },
  {
    id: 'churches',
    x: 1490,
    y: 36,
    w: 210,
    tilt: 2,
    paper: 'white',
    head: '1977–1989',
    body: '20 churches demolished, another 8 moved',
  },
  {
    id: 'white-church',
    x: 1722,
    y: 50,
    w: 240,
    tilt: -2.2,
    paper: 'card',
    head: '1984',
    body: 'White Church – Postăvari, built in 1564, part of the Mihai Vodă ensemble: demolished',
  },
  {
    id: 'mihai-voda',
    x: 740,
    y: 40,
    w: 250,
    tilt: 1.2,
    paper: 'white',
    head: '1985',
    body: 'Mihai Vodă church moved in one piece: 289 m east and 6.2 m lower, to Sapienței Street',
  },
  {
    id: 'others',
    x: 1222,
    y: 456,
    w: 256,
    tilt: -1.4,
    paper: 'card',
    head: 'Also torn down',
    body: 'Văcărești Monastery · Brâncovenesc Hospital · National Archives · Republic Stadium',
  },
]

/**
 * Thin red strings between notes and map pins. None ties a note to a photo: until each photo has its source, a
 * string would claim what the photo shows.
 */
const STRINGS: [string, string][] = [
  ['mihai-voda', 'pin:monastery'],
  ['mihai-voda', 'pin:church'],
  ['white-church', 'churches'],
  ['churches', 'mihai-voda'],
]

const FONT_MONO = "'IBM Plex Mono', ui-monospace, Menlo, monospace"
const FONT_HEAD = "'Cinzel Variable', 'Cinzel', Georgia, serif"
const RED = '#b3261e'

/** A small seeded random generator, so the board looks the same on every visit (and in the screenshots). */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const toMap = (x: number, z: number): [number, number] => [
  MAP.x + ((x - MAP_AREA.x0) / (MAP_AREA.x1 - MAP_AREA.x0)) * MAP.w,
  MAP.y + ((z - MAP_AREA.z0) / (MAP_AREA.z1 - MAP_AREA.z0)) * MAP.h,
]

/** Breaks `text` into lines no wider than `width`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > width) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

type Anchor = { x: number; y: number }
type Print = { x: number; y: number; w: number; h: number; tilt: number }

function pin(ctx: CanvasRenderingContext2D, x: number, y: number, color = RED) {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 3
  ctx.shadowOffsetY = 1.5
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, 5.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.arc(x - 1.6, y - 1.8, 1.8, 0, Math.PI * 2)
  ctx.fill()
}

function background(ctx: CanvasRenderingContext2D, random: () => number) {
  const { width, height } = BOARD
  const fill = ctx.createLinearGradient(0, 0, 0, height)
  fill.addColorStop(0, '#24272b')
  fill.addColorStop(1, '#1a1c1f')
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, width, height)
  // Blotches and chalk scratches: an old board that has been written on and wiped many times.
  for (let i = 0; i < 70; i++) {
    const x = random() * width
    const y = random() * height
    const r = 30 + random() * 140
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(255,255,255,${0.012 + random() * 0.02})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.lineCap = 'round'
  for (let i = 0; i < 90; i++) {
    const x = random() * width
    const y = random() * height
    const long = random() < 0.25
    const len = long ? 80 + random() * 260 : 8 + random() * 40
    const a = long ? Math.PI / 2 + (random() - 0.5) * 0.25 : random() * Math.PI
    ctx.strokeStyle = `rgba(230,230,225,${0.05 + random() * 0.08})`
    ctx.lineWidth = 0.6 + random() * 0.8
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    ctx.stroke()
  }
}

/** A sheet of paper with a soft shadow, drawn around the origin after the caller's translate and rotate. */
function paper(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, random: () => number) {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 10
  ctx.shadowOffsetY = 4
  ctx.fillStyle = color
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
  // Faint stains, so the sheets are not flat colour.
  for (let i = 0; i < 4; i++) {
    const x = random() * w
    const y = random() * h
    const r = 10 + random() * Math.min(w, h) * 0.5
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(120,90,40,0.07)')
    g.addColorStop(1, 'rgba(120,90,40,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
}

function drawMap(ctx: CanvasRenderingContext2D, past: PastData, random: () => number) {
  ctx.save()
  ctx.translate(MAP.x, MAP.y)
  ctx.rotate(MAP_TILT)
  paper(ctx, MAP.w, MAP.h, '#e6dfcd', random)
  ctx.beginPath()
  ctx.rect(0, 0, MAP.w, MAP.h)
  ctx.clip()
  ctx.translate(-MAP.x, -MAP.y)

  const pts = (flat: number[], from: number) => {
    const out: [number, number][] = []
    for (let i = from; i + 1 < flat.length; i += 2) out.push(toMap(flat[i] / 10, flat[i + 1] / 10))
    return out
  }
  const polygon = (points: [number, number][]) => {
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
  }
  const scale = MAP.w / (MAP_AREA.x1 - MAP_AREA.x0)

  // Plots and houses as on an old plan: grey blocks, streets left blank between them.
  ctx.fillStyle = 'rgba(70,62,50,0.16)'
  for (const plot of past.plots) {
    polygon(pts(plot.ring, 0))
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(60,52,42,0.42)'
  for (const house of [...past.houses, ...past.institutions]) {
    polygon(pts(house, 1))
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(40,34,28,0.75)'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const street of past.streets) {
    ctx.lineWidth = Math.max(0.8, (street[0] / 10) * scale * 0.35)
    ctx.beginPath()
    pts(street, 1).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }

  // The area cleared in the 1980s, hatched, and the palace drawn over it.
  polygon(pts(past.zone, 0))
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = 'rgba(179,38,30,0.22)'
  ctx.lineWidth = 1
  for (let d = -MAP.h; d < MAP.w + MAP.h; d += 9) {
    ctx.beginPath()
    ctx.moveTo(MAP.x + d, MAP.y)
    ctx.lineTo(MAP.x + d - MAP.h, MAP.y + MAP.h)
    ctx.stroke()
  }
  ctx.restore()
  polygon(pts(past.zone, 0))
  ctx.setLineDash([7, 5])
  ctx.strokeStyle = 'rgba(179,38,30,0.75)'
  ctx.lineWidth = 1.6
  ctx.stroke()
  ctx.setLineDash([])

  const [px0, pz0] = toMap(-135, -120)
  const [px1, pz1] = toMap(135, 120)
  ctx.fillStyle = 'rgba(179,38,30,0.18)'
  ctx.fillRect(px0, pz0, px1 - px0, pz1 - pz0)
  ctx.strokeStyle = RED
  ctx.lineWidth = 2.4
  ctx.strokeRect(px0, pz0, px1 - px0, pz1 - pz0)
  ctx.restore()

  // Title and source, typed on the sheet.
  ctx.save()
  ctx.translate(MAP.x, MAP.y)
  ctx.rotate(MAP_TILT)
  // A strip of paper glued over the plan, so the title and its source read clearly.
  ctx.fillStyle = 'rgba(240,234,218,0.94)'
  ctx.fillRect(8, 8, 300, 58)
  ctx.fillStyle = '#2a241c'
  ctx.font = `600 18px ${FONT_HEAD}`
  ctx.fillText('BUCHAREST · PLAN OF 1911', 16, 30)
  ctx.font = `400 9.5px ${FONT_MONO}`
  ctx.fillStyle = 'rgba(42,36,28,0.8)'
  ctx.fillText('Streets: city plan of 1911 (public domain).', 16, 46)
  ctx.fillText('Hatched: cleared area (model). Red: palace.', 16, 59)
  ctx.restore()

  // Labels next to the pins.
  const label = (text: string, [x, y]: [number, number], dx: number, dy: number) => {
    ctx.font = `500 11px ${FONT_MONO}`
    const w = ctx.measureText(text).width + 8
    ctx.fillStyle = 'rgba(245,240,226,0.92)'
    ctx.fillRect(x + dx, y + dy - 11, w, 15)
    ctx.fillStyle = '#2a241c'
    ctx.fillText(text, x + dx + 4, y + dy)
  }
  label('PALACE', toMap(...PLACES.palace), -22, -10)
  label('Mihai Vodă, 1911', toMap(...PLACES.monastery), 8, -6)
  label('the church today', toMap(...PLACES.church), 8, 12)
}

function drawNote(ctx: CanvasRenderingContext2D, note: Note, random: () => number): Print {
  const pad = 14
  ctx.font = `400 17px ${FONT_MONO}`
  const lines = wrap(ctx, note.body, note.w - pad * 2)
  const h = pad * 2 + 38 + lines.length * 22
  const color = note.paper === 'yellow' ? '#e9d784' : note.paper === 'card' ? '#ddd3bb' : '#f1eee6'
  ctx.save()
  ctx.translate(note.x, note.y)
  ctx.rotate((note.tilt * Math.PI) / 180)
  paper(ctx, note.w, h, color, random)
  if (note.paper === 'card') {
    // Ruled index card.
    ctx.strokeStyle = 'rgba(179,38,30,0.45)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, pad + 40)
    ctx.lineTo(note.w, pad + 40)
    ctx.stroke()
  }
  ctx.fillStyle = '#211d17'
  ctx.font = `600 28px ${FONT_HEAD}`
  ctx.fillText(note.head, pad, pad + 27, note.w - pad * 2)
  ctx.font = `400 17px ${FONT_MONO}`
  lines.forEach((line, i) => ctx.fillText(line, pad, pad + 62 + i * 22))
  ctx.restore()
  return { x: note.x, y: note.y, w: note.w, h, tilt: note.tilt }
}

/** The top middle of a tilted sheet: where its pin is, and where its strings start. */
function topPin(p: Print): Anchor {
  const a = (p.tilt * Math.PI) / 180
  const cx = p.w / 2
  return { x: p.x + cx * Math.cos(a) - 8 * Math.sin(a), y: p.y + cx * Math.sin(a) + 8 * Math.cos(a) }
}

/** A red string that sags a little between its two pins. */
function string(ctx: CanvasRenderingContext2D, a: Anchor, b: Anchor) {
  const sag = Math.min(40, Math.hypot(b.x - a.x, b.y - a.y) * 0.08)
  ctx.save()
  ctx.strokeStyle = RED
  ctx.lineWidth = 2.2
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 3
  ctx.shadowOffsetY = 2
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag, b.x, b.y)
  ctx.stroke()
  ctx.restore()
}

/** Decoration only: small blank slips and sticky notes along the edges, as on a board in use. */
function scraps(ctx: CanvasRenderingContext2D, random: () => number) {
  const spots = [
    [30, 360, 70, 52],
    [560, 470, 46, 46],
    [1440, 330, 60, 44],
    [1925, 380, 56, 74],
    [1920, 50, 58, 40],
    [20, 30, 64, 44],
    [1250, 625, 44, 44],
  ]
  for (const [x, y, w, h] of spots) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate((random() - 0.5) * 0.12)
    paper(ctx, w, h, random() < 0.5 ? '#e9d784' : '#e6e1d4', random)
    ctx.strokeStyle = 'rgba(40,34,28,0.25)'
    ctx.lineWidth = 1
    for (let ly = 14; ly < h - 6; ly += 9) {
      ctx.beginPath()
      ctx.moveTo(7, ly)
      ctx.lineTo(w - 7 - random() * 18, ly)
      ctx.stroke()
    }
    ctx.restore()
  }
}

/**
 * A print on its own canvas, `pixelsPerCm` sharp, with a transparent margin for its shadow: white border, the photo
 * letterboxed in a 16:10 window, a pin at the top and the typed label. Returns the canvas and its margin in cm.
 */
export function drawPrint(photo: DemolitionPhoto, image: HTMLImageElement | null, n: number, pixelsPerCm: number) {
  const margin = 10
  const { w, h, photoH } = printSize(photo.board.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round((w + margin * 2) * pixelsPerCm)
  canvas.height = Math.round((h + margin * 2) * pixelsPerCm)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No 2D canvas.')
  ctx.scale(pixelsPerCm, pixelsPerCm)
  ctx.translate(margin, margin)
  const random = seeded(100 + n)
  paper(ctx, w, h, '#efebe1', random)
  const b = PRINT.border
  const inner = photo.board.width
  ctx.fillStyle = '#1d1c1a'
  ctx.fillRect(b, b, inner, photoH)
  if (image) {
    const aspect = image.naturalWidth / Math.max(1, image.naturalHeight)
    const dw = aspect > PRINT.photoAspect ? inner : photoH * aspect
    const dh = aspect > PRINT.photoAspect ? inner / aspect : photoH
    ctx.imageSmoothingQuality = 'high'
    ctx.filter = 'grayscale(1) contrast(1.05)'
    ctx.drawImage(image, b + (inner - dw) / 2, b + (photoH - dh) / 2, dw, dh)
    ctx.filter = 'none'
  }
  ctx.fillStyle = '#25211b'
  ctx.font = `500 19px ${FONT_MONO}`
  ctx.fillText(photo.year ? `${photo.title}, ${photo.year}` : photo.title, b, b + photoH + 28, inner)
  ctx.font = `400 15px ${FONT_MONO}`
  ctx.fillStyle = 'rgba(37,33,27,0.7)'
  if (photo.credit) ctx.fillText(photo.credit, b, b + photoH + 50, inner)
  pin(ctx, w / 2, 7)
  return { canvas, margin }
}

function loadImage(src: string) {
  const image = new Image()
  image.decoding = 'async'
  image.src = src
  return image.decode().then(
    () => image,
    () => null,
  )
}

/** A print's outline as the board sees it, from its slot. */
function printOf(photo: DemolitionPhoto): Print {
  const { w, h } = printSize(photo.board.width)
  return { x: photo.board.x, y: photo.board.y, w, h, tilt: photo.board.tilt }
}

/** The centre of a tilted print, in board centimetres. */
export function printCentre(photo: DemolitionPhoto) {
  const p = printOf(photo)
  const a = (p.tilt * Math.PI) / 180
  const cx = p.w / 2
  const cy = p.h / 2
  return { x: p.x + cx * Math.cos(a) - cy * Math.sin(a), y: p.y + cx * Math.sin(a) + cy * Math.cos(a) }
}

/**
 * The path: a thick red string from each print's right edge to the next print's left edge, through the gaps between
 * them, and a numbered disc on each print's top-left corner. It is drawn on its own transparent canvas, laid in
 * front of the prints, so the prints never hide it.
 */
function path(ctx: CanvasRenderingContext2D, photos: DemolitionPhoto[]) {
  const prints = photos.map(printOf)
  ctx.save()
  ctx.strokeStyle = RED
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = 5
  ctx.shadowOffsetY = 3
  const ends: Anchor[] = []
  for (let i = 0; i + 1 < prints.length; i++) {
    const p = prints[i]
    const q = prints[i + 1]
    const a = { x: p.x + p.w - 6, y: p.y + p.h * 0.5 }
    const b = { x: q.x + 6, y: q.y + q.h * 0.5 }
    ends.push(a, b)
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.bezierCurveTo(a.x + 90, a.y, b.x - 90, b.y, b.x, b.y)
    ctx.stroke()
  }
  ctx.restore()
  for (const end of ends) pin(ctx, end.x, end.y)
  prints.forEach((p, i) => {
    const x = p.x + 4
    const y = p.y + 2
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 6
    ctx.shadowOffsetY = 2
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.arc(x, y, 24, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = '#fff'
    ctx.font = `600 26px ${FONT_HEAD}`
    ctx.textAlign = 'center'
    ctx.fillText(String(i + 1), x, y + 9)
    ctx.textAlign = 'start'
  })
}

export type DemolitionBoard = {
  /** The board without the prints. */
  canvas: HTMLCanvasElement
  /** The red path and the numbered discs, transparent, same size as the board: laid in front of the prints. */
  path: HTMLCanvasElement
  /** One canvas per photo, with its margin in cm (see `drawPrint`). */
  prints: { canvas: HTMLCanvasElement; margin: number }[]
}

/**
 * Draws the board at `pixelsPerCm` (1.6 gives a 3200 × 1152 texture) and each print at `printPixelsPerCm`.
 */
export async function createDemolitionBoard(
  past: PastData,
  photos: DemolitionPhoto[],
  sources: string[],
  pixelsPerCm: number,
  printPixelsPerCm: number,
): Promise<DemolitionBoard> {
  const [images] = await Promise.all([
    Promise.all(sources.map(loadImage)),
    document.fonts.load(`500 16px 'IBM Plex Mono'`),
    document.fonts.load(`400 16px 'IBM Plex Mono'`),
    document.fonts.load(`600 28px 'Cinzel Variable'`),
  ])
  const random = seeded(1985)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(BOARD.width * pixelsPerCm)
  canvas.height = Math.round(BOARD.height * pixelsPerCm)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No 2D canvas.')
  ctx.scale(pixelsPerCm, pixelsPerCm)

  background(ctx, random)
  scraps(ctx, random)
  drawMap(ctx, past, random)
  // The strings go under the notes (a note's pin sits at its top, so only the pin is needed to place them).
  const anchors = new Map<string, Anchor>()
  photos.forEach((photo, i) => anchors.set(`photo-${i + 1}`, topPin(printOf(photo))))
  for (const note of NOTES) anchors.set(note.id, topPin({ ...note, h: 0 }))
  for (const [key, place] of Object.entries(PLACES)) {
    const [x, y] = toMap(place[0], place[1])
    anchors.set(`pin:${key}`, { x, y })
  }
  for (const [from, to] of STRINGS) {
    const a = anchors.get(from)
    const b = anchors.get(to)
    if (a && b) string(ctx, a, b)
  }
  for (const note of NOTES) drawNote(ctx, note, random)
  for (const [key, anchor] of anchors) if (!key.startsWith('photo-')) pin(ctx, anchor.x, anchor.y)

  const pathCanvas = document.createElement('canvas')
  pathCanvas.width = canvas.width
  pathCanvas.height = canvas.height
  const pathCtx = pathCanvas.getContext('2d')
  if (!pathCtx) throw new Error('No 2D canvas.')
  pathCtx.scale(pixelsPerCm, pixelsPerCm)
  path(pathCtx, photos)

  const prints = photos.map((photo, i) => drawPrint(photo, images[i], i + 1, printPixelsPerCm))
  return { canvas, path: pathCanvas, prints }
}

/** Where a print is in the scene: its centre, its size in metres and its tilt, for its mesh and for the camera. */
export function printInScene(
  photo: DemolitionPhoto,
  room: { floor: [number, number, number]; hologram: { at: [number, number, number]; width: number } },
) {
  const scale = room.hologram.width / BOARD.width
  const [fx, fy, fz] = room.floor
  const [hx, hy, hz] = room.hologram.at
  const centre = printCentre(photo)
  const { w, h } = printSize(photo.board.width)
  return {
    x: fx + hx + (centre.x - BOARD.width / 2) * scale,
    y: fy + hy + (BOARD.height - centre.y) * scale,
    /** The board's face; prints sit just in front of it. */
    z: fz + hz + 0.1,
    w: w * scale,
    h: h * scale,
    tilt: (photo.board.tilt * Math.PI) / 180,
  }
}

/** The centre of the 1911 map sheet in the scene (for its lamp). */
export function mapInScene(room: Parameters<typeof printInScene>[1]) {
  const scale = room.hologram.width / BOARD.width
  const [fx, fy, fz] = room.floor
  const [hx, hy, hz] = room.hologram.at
  return {
    x: fx + hx + (MAP.x + MAP.w / 2 - BOARD.width / 2) * scale,
    y: fy + hy + (BOARD.height - MAP.y - MAP.h / 2) * scale,
    z: fz + hz + 0.1,
  }
}

/**
 * Places on the board, in the scene, for the buttons over it (`ui/BoardNav.tsx`): for each print, the red pins where
 * the string ties onto its left and right edges (as `path` draws them; the first print's left and the last print's
 * right get a button too, to and from the whole board), and its numbered disc on the top-left corner.
 */
export function boardSpots(photos: DemolitionPhoto[], room: Parameters<typeof printInScene>[1]) {
  const scale = room.hologram.width / BOARD.width
  const [fx, fy, fz] = room.floor
  const [hx, hy, hz] = room.hologram.at
  const toScene = (x: number, y: number) => ({
    x: fx + hx + (x - BOARD.width / 2) * scale,
    y: fy + hy + (BOARD.height - y) * scale,
    z: fz + hz + 0.16,
  })
  return photos.map(printOf).map((p) => ({
    left: toScene(p.x + 6, p.y + p.h * 0.5),
    right: toScene(p.x + p.w - 6, p.y + p.h * 0.5),
    disc: toScene(p.x + 4, p.y + 2),
  }))
}
