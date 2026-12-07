import { ROOMS, type RoomSpec } from './rooms'

/**
 * Opririle turului, în ordinea de pe pagină: the time journey (Uranus before 1984), orașul (where the page opens), palatul, sălile, harta. Fiecare are o
 * secțiune în pagină cu același `id`. Fișierul nu atinge three.js, ca pagina să poată
 * porni (text, meniu, scroll) înainte ca scena 3D să se fi descărcat.
 */

export type StopKind = 'past' | 'city' | 'exterior' | 'room' | 'map'
export type StopInfo = { id: string; kind: StopKind; label: string; room?: RoomSpec }

const roomStop = (room: RoomSpec): StopInfo => ({ id: room.id, kind: 'room', label: room.name, room })

/** The halls of the palace, in the tour's order. */
export const HALLS = ROOMS.filter((room) => !room.virtual)
/**
 * "The archive": the virtual rooms (the demolitions, and the rooms to come). They are not halls of the palace:
 * they come after the hall map, as the tour's last part, and the scene turns grey as the camera reaches them.
 */
export const ARCHIVE = ROOMS.filter((room) => room.virtual)

export const STOP_LIST: StopInfo[] = [
  { id: 'uranus', kind: 'past', label: 'Before 1984' },
  { id: 'oras', kind: 'city', label: 'Today' },
  { id: 'palat', kind: 'exterior', label: 'The palace' },
  ...HALLS.map(roomStop),
  { id: 'harta', kind: 'map', label: 'Map of the halls' },
  ...ARCHIVE.map(roomStop),
]

export const LAST_STOP = STOP_LIST.length - 1
/** The city today: the page opens here; scrolling up goes back in time. */
export const TODAY_STOP = STOP_LIST.findIndex((stop) => stop.kind === 'city')
/** Oprirea cu macheta mare a palatului. */
export const PALACE_STOP = STOP_LIST.findIndex((stop) => stop.kind === 'exterior')
/** The hall map. */
export const MAP_STOP = STOP_LIST.findIndex((stop) => stop.kind === 'map')
/** The first stop of the archive (`LAST_STOP + 1` while the archive is empty). */
export const ARCHIVE_STOP = ARCHIVE.length ? STOP_LIST.findIndex((stop) => stop.room === ARCHIVE[0]) : LAST_STOP + 1
/** The stop of room `i` in `ROOMS`. */
export const stopOfRoom = (i: number) => STOP_LIST.findIndex((stop) => stop.room === ROOMS[i])
/** The room (index in `ROOMS`) of stop `stop`, or -1. */
export const roomOfStop = (stop: number) => {
  const room = STOP_LIST[stop]?.room
  return room ? ROOMS.indexOf(room) : -1
}
