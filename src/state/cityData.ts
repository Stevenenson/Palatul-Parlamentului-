import type { CityData } from '../three/city/buildCity'
import type { PastData } from '../three/city/era'

const DATA_URL = `${import.meta.env.BASE_URL}data/oras.json`
const PAST_URL = `${import.meta.env.BASE_URL}data/uranus.json`
/** Small extra areas beyond the main model, in the same projection (`fetch-city.mjs --patch`). */
const PATCH_URLS = [`${import.meta.env.BASE_URL}data/oras-est.json`]

let request: Promise<CityData> | null = null
let pastRequest: Promise<PastData> | null = null

/**
 * Datele machetei orașului. Cererea pornește o singură dată, de la primul apel: pagina o face
 * la pornire, în paralel cu descărcarea scenei 3D, ca orașul să fie gata odată cu palatul.
 */
export function loadCityData(): Promise<CityData> {
  const load = (url: string) =>
    fetch(url).then((response) => {
      if (!response.ok) throw new Error(`${url}: ${response.status}`)
      return response.json() as Promise<CityData>
    })
  // A missing patch only loses its corner of the model; the city still comes.
  request ??= Promise.all([load(DATA_URL), ...PATCH_URLS.map((url) => load(url).catch(() => null))]).then(
    ([main, ...patches]) => {
      for (const patch of patches) if (patch) mergeCity(main, patch)
      return main
    },
  )
  return request
}

/**
 * Appends every list of `patch` to the same list in `main`, and records in `main.main` how long each list was
 * before: the eastern strip is drawn as its own piece of the model, shown only with "Moved churches" on.
 */
function mergeCity(main: CityData, patch: CityData) {
  const target = main as unknown as Record<string, unknown>
  main.main ??= Object.fromEntries(
    Object.entries(target).flatMap(([key, value]) => (Array.isArray(value) ? [[key, value.length]] : [])),
  )
  for (const [key, value] of Object.entries(patch)) {
    if (!Array.isArray(value)) continue
    const list = target[key]
    if (Array.isArray(list)) list.push(...value)
    else target[key] = [...value]
  }
}

/** The old neighbourhood, for the time journey above today's city. Small; requested next to the city. */
export function loadPastData(): Promise<PastData> {
  pastRequest ??= fetch(PAST_URL).then((response) => {
    if (!response.ok) throw new Error(`uranus.json: ${response.status}`)
    return response.json() as Promise<PastData>
  })
  return pastRequest
}
