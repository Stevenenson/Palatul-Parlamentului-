import { create } from 'zustand'
import { ROOMS } from '../content/rooms'
import { STOP_LIST, TODAY_STOP } from '../content/stops'

/**
 * Valori care se schimbă la fiecare cadru. Stau în afara React ca să nu
 * redeseneze interfața la fiecare pixel de scroll; scena le citește în `useFrame`.
 */
export const live = {
  /** Poziția în tur cerută de scroll: 0 = before 1984, 1 = today's city, then the palace, the halls, the map. */
  tTarget: TODAY_STOP,
  /** Aceeași poziție, netezită; după ea se mișcă efectiv camera. */
  t: TODAY_STOP,
  /** Oprirea spre care zboară camera după un salt (click pe pin, meniu), altfel `null`. */
  flightTo: null as number | null,
  /** Carcasa palatului: 1 opacă, 0 transparentă. */
  solid: 1,
  /** 0..1: modul hartă. */
  map: 0,
  /** Macheta orașului: 1 în prima oprire, 0 de la palat încolo. */
  city: 1,
  /** The time of the scene: 0 before 1984, 1 today; the scroll between plays the demolition and the building site. The page opens on today. */
  era: 1,
  /** The plan of what was built over the old neighbourhood: 0..1, how far it has drawn itself. */
  plan: 0,
  /** 0..1: the camera is on a moved church (the panel is open). */
  focus: 0,
  /** 0..1: the tour is in the archive (the demolitions and the rooms to come): the scene and the page turn grey. */
  archive: 0,
  /** 0..1: at the demolitions board, the dark room lit by its lamps. */
  dark: 0,
  /** 0..1: the camera is close on a print of the demolitions board (not the whole board). */
  boardFocus: 0,
  /** 0..1: the "Moved churches" mode is on (labels and highlights). */
  churches: 0,
  /** Macheta orașului s-a încărcat și s-a ridicat; scripturile de capturi așteaptă după ea. */
  cityReady: false,
  /** Datele orașului nu au putut fi descărcate: prima oprire arată doar palatul. */
  cityFailed: false,
  /** Utilizatorul trage cu mouse-ul sau cu degetul pe scenă. */
  dragging: false,
  /** Poziția cursorului, normalizată la -1..1, pentru privitul în jur din săli. */
  pointerX: 0,
  pointerY: 0,
  /** The visitor holds the plaster model of the 1:1 models room (`ModelExhibit`): the scene's drag must not swipe. */
  grab: false,
  /** Cât a tras utilizatorul spre filmarea vecină, în timpul unui swipe: -1..1. */
  swipe: 0,
  reducedMotion: false,
  /** Pagina a fost deschisă cu `?debug`: fără legănare, ca două capturi la fel să iasă identice. */
  debug: false,
  /** Următorul `popstate` vine din închiderea foii 360° și nu trebuie să mute turul. */
  skipPop: false,
  /** Cadre desenate de la pornire; scripturile de test așteaptă după el. */
  frames: 0,
}

type TourState = {
  /** Oprirea cea mai apropiată de poziția de scroll. */
  stop: number
  /** Scroll-ul s-a așezat exact pe oprire. */
  settled: boolean
  /** Camera e într-un zbor pornit de un salt. */
  flying: boolean
  /** A apucat utilizatorul să rotească macheta. */
  hasOrbited: boolean
  /**
   * Filmarea curentă din fiecare sală. Numărul crește și scade fără limită, ca holograma
   * să alunece mereu în direcția gestului; pe ecran contează restul împărțirii la numărul de filmări.
   */
  recording: number[]
  /** Filmările pornesc fără sunet; utilizatorul îl pornește din card. */
  muted: boolean
  /** Utilizatorul a pus filmarea pe pauză. Se anulează când trece la altă filmare. */
  paused: boolean
  /** Sala evidențiată pe hartă (cursorul e pe pinul sau pe rândul ei din legendă). */
  hoverRoom: number | null
  /** Sala a cărei vedere reală 360° e deschisă (indice în `ROOMS`), altfel `null`. */
  real: number | null
  /** A photo (recording id) to open full size: set by a click on the print already in focus, read by its card. */
  fullRequest: string | null
  /** The plaster model (recording id) open in the full-size 3D viewer (`ui/ModelViewer.tsx`), or `null`. */
  modelView: string | null
  /** The red plan of what was built, laid over the old neighbourhood (the button in the time journey). */
  built: boolean
  /** "Moved churches" on today's city: their labels and highlights are shown. */
  churches: boolean
  /** The moved church whose panel is open (index in `CHURCHES`), or `null`. */
  church: number | null
  /** Starea scenei 3D: se încarcă, desenează, sau nu a putut porni (fără WebGL, eroare). */
  scene: 'loading' | 'ready' | 'failed'
}

type TourStore = TourState & {
  set: (patch: Partial<TourState>) => void
  stepRecording: (room: number, direction: 1 | -1) => void
  showRecording: (room: number, index: number) => void
}

/** Indicele filmării afișate, din poziția fără limită. */
export const wrapIndex = (position: number, count: number) => ((position % count) + count) % count

export const useTour = create<TourStore>((set) => ({
  stop: TODAY_STOP,
  settled: true,
  flying: false,
  hasOrbited: false,
  // A room that opens on an overview (the demolitions board) starts on the slide after it: photo 1.
  recording: ROOMS.map((room) => (room.recordings[0]?.overview ? 1 : 0)),
  muted: true,
  paused: false,
  hoverRoom: null,
  real: null,
  fullRequest: null,
  modelView: null,
  built: false,
  churches: false,
  church: null,
  scene: 'loading',
  set: (patch) => set(patch),
  stepRecording: (room, direction) =>
    set((state) => ({
      paused: false,
      recording: state.recording.map((p, i) => (i === room ? p + direction : p)),
    })),
  showRecording: (room, index) =>
    set((state) => {
      const count = ROOMS[room].recordings.length
      const position = state.recording[room]
      // Drumul cel mai scurt până la filmarea cerută, în oricare direcție.
      let delta = index - wrapIndex(position, count)
      if (delta > count / 2) delta -= count
      if (delta < -count / 2) delta += count
      return { paused: false, recording: state.recording.map((p, i) => (i === room ? p + delta : p)) }
    }),
}))

// Arriving in a room that has an overview (the demolitions board) goes straight to its first photo; coming back
// keeps the photo you were on.
useTour.subscribe((state, previous) => {
  if (state.stop === previous.stop) return
  const room = STOP_LIST[state.stop]?.room
  if (!room?.recordings[0]?.overview) return
  const index = ROOMS.indexOf(room)
  if (wrapIndex(state.recording[index], room.recordings.length) === 0) state.showRecording(index, 1)
})
