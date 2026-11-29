import { ROOMS, type RoomSpec } from './rooms'

/**
 * Opririle turului, în ordinea de pe pagină: the time journey (Uranus before 1984, the building
 * site), orașul (where the page opens), palatul, sălile, harta. Fiecare are o
 * secțiune în pagină cu același `id`. Fișierul nu atinge three.js, ca pagina să poată
 * porni (text, meniu, scroll) înainte ca scena 3D să se fi descărcat.
 */

export type StopKind = 'past' | 'site' | 'city' | 'exterior' | 'room' | 'map'
export type StopInfo = { id: string; kind: StopKind; label: string; room?: RoomSpec }

export const STOP_LIST: StopInfo[] = [
  { id: 'uranus', kind: 'past', label: 'Before 1984' },
  { id: 'santier', kind: 'site', label: '1984–89' },
  { id: 'oras', kind: 'city', label: 'Today' },
  { id: 'palat', kind: 'exterior', label: 'The palace' },
  ...ROOMS.map<StopInfo>((room) => ({ id: room.id, kind: 'room', label: room.name, room })),
  { id: 'harta', kind: 'map', label: 'Map of the halls' },
]

export const LAST_STOP = STOP_LIST.length - 1
/** The city today: the page opens here; scrolling up goes back in time. */
export const TODAY_STOP = STOP_LIST.findIndex((stop) => stop.kind === 'city')
/** Oprirea cu macheta mare a palatului. */
export const PALACE_STOP = STOP_LIST.findIndex((stop) => stop.kind === 'exterior')
/** Prima sală; sala `i` din `ROOMS` e oprirea `FIRST_ROOM_STOP + i`. */
export const FIRST_ROOM_STOP = PALACE_STOP + 1
