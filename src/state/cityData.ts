import type { CityData } from '../three/city/buildCity'
import type { PastData } from '../three/city/era'

const DATA_URL = `${import.meta.env.BASE_URL}data/oras.json`
const PAST_URL = `${import.meta.env.BASE_URL}data/uranus.json`

let request: Promise<CityData> | null = null
let pastRequest: Promise<PastData> | null = null

/**
 * Datele machetei orașului. Cererea pornește o singură dată, de la primul apel: pagina o face
 * la pornire, în paralel cu descărcarea scenei 3D, ca orașul să fie gata odată cu palatul.
 */
export function loadCityData(): Promise<CityData> {
  request ??= fetch(DATA_URL).then((response) => {
    if (!response.ok) throw new Error(`oras.json: ${response.status}`)
    return response.json() as Promise<CityData>
  })
  return request
}

/** The old neighbourhood, for the time journey above today's city. Small; requested next to the city. */
export function loadPastData(): Promise<PastData> {
  pastRequest ??= fetch(PAST_URL).then((response) => {
    if (!response.ok) throw new Error(`uranus.json: ${response.status}`)
    return response.json() as Promise<PastData>
  })
  return pastRequest
}
