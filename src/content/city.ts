import { CHURCHES } from './churches'

/**
 * Reperele de pe macheta orașului (prima oprire a turului). Coordonatele sunt în sistemul
 * machetei: metri, cu originea în centrul palatului, +Z spre est (fațada principală) și +X
 * spre nord; `y` e înălțimea deasupra terenului. Pozițiile vin din `scripts/fetch-city.mjs`.
 *
 * Fișierul nu atinge three.js, ca pagina să pornească înainte ca scena 3D să se fi descărcat.
 */

export type CityLabel = {
  id: string
  name: string
  at: [x: number, y: number, z: number]
  /** Rămâne și pe ecrane înguste, unde arătăm doar trei repere. */
  phone?: boolean
  /** Locul etichetei în cadrul de telefon, dacă cel obișnuit iese din el. */
  phoneAt?: [x: number, y: number, z: number]
  /**
   * When the place is shown: today (the default), before 1984 in the time journey, or with the plan of what
   * was built laid over the old neighbourhood, or a moved church ("Moved churches", clickable).
   */
  era?: 'today' | 'past' | 'plan' | 'church'
}

export const CITY_LABELS: CityLabel[] = [
  { id: 'catedrala', name: 'National Cathedral', at: [-199, 124, -395], phone: true },
  { id: 'unirii', name: 'Unirii Boulevard', at: [-4, 0, 800], phone: true, phoneAt: [-2, 0, 400] },
  { id: 'izvor', name: 'Izvor Park', at: [468, 0, -22], phone: true, phoneAt: [390, 0, -190] },
  { id: 'academie', name: 'Romanian Academy', at: [-563, 44, -5] },
  { id: 'dambovita', name: 'Dâmbovița River', at: [455, 0, 565] },
]

/**
 * Places before 1984, named on the 1911 city plan; positions from `scripts/trace-uranus.mjs` (the
 * `marks` in `uranus.json`), heights above the old ground. Antim Monastery still stands.
 */
export const PAST_LABELS: CityLabel[] = [
  { id: 'manastirea', name: 'Mihai Vodă Monastery', at: [517, 34, 230], phone: true, era: 'past' },
  { id: 'str-uranus', name: 'Uranus Street', at: [250, 10, -81], phone: true, era: 'past' },
  { id: 'arsenal', name: 'Arsenal Hill', at: [60, 24, 40], phone: true, era: 'past' },
  { id: 'antim', name: 'Antim Monastery', at: [-102, 14, 539], era: 'past' },
  { id: 'piata', name: 'Vegetable market', at: [-30, 8, 1182], era: 'past' },
]

/** What was built, named on the plan laid over the old neighbourhood ("Show what was built"). */
export const PLAN_LABELS: CityLabel[] = [
  { id: 'plan-palat', name: 'Palace of the Parliament', at: [0, 20, 0], phone: true, era: 'plan' },
  { id: 'plan-bulevard', name: 'Unirii Boulevard', at: [-4, 2, 760], phone: true, phoneAt: [-3, 2, 430], era: 'plan' },
  { id: 'plan-catedrala', name: 'National Cathedral', at: [-199, 4, -395], phone: true, era: 'plan' },
  { id: 'plan-limita', name: 'Area cleared (approx.)', at: [-200, 2, 1050], era: 'plan' },
]

/** The moved churches, named on today's city while "Moved churches" is on. */
export const CHURCH_LABELS: CityLabel[] = CHURCHES.map((church) => ({
  id: `church-${church.id}`,
  name: church.short,
  at: church.at,
  phone: true,
  era: 'church',
}))

/** Every label on the model, today's first. */
export const ALL_LABELS = [...CITY_LABELS, ...PAST_LABELS, ...PLAN_LABELS, ...CHURCH_LABELS]

/** Axa compoziției: de la treptele fațadei, prin Piața Constituției, pe Bulevardul Unirii spre est. */
export const UNIRII_AXIS = { from: [0, 132] as const, to: [-5, 1420] as const }
