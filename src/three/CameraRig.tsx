import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, type Fog, MathUtils, type PerspectiveCamera, Spherical, Vector3 } from 'three'
import { activeRoom, swipeCancel, swipeEnd, swipeMove, swipeStart } from '../state/swipe'
import { CHURCHES } from '../content/churches'
import { DEMOLITION_PHOTOS } from '../content/demolitions'
import { ROOMS } from '../content/rooms'
import { BOARD, printInScene } from './rooms/demolitionBoard'
import { live, useTour } from '../state/tour'
import { ZOOM_STEP, setZoom, zoom, zoomBy } from '../state/zoom'
import {
  type CityFrame,
  NARROW_WIDTH,
  STOPS,
  archiveAt,
  darkAt,
  blendPose,
  cityAt,
  eraAt,
  fovForAspect,
  framingAt,
  liftBetween,
  makePose,
  mapAt,
  poseAt,
  setCityFrame,
  solidAt,
  type Pose,
} from './poses'
import { PALACE } from './palace/massing'
import { PAPER } from './Lights'

/** The archive's dark: the warm paper of the tour drains to it as the camera reaches the demolitions. */
const ARCHIVE_GREY = new Color('#c9cac8')
/** The demolitions board's dark room. */
const ARCHIVE_DARK = new Color('#25262a')
const PAPER_COLOR = new Color(PAPER)

const FLIGHT_SECONDS = 2.6
const DRAG_YAW = 0.0052
const DRAG_PITCH = 0.0034
const KEY_YAW = 0.14
const PITCH_MIN = -0.55
const PITCH_MAX = 0.42
/** Limitele unghiului față de verticală pentru rotirea făcută de utilizator. */
const PHI_MIN = 0.2
const PHI_MAX = 1.5
const FAR = 4200
/** How long the camera takes to come from the whole board to a print, and back, in seconds. */
const BOARD_SECONDS = 1.1
/** How much of the free screen a print fills: of the height and width on wide screens, above the card on phones. */
// `lift` below 0 sets the print a little lower, under the top bar. Wide screens keep room at the sides for ← →.
const BOARD_FILL = { wide: { h: 0.76, w: 0.8, lift: -0.035 }, narrow: { h: 0.62, w: 0.9, lift: -0.03 } }
/** The whole board, with no panel or card in the way (the room shows only the board and its buttons). */
const WHOLE_FILL = { wide: { h: 0.8, w: 0.9, lift: -0.03 }, narrow: { h: 0.5, w: 0.94, lift: 0 } }

/** The demolitions room's board, and where its prints are in the scene (for the camera to follow the string). */
const BOARD_ROOM = ROOMS.findIndex((room) => room.hologram.kind === 'board')
const BOARD_PRINTS = BOARD_ROOM < 0 ? [] : DEMOLITION_PHOTOS.map((photo) => printInScene(photo, ROOMS[BOARD_ROOM]))
/** The whole board as one more "print", for the overview slide: framed the same way, so it all fits. */
const WHOLE_BOARD = (() => {
  if (BOARD_ROOM < 0) return null
  const room = ROOMS[BOARD_ROOM]
  const w = room.hologram.width + 0.4
  const h = (room.hologram.width * BOARD.height) / BOARD.width + 0.4
  const z = room.floor[2] + room.hologram.at[2] + 0.1
  return {
    x: room.floor[0] + room.hologram.at[0],
    y: room.floor[1] + room.hologram.at[1] + h / 2 - 0.2,
    z,
    w,
    h,
    /** Seen from the back of the room, at eye height, so the benches and the floor come into view. */
    distance: Math.min(22, room.floor[2] + room.size[2] / 2 - 1.2 - z),
    eye: room.floor[1] + 3.6,
  }
})()

/**
 * The camera on print `n` of the board: straight in front of it, as far as it takes for the print to fill the free
 * part of the screen (the framing puts the target beside the panel on wide screens, above the card on phones).
 */
function boardPose(n: number, fov: number, aspect: number, narrow: boolean, out: Pose) {
  const print = n < 0 && WHOLE_BOARD ? WHOLE_BOARD : BOARD_PRINTS[n]
  const fills = n < 0 ? WHOLE_FILL : BOARD_FILL
  const fill = narrow ? fills.narrow : fills.wide
  const tan = Math.tan(MathUtils.degToRad(fovForAspect(fov, aspect)) / 2)
  const distance = Math.max(print.h / fill.h, print.w / (fill.w * aspect)) / (2 * tan)
  // Aim a little below the print on wide screens, so it sits higher, clear of the card in the lower right.
  const below = fill.lift * 2 * tan * distance
  out.target.set(print.x, print.y - below, print.z)
  out.position.set(print.x, print.y - below, print.z + distance)
  out.fov = fov
  // The whole board: from further back and lower, looking slightly down, with a bench in the foreground.
  if (n < 0 && WHOLE_BOARD && distance < WHOLE_BOARD.distance) {
    out.position.set(WHOLE_BOARD.x, WHOLE_BOARD.eye, WHOLE_BOARD.z + WHOLE_BOARD.distance)
    out.target.set(WHOLE_BOARD.x, WHOLE_BOARD.y - 1.1, WHOLE_BOARD.z)
  }
}
const FAR_CITY = 9000
/** How long the camera takes to reach a church, and to come back, in seconds. */
const FOCUS_SECONDS = 1.3
/**
 * "Moved churches" on, none open: the camera pulls back to show all six, from the palace out to Olari. On wide
 * screens from the south, so they spread across the screen; on phones from the west, so they line up upwards.
 */
const OVERVIEW: Pose = { position: new Vector3(-2350, 2250, 1080), target: new Vector3(560, 0, 1080), fov: 30 }
const OVERVIEW_NARROW: Pose = { position: new Vector3(-1450, 2350, -700), target: new Vector3(560, 0, 1130), fov: 30 }

/** How steeply we look down at a church (sine of the angle). */
const FOCUS_DOWN = 0.55
const focusDirection = new Vector3()

/** The camera on a moved church: closer on wide screens, a bit further on phones (the sheet covers the bottom). */
function churchPose(index: number, narrow: boolean, out: Pose) {
  const church = CHURCHES[index]
  const [x, , z] = church.at
  const [north, east] = church.view
  // The church's own side (`view`), about 33° down.
  const flat = Math.hypot(north, east) || 1
  const across = Math.sqrt(1 - FOCUS_DOWN * FOCUS_DOWN)
  focusDirection.set((north / flat) * across, FOCUS_DOWN, (east / flat) * across)
  out.target.set(x, PALACE.ground + 8, z)
  out.position.copy(out.target).addScaledVector(focusDirection, (narrow ? 175 : 125) * (church.near ?? 1))
  out.fov = 30
}

type Flight = {
  to: number
  from: number
  k: number
  lift: number
  solid: number
  map: number
  city: number
  era: number
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const smooth = (x: number) => x * x * (3 - 2 * x)
const lastStop = STOPS.length - 1

/**
 * Mută camera după poziția din tur și adaugă peste ea rotirea făcută de utilizator.
 * Pe exterior și pe hartă se poate roti cu drag sau cu săgețile stânga/dreapta;
 * în săli camera doar urmărește discret cursorul, iar aceleași gesturi schimbă filmarea.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)

  const rig = useRef({
    pose: makePose(),
    from: makePose(),
    flight: null as Flight | null,
    yaw: 0,
    pitch: 0,
    zoom: 1,
    turned: 0,
    sway: 1,
    lookYaw: 0,
    lookPitch: 0,
    offset: new Vector3(),
    spherical: new Spherical(),
    framing: { cx: 0.5, cy: 0.5 },
    fov: 0,
    near: 0,
    far: 0,
    frame: null as CityFrame | null,
    cx: 0.5,
    cy: 0.5,
    view: [0, 0, 0, 0],
    /** Linear progress towards a church (0..1); `focusPose` glides from one church to the next. */
    focusK: 0,
    focusPose: makePose(),
    focusGoal: makePose(),
    focusIndex: -1,
    /** The same for the prints of the demolitions board. */
    boardK: 0,
    boardPose: makePose(),
    boardGoal: makePose(),
    boardIndex: -1,
    /** The last `--archive` written to the page, so the style is touched only when it changes. */
    archiveCss: -1,
    darkCss: -1,
  })

  useEffect(() => {
    const el = gl.domElement
    const r = rig.current
    // Pe touch, gestul vertical rămâne al paginii (scroll); cel orizontal rotește macheta.
    el.style.touchAction = 'pan-y'
    let pointer: number | null = null
    let swiping: number | null = null
    let x = 0
    let y = 0
    /** Degetele de pe ecran și ciupirea în curs: distanța și apropierea de la începutul ei. */
    const touches = new Map<number, { x: number; y: number }>()
    let pinch: { distance: number; zoom: number } | null = null
    const spread = () => {
      const [a, b] = [...touches.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }

    const canOrbit = () => {
      const { stop, settled, flying } = useTour.getState()
      return settled && !flying && STOPS[stop].kind !== 'room'
    }
    const noteTurn = (angle: number) => {
      r.turned += Math.abs(angle)
      // Abia după o rotire adevărată socotim că utilizatorul a prins ideea.
      if (r.turned > 0.06 && !useTour.getState().hasOrbited) useTour.getState().set({ hasOrbited: true })
    }
    const release = () => {
      pointer = null
      live.dragging = false
      delete el.dataset.dragging
      r.yaw = wrapAngle(r.yaw)
    }
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      if (event.pointerType === 'touch') {
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY })
        // Al doilea deget: rotirea se oprește și începe ciupirea.
        if (touches.size === 2 && canOrbit()) {
          if (pointer !== null) release()
          pinch = { distance: Math.max(1, spread()), zoom: zoom.target }
          return
        }
      }
      if (!canOrbit()) {
        // Într-o sală, drag-ul orizontal pe scenă trece la filmarea vecină (not while a plaster model is held).
        if (!live.grab && swipeStart(event.clientX)) {
          swiping = event.pointerId
          el.setPointerCapture(swiping)
        }
        return
      }
      pointer = event.pointerId
      x = event.clientX
      y = event.clientY
      el.setPointerCapture(pointer)
      live.dragging = true
      el.dataset.dragging = 'true'
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        live.pointerX = (event.clientX / window.innerWidth) * 2 - 1
        live.pointerY = (event.clientY / window.innerHeight) * 2 - 1
      }
      const touch = touches.get(event.pointerId)
      if (touch) {
        touch.x = event.clientX
        touch.y = event.clientY
        if (pinch && touches.size === 2) {
          // Degetele care se depărtează apropie macheta.
          setZoom((pinch.zoom * pinch.distance) / Math.max(1, spread()))
          return
        }
      }
      if (swiping === event.pointerId) {
        if (event.buttons === 0) {
          swiping = null
          swipeCancel()
        } else swipeMove(event.clientX)
        return
      }
      if (pointer !== event.pointerId) return
      // Dacă butonul s-a ridicat pe nevăzute sau turul a plecat de pe oprire, drag-ul se încheie.
      if (event.buttons === 0 || !canOrbit()) {
        release()
        return
      }
      const dx = event.clientX - x
      const dy = event.clientY - y
      x = event.clientX
      y = event.clientY
      r.yaw -= dx * DRAG_YAW
      noteTurn(dx * DRAG_YAW)
      if (event.pointerType !== 'touch') {
        r.pitch = MathUtils.clamp(r.pitch + dy * DRAG_PITCH, PITCH_MIN, PITCH_MAX)
      }
    }
    const onUp = (event: PointerEvent) => {
      if (touches.delete(event.pointerId) && touches.size < 2) pinch = null
      if (swiping === event.pointerId) {
        swiping = null
        if (event.type === 'pointercancel') swipeCancel()
        else swipeEnd()
      }
      if (pointer === event.pointerId) release()
    }
    /** Rotița cu Ctrl e gestul de ciupire de pe trackpad; rotița simplă rămâne a paginii. */
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey || !canOrbit()) return
      event.preventDefault()
      zoomBy(Math.exp(MathUtils.clamp(event.deltaY, -60, 60) * 0.012))
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      // A video, photo or model open full size keeps its keys (← → seek a video), as `director.ts` does.
      if (document.querySelector('dialog[open]')) return
      const target = event.target
      if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      if ((event.key === '+' || event.key === '=' || event.key === '-') && canOrbit()) {
        event.preventDefault()
        zoomBy(event.key === '-' ? 1 / ZOOM_STEP : ZOOM_STEP)
        return
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      if (!canOrbit()) {
        // În săli, săgețile schimbă filmarea.
        const room = activeRoom()
        if (room === null) return
        event.preventDefault()
        useTour.getState().stepRecording(room, event.key === 'ArrowRight' ? 1 : -1)
        return
      }
      event.preventDefault()
      const turn = event.key === 'ArrowLeft' ? KEY_YAW : -KEY_YAW
      r.yaw = wrapAngle(r.yaw + turn)
      noteTurn(turn)
    }

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [gl])

  useEffect(() => {
    if (!live.debug) return
    const tour = (window as unknown as { __tour?: Record<string, unknown> }).__tour
    if (!tour) return
    tour.cameraX = () => camera.position.x
    tour.camera = () => [camera.position.x, camera.position.y, camera.position.z]
    tour.cameraDistance = () => camera.position.distanceTo(rig.current.pose.target)
  }, [camera])

  useFrame((state, delta) => {
    const r = rig.current
    const dt = Math.min(delta, 0.1)
    const instant = live.reducedMotion
    live.frames += 1

    // Cadrul orașului depinde de lățimea ferestrei și de faptul că macheta lui există.
    const frame: CityFrame = live.cityFailed ? 'none' : size.width <= NARROW_WIDTH ? 'narrow' : 'wide'
    if (frame !== r.frame) {
      r.frame = frame
      setCityFrame(frame)
    }
    if (live.frames === 3) useTour.getState().set({ scene: 'ready' })

    // 1. Unde suntem în tur: fie într-un zbor pornit de un salt, fie pe traseul dat de scroll.
    if (live.flightTo !== null) {
      if (!r.flight || r.flight.to !== live.flightTo) {
        const to = STOPS[live.flightTo]
        const nearest = STOPS[Math.round(MathUtils.clamp(live.t, 0, lastStop))]
        r.from.position.copy(camera.position)
        r.from.target.copy(r.pose.target)
        r.from.fov = r.pose.fov
        r.flight = {
          to: live.flightTo,
          from: live.t,
          k: 0,
          lift: liftBetween(r.from, to.pose, nearest.kind === 'room' && to.kind === 'room'),
          solid: live.solid,
          map: live.map,
          city: live.city,
          era: live.era,
        }
        // Poziția de plecare conține deja rotirea utilizatorului.
        r.yaw = r.pitch = r.sway = r.lookYaw = r.lookPitch = 0
      }
      const flight = r.flight
      flight.k = instant ? 1 : Math.min(1, flight.k + dt / FLIGHT_SECONDS)
      blendPose(r.from, STOPS[flight.to].pose, flight.k, flight.lift, r.pose)
      const e = smooth(flight.k)
      live.t = MathUtils.lerp(flight.from, flight.to, e)
      live.solid = MathUtils.lerp(flight.solid, solidAt(flight.to), e)
      live.map = MathUtils.lerp(flight.map, mapAt(flight.to), e)
      live.city = MathUtils.lerp(flight.city, cityAt(flight.to), e)
      live.era = MathUtils.lerp(flight.era, eraAt(flight.to), e)
      if (flight.k >= 1) {
        live.t = flight.to
        live.flightTo = null
        r.flight = null
        useTour.getState().set({ flying: false })
      }
    } else {
      // Follows the scroll with a little lag, so wheel steps and trackpad flicks blend into one glide.
      live.t = instant ? live.tTarget : MathUtils.damp(live.t, live.tTarget, 4.5, dt)
      if (Math.abs(live.t - live.tTarget) < 1e-4) live.t = live.tTarget
      poseAt(live.t, r.pose)
      live.solid = solidAt(live.t)
      live.map = mapAt(live.t)
      live.city = cityAt(live.t)
      live.era = eraAt(live.t)
    }

    // The archive: the background and the fog turn grey, and dark at the demolitions board; the page follows the
    // dark through `--archive`.
    live.archive = archiveAt(live.t)
    live.dark = darkAt(live.t)
    const archive = Math.round(live.archive * 100) / 100
    const dark = Math.round(live.dark * 100) / 100
    if (archive !== r.archiveCss || dark !== r.darkCss) {
      r.archiveCss = archive
      r.darkCss = dark
      document.documentElement.style.setProperty('--archive', String(dark))
      // Past halfway the room is dark: the top bar and the stop dots turn light on dark.
      document.documentElement.toggleAttribute('data-archive', dark > 0.5)
      const fog = state.scene.fog as Fog | null
      for (const color of [state.scene.background instanceof Color ? state.scene.background : null, fog?.color]) {
        color?.lerpColors(PAPER_COLOR, ARCHIVE_GREY, archive).lerp(ARCHIVE_DARK, dark)
      }
    }

    // 1a. The overview of the moved churches, while the mode is on (and fading out as one is opened).
    const overview = live.churches
    if (overview > 0) {
      const o = size.width <= NARROW_WIDTH ? OVERVIEW_NARROW : OVERVIEW
      const k = MathUtils.smootherstep(overview, 0, 1)
      r.pose.position.lerp(o.position, k)
      r.pose.target.lerp(o.target, k)
      r.pose.fov = MathUtils.lerp(r.pose.fov, o.fov, k)
    }

    // 1b. A moved church in focus: the camera glides from the stop's frame to the church, and between churches.
    const wanted = useTour.getState().church
    const narrowFrame = size.width <= NARROW_WIDTH
    if (wanted !== null) {
      churchPose(wanted, narrowFrame, r.focusGoal)
      if (r.focusK === 0 || r.focusIndex === -1 || instant) {
        r.focusPose.position.copy(r.focusGoal.position)
        r.focusPose.target.copy(r.focusGoal.target)
      } else {
        r.focusPose.position.x = MathUtils.damp(r.focusPose.position.x, r.focusGoal.position.x, 3.2, dt)
        r.focusPose.position.y = MathUtils.damp(r.focusPose.position.y, r.focusGoal.position.y, 3.2, dt)
        r.focusPose.position.z = MathUtils.damp(r.focusPose.position.z, r.focusGoal.position.z, 3.2, dt)
        r.focusPose.target.x = MathUtils.damp(r.focusPose.target.x, r.focusGoal.target.x, 3.2, dt)
        r.focusPose.target.y = MathUtils.damp(r.focusPose.target.y, r.focusGoal.target.y, 3.2, dt)
        r.focusPose.target.z = MathUtils.damp(r.focusPose.target.z, r.focusGoal.target.z, 3.2, dt)
      }
      r.focusPose.fov = r.focusGoal.fov
      r.focusIndex = wanted
    }
    const focusTo = wanted !== null ? 1 : 0
    if (instant) r.focusK = focusTo
    else if (focusTo > r.focusK) r.focusK = Math.min(1, r.focusK + dt / FOCUS_SECONDS)
    else if (focusTo < r.focusK) r.focusK = Math.max(0, r.focusK - dt / FOCUS_SECONDS)
    if (r.focusK === 0) r.focusIndex = -1
    const focus = MathUtils.smootherstep(r.focusK, 0, 1)
    live.focus = focus
    if (focus > 0) {
      r.pose.position.lerp(r.focusPose.position, focus)
      r.pose.target.lerp(r.focusPose.target, focus)
      r.pose.fov = MathUtils.lerp(r.pose.fov, r.focusPose.fov, focus)
    }

    // 1c. The demolitions board: the first slide shows the whole board, then the camera follows the red string
    // from print to print, gliding along the wall.
    const boardStop = STOPS.findIndex((s) => s.room === ROOMS[BOARD_ROOM])
    // -1: away from the board; -2: the whole board (overview slide); 0..: a print.
    let printWanted = -1
    if (boardStop >= 0 && !r.flight && Math.abs(live.t - boardStop) < 0.3) {
      const room = ROOMS[BOARD_ROOM]
      const count = room.recordings.length
      const slide = ((Math.round(useTour.getState().recording[BOARD_ROOM]) % count) + count) % count
      printWanted = room.recordings[slide].overview ? -2 : slide - 1
    }
    if (printWanted !== -1 && printWanted < BOARD_PRINTS.length) {
      boardPose(printWanted, r.pose.fov, size.width / size.height, narrowFrame, r.boardGoal)
      if (r.boardK === 0 || r.boardIndex === -1 || instant) {
        r.boardPose.position.copy(r.boardGoal.position)
        r.boardPose.target.copy(r.boardGoal.target)
      } else {
        const k = 1 - Math.exp(-3.4 * dt)
        r.boardPose.position.lerp(r.boardGoal.position, k)
        r.boardPose.target.lerp(r.boardGoal.target, k)
      }
      r.boardPose.fov = r.boardGoal.fov
      r.boardIndex = printWanted
    }
    const boardTo = printWanted !== -1 ? 1 : 0
    if (instant) r.boardK = boardTo
    else if (boardTo > r.boardK) r.boardK = Math.min(1, r.boardK + dt / BOARD_SECONDS)
    else if (boardTo < r.boardK) r.boardK = Math.max(0, r.boardK - dt / BOARD_SECONDS)
    if (r.boardK === 0) r.boardIndex = -1
    const boardFocus = MathUtils.smootherstep(r.boardK, 0, 1)
    // For the tests: 1 only once the camera is close on a print, not on the whole board.
    live.boardFocus = printWanted >= 0 ? boardFocus : 0
    if (boardFocus > 0) {
      r.pose.position.lerp(r.boardPose.position, boardFocus)
      r.pose.target.lerp(r.boardPose.target, boardFocus)
    }

    // 2. Rotirea făcută de utilizator, valabilă doar cât stăm pe o oprire.
    const nearestIndex = Math.round(MathUtils.clamp(live.t, 0, lastStop))
    const stop = STOPS[nearestIndex]
    const atStop = !r.flight && Math.abs(live.t - nearestIndex) < 0.02
    // On a church the visitor can turn and zoom too, once the camera has arrived; while it flies, nothing on top.
    const orbitable = atStop && stop.kind !== 'room' && (focus === 0 || focus === 1)
    if (!orbitable && !live.dragging) {
      r.yaw = MathUtils.damp(r.yaw, 0, 5, dt)
      r.pitch = MathUtils.damp(r.pitch, 0, 5, dt)
      // Apropierea ține de oprirea pe care a fost cerută: la plecare, cadrul revine la cel al traseului.
      zoom.target = 1
    }
    r.zoom = instant ? zoom.target : MathUtils.damp(r.zoom, zoom.target, 7, dt)
    if (Math.abs(r.zoom - zoom.target) < 1e-4) r.zoom = zoom.target

    // Macheta se leagănă încet până când utilizatorul o apucă prima dată.
    const swayOn =
      atStop && stop.kind !== 'room' && stop.kind !== 'map' && !instant && !live.debug && !useTour.getState().hasOrbited
    r.sway = MathUtils.damp(r.sway, swayOn ? 1 : 0, 3, dt)
    const sway = Math.sin(state.clock.elapsedTime * 0.22) * 0.2 * r.sway

    // At the demolitions board the camera holds still: the buttons on the board stay where the pointer goes.
    const look = atStop && stop.kind === 'room' && !instant && live.dark < 0.5 ? 1 : 0
    r.lookYaw = MathUtils.damp(r.lookYaw, -live.pointerX * 0.1 * look, 3.5, dt)
    r.lookPitch = MathUtils.damp(r.lookPitch, live.pointerY * 0.035 * look, 3.5, dt)

    r.offset.subVectors(r.pose.position, r.pose.target)
    r.spherical.setFromVector3(r.offset)
    r.spherical.theta += r.yaw + sway + r.lookYaw
    r.spherical.radius *= r.zoom
    // Limitele se aplică doar rotirii utilizatorului: unghiul de bază al opririi rămâne cel din date.
    const phi = r.spherical.phi
    r.spherical.phi =
      MathUtils.clamp(phi - r.pitch, Math.min(phi, PHI_MIN), Math.max(phi, PHI_MAX)) - r.lookPitch
    r.offset.setFromSpherical(r.spherical)
    camera.position.copy(r.pose.target).add(r.offset)
    camera.lookAt(r.pose.target)

    // 3. Obiectiv și planuri de tăiere.
    const aspect = size.width / size.height
    const fov = fovForAspect(r.pose.fov, aspect)
    const near = MathUtils.clamp(r.offset.length() * 0.02, 0.2, 6)
    // Orașul se întinde mult mai departe decât palatul; în săli, un plan îndepărtat apropiat ține adâncimea precisă.
    const far = live.city > 0 ? FAR_CITY : FAR
    if (Math.abs(fov - r.fov) > 0.01 || Math.abs(near - r.near) > 0.01 || far !== r.far) {
      r.fov = fov
      r.near = near
      r.far = far
      camera.fov = fov
      camera.near = near
      camera.far = far
      camera.updateProjectionMatrix()
    }

    // 4. Subiectul stă decalat față de centru, ca să lase loc textului.
    framingAt(r.flight ? r.flight.to : live.t, size.width, r.framing)
    // In the overview the title is hidden (see the CSS): the map takes the middle of the screen.
    if (overview > 0) {
      r.framing.cy = MathUtils.lerp(r.framing.cy, narrowFrame ? 0.4 : 0.52, overview)
      if (narrowFrame) r.framing.cx = MathUtils.lerp(r.framing.cx, 0.4, overview)
    }
    // With a church open, the panel takes the right side (or the bottom on phones): the church moves aside.
    if (focus > 0) {
      r.framing.cx = MathUtils.lerp(r.framing.cx, narrowFrame ? 0.5 : 0.36, focus)
      r.framing.cy = MathUtils.lerp(r.framing.cy, narrowFrame ? 0.27 : 0.5, focus)
    }
    r.cx = instant ? r.framing.cx : MathUtils.damp(r.cx, r.framing.cx, 4, dt)
    r.cy = instant ? r.framing.cy : MathUtils.damp(r.cy, r.framing.cy, 4, dt)
    const offsetX = Math.round((0.5 - r.cx) * size.width)
    const offsetY = Math.round((0.5 - r.cy) * size.height)
    const view = r.view
    if (view[0] !== size.width || view[1] !== size.height || view[2] !== offsetX || view[3] !== offsetY) {
      view[0] = size.width
      view[1] = size.height
      view[2] = offsetX
      view[3] = offsetY
      camera.setViewOffset(size.width, size.height, offsetX, offsetY, size.width, size.height)
    }
  })

  return null
}
