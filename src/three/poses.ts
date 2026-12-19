import { MathUtils, Vector3 } from 'three'
import type { RoomSpec } from '../content/rooms'
import {
  ARCHIVE_END,
  ARCHIVE_STOP,
  BOARD_STOP,
  LAST_STOP,
  MAP_STOP,
  MODELS_STOP,
  PALACE_STOP,
  STOP_LIST,
  type StopInfo,
  TODAY_STOP,
} from '../content/stops'

export type Pose = { position: Vector3; target: Vector3; fov: number }
export type Stop = StopInfo & { pose: Pose }

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)

function roomPose(room: RoomSpec, narrow = false): Pose {
  const [fx, fy, fz] = room.floor
  const { fov } = room.camera
  const { eye, look } = (narrow && room.camera.phone) || room.camera
  return {
    position: v(fx + eye[0], fy + eye[1], fz + eye[2]),
    target: v(fx + look[0], fy + look[1], fz + look[2]),
    fov,
  }
}

/** Orașul, de sus, dinspre sud-est: Bulevardul Unirii intră în cadru din dreapta, spre fațadă. */
const CITY: Pose = { position: v(-1080, 700, 1500), target: v(60, 20, 40), fov: 30 }
const EXTERIOR: Pose = { position: v(-380, 123, 627), target: v(0, 27, 8), fov: 30 }
const MAP: Pose = { position: v(-320, 430, 500), target: v(0, 10, 20), fov: 30 }
/** Before 1984: closer and lower than today's city, over the Uranus streets, towards the monastery hill. */
const PAST: Pose = { position: v(-760, 520, 1060), target: v(170, 12, 60), fov: 30 }

const POSE_OF: Partial<Record<StopInfo['kind'], Pose>> = { past: PAST, city: CITY, map: MAP }

/** Opririle turului, cu poziția camerei pe fiecare. */
export const STOPS: Stop[] = STOP_LIST.map((info) => ({
  ...info,
  pose: info.room ? roomPose(info.room) : (POSE_OF[info.kind] ?? EXTERIOR),
}))

/** The time of the scene: 0 before 1984 (first stop), 1 today (from the city stop on); the scroll between plays 1984–89. */
export function eraAt(t: number): number {
  return TODAY_STOP > 0 ? MathUtils.clamp(t / TODAY_STOP, 0, 1) : 1
}

export const makePose = (): Pose => ({ position: new Vector3(), target: new Vector3(), fov: 30 })

const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
const smooth = (x: number) => x * x * (3 - 2 * x)

/** Cât se ridică traiectoria între două opriri: între două săli camera trece pe deasupra lor. */
export function liftBetween(a: Pose, b: Pose, bothRooms: boolean): number {
  if (!bothRooms) return 0
  return MathUtils.clamp(a.position.distanceTo(b.position) * 0.42, 14, 64)
}

/**
 * Poziția camerei pe drumul de la `a` la `b`. `f` e fracțiunea brută (0..1);
 * capetele au un mic palier, ca sala să stea pe loc cât scroll-ul abia a pornit.
 */
export function blendPose(a: Pose, b: Pose, f: number, lift: number, out: Pose) {
  // A cubic ease (not the quintic one): the scroll or the flight timing already eases, and two steep curves on top
  // of each other made the middle of a move rush.
  const e = smooth(MathUtils.clamp((f - 0.04) / 0.92, 0, 1))
  out.position.lerpVectors(a.position, b.position, e)
  const arc = Math.sin(Math.PI * e)
  out.position.y += arc * lift
  // Privirea pleacă puțin înaintea camerei, ca să vezi încotro mergi.
  const et = smoother(MathUtils.clamp((f - 0.02) / 0.82, 0, 1))
  out.target.lerpVectors(a.target, b.target, et)
  // Between rooms the gaze rises with the camera, over the roofs, instead of pitching down at the model, and the
  // view opens a little in the middle of the move, then closes again as the next room comes.
  out.target.y += arc * lift * 0.35
  out.fov = MathUtils.lerp(a.fov, b.fov, e) + (lift > 0 ? arc * 6 : 0)
}

export function poseAt(t: number, out: Pose) {
  const tc = MathUtils.clamp(t, 0, LAST_STOP)
  const i = Math.min(Math.floor(tc), LAST_STOP - 1)
  const a = STOPS[i]
  const b = STOPS[i + 1]
  const lift = liftBetween(a.pose, b.pose, a.kind === 'room' && b.kind === 'room')
  blendPose(a.pose, b.pose, tc - i, lift, out)
}

/** 1 = carcasa palatului e opacă (exterior), 0 = transparentă (în săli și pe hartă). */
export function solidAt(t: number): number {
  const inside = t - PALACE_STOP
  if (inside <= 0) return 1
  if (inside >= 1) return 0
  return 1 - MathUtils.smoothstep(inside, 0.22, 0.62)
}

/** 1 = macheta orașului e ridicată (prima oprire), 0 = retrasă în hârtie (de la palat încolo). */
export function cityAt(t: number): number {
  return 1 - MathUtils.smoothstep(t, TODAY_STOP + 0.18, PALACE_STOP - 0.12)
}

/** 0..1: cât de mult suntem în modul hartă. */
export function mapAt(t: number): number {
  // Up to the map, and back down on the way on to the archive.
  return MathUtils.smoothstep(t, MAP_STOP - 0.75, MAP_STOP - 0.1) * (1 - MathUtils.smoothstep(t, MAP_STOP + 0.1, MAP_STOP + 0.75))
}

/** 0..1, up and back down: rises into a stretch of stops, `from`..`to`, and falls after it. */
function within(t: number, from: number, to: number) {
  return MathUtils.smoothstep(t, from - 0.7, from - 0.1) * (1 - MathUtils.smoothstep(t, to + 0.1, to + 0.7))
}

/** 0..1: in the archive (the demolitions, the construction, the 1:1 models): the scene turns grey. */
export function archiveAt(t: number): number {
  return within(t, ARCHIVE_STOP, ARCHIVE_END)
}

/** 0..1: at the demolitions board, the one dark room, lit only by its lamps; no panel or card on screen there. */
export function darkAt(t: number): number {
  return within(t, BOARD_STOP, BOARD_STOP)
}

/** 0..1: at the 1:1 models room, which has no panel: its photo stands in the middle of the screen. */
export function centredAt(t: number): number {
  return within(t, MODELS_STOP, MODELS_STOP)
}

/** Sub proporția asta de ecran păstrăm câmpul vizual orizontal, nu pe cel vertical. */
const REF_ASPECT = 1.45

/**
 * Pe ecrane înguste strângem puțin cadrul pe orizontală, ca subiectul să umple lățimea
 * telefonului, dar fără să-i taie colțurile.
 */
export function fovForAspect(fov: number, aspect: number): number {
  if (aspect >= REF_ASPECT) return fov
  const fill = MathUtils.lerp(0.86, 1, MathUtils.smoothstep(aspect, 0.6, REF_ASPECT))
  const half = Math.tan(MathUtils.degToRad(fov) / 2) * REF_ASPECT * fill
  return Math.min(MathUtils.radToDeg(2 * Math.atan(half / aspect)), 84)
}

/**
 * Orașul pe ecrane înguste: mai de aproape și aproape din axul bulevardului, care urcă pe
 * verticala ecranului până la fațadă, cu catedrala în spatele palatului.
 */
const CITY_NARROW: Pose = { position: v(-285, 545, 1010), target: v(-20, 10, 20), fov: 30 }
const PAST_NARROW: Pose = { position: v(-300, 620, 1000), target: v(200, 10, 70), fov: 30 }

export type CityFrame = 'wide' | 'narrow' | 'none'

/**
 * Alege cadrul opririi „Orașul”: cel lat, cel de telefon sau, dacă macheta orașului nu s-a putut
 * încărca, vederea palatului. Poza aleasă e capătul adevărat al traseului, deci scroll-ul și
 * zborurile pleacă din ea și ajung în ea fără salturi.
 */
export function setCityFrame(frame: CityFrame) {
  const narrow = frame === 'narrow'
  for (const stop of STOPS) {
    // Without the city's data there is no old neighbourhood either: the first stops show the palace.
    if (stop.kind === 'city') stop.pose = narrow ? CITY_NARROW : frame === 'none' ? EXTERIOR : CITY
    if (stop.kind === 'past') stop.pose = narrow ? PAST_NARROW : frame === 'none' ? EXTERIOR : PAST
    // The halls have a closer frame on phones, so the video fills the screen above the text panel.
    if (stop.room) stop.pose = roomPose(stop.room, narrow)
  }
}

/** Același prag ca în CSS (`@media (max-width: 760px)`): sub el, panoul de text stă jos. */
export const NARROW_WIDTH = 760

/**
 * Unde stă subiectul pe ecran (0..1). Pe ecrane late: la mijloc în oraș și pe exterior, sub titlu, apoi
 * spre dreapta în săli și pe hartă, ca să lase loc panoului din stânga. Pe ecrane înguste: la
 * mijloc pe exterior și mai sus în săli și pe hartă, unde panoul de text ocupă partea de jos.
 */
export function framingAt(t: number, width: number, out: { cx: number; cy: number }) {
  const inside = MathUtils.smoothstep(t - PALACE_STOP, 0.15, 0.85)
  // În oraș, palatul stă ceva mai jos: deasupra lui rămâne loc pentru titlu.
  const city = cityAt(t)
  // The demolitions board has no panel or card on screen, and the 1:1 models room no panel: the view is centred there.
  const open = Math.max(darkAt(t), centredAt(t))
  if (width > NARROW_WIDTH) {
    out.cx = MathUtils.lerp(MathUtils.lerp(0.5, 0.64, inside), 0.5, open)
    out.cy = MathUtils.lerp(0.52, 0.5, inside) + 0.08 * city
    return
  }
  out.cx = 0.5
  // On phones the card still covers the lower half in the 1:1 models room: only the board centres the view.
  out.cy = MathUtils.lerp(MathUtils.lerp(0.5, 0.3, inside), 0.5, darkAt(t)) + 0.04 * city
}
