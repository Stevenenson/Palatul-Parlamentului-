import { useEffect, useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, MathUtils, type Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three'
import { DEMOLITION_PHOTOS } from '../../content/demolitions'
import { STOP_LIST } from '../../content/stops'
import type { RoomSpec } from '../../content/rooms'
import { loadPastData } from '../../state/cityData'
import { live, useTour, wrapIndex } from '../../state/tour'
import { NARROW_WIDTH } from '../poses'
import { boardButtons } from '../../state/boardNav'
import { BOARD, boardSpots, createDemolitionBoard, printInScene } from './demolitionBoard'

const MEDIA = `${import.meta.env.BASE_URL}media/demolitions/`

type Built = { board: CanvasTexture; path: CanvasTexture; prints: { texture: CanvasTexture; margin: number }[] }

/**
 * The investigation board of the demolitions room, in place of a hologram: the board on the wall and, in front of
 * it, one mesh per print. The print of the card's current photo gets a red outline; on the overview slide, none.
 * The camera follows the same slides (`CameraRig`, `boardFocus`).
 */
export function DemolitionBoardMesh({ room, index }: { room: RoomSpec; index: number }) {
  const [built, setBuilt] = useState<Built | null>(null)
  // Lit materials: the room is dark and the board shows where the spotlights fall (`ArchiveLights`).
  const boardMaterial = useMemo(() => new MeshStandardMaterial({ color: '#1d1f22', roughness: 0.95 }), [])
  const outline = useMemo(() => new MeshStandardMaterial({ color: '#c0281f', roughness: 0.8 }), [])
  const outlineMesh = useRef<Mesh>(null)

  useEffect(() => {
    let cancelled = false
    let made: Built | null = null
    // Phones get smaller textures; the prints stay sharp enough to fill the screen.
    const phone = window.matchMedia(`(max-width: ${NARROW_WIDTH}px)`).matches
    loadPastData()
      .then((past) =>
        createDemolitionBoard(
          past,
          DEMOLITION_PHOTOS,
          DEMOLITION_PHOTOS.map((photo) => MEDIA + photo.file),
          phone ? 1.2 : 1.6,
          phone ? 2.2 : 3,
        ),
      )
      .then((art) => {
        if (cancelled) return
        const texture = (canvas: HTMLCanvasElement) => {
          const t = new CanvasTexture(canvas)
          t.colorSpace = SRGBColorSpace
          t.anisotropy = 4
          return t
        }
        made = {
          board: texture(art.canvas),
          path: texture(art.path),
          prints: art.prints.map((print) => ({ texture: texture(print.canvas), margin: print.margin })),
        }
        setBuilt(made)
      })
      .catch(() => {})
    return () => {
      cancelled = true
      made?.board.dispose()
      made?.path.dispose()
      made?.prints.forEach((print) => print.texture.dispose())
    }
  }, [])

  const printMaterials = useMemo(
    () =>
      built?.prints.map(
        (print) => new MeshStandardMaterial({ map: print.texture, transparent: true, roughness: 0.9, color: '#ffffff' }),
      ) ?? [],
    [built],
  )
  const pathMaterial = useMemo(
    () => (built ? new MeshStandardMaterial({ map: built.path, transparent: true, depthWrite: false, roughness: 0.9 }) : null),
    [built],
  )
  useEffect(() => () => printMaterials.forEach((material) => material.dispose()), [printMaterials])
  useEffect(() => () => pathMaterial?.dispose(), [pathMaterial])

  useEffect(() => {
    boardMaterial.map = built?.board ?? null
    boardMaterial.color.set(built ? '#ffffff' : '#1d1f22')
    boardMaterial.needsUpdate = true
    if (live.debug && built) {
      const tour = (window as unknown as { __tour?: Record<string, unknown> }).__tour
      if (tour) tour.board = { width: built.board.image.width, height: built.board.image.height, prints: built.prints.length }
    }
  }, [built, boardMaterial])

  useEffect(
    () => () => {
      boardMaterial.dispose()
      outline.dispose()
    },
    [boardMaterial, outline],
  )

  const places = useMemo(() => DEMOLITION_PHOTOS.map((photo) => printInScene(photo, room)), [room])

  // A click on a print: another print → the camera follows the string to it; the print in focus → full size.
  const here = () => {
    const { stop, settled, flying } = useTour.getState()
    return settled && !flying && STOP_LIST[stop]?.room === room
  }
  const clickPrint = (event: ThreeEvent<MouseEvent>, i: number) => {
    // A drag (a swipe or a look around) is not a click.
    if (event.delta > 6 || !here()) return
    event.stopPropagation()
    const { recording, showRecording, set } = useTour.getState()
    const slide = i + 1
    if (wrapIndex(Math.round(recording[index]), room.recordings.length) === slide) set({ fullRequest: room.recordings[slide].id })
    else showRecording(index, slide)
  }
  // The hand over a print, on the canvas itself (its own `cursor: grab` would win over the page's). Checked every
  // frame: when the camera moves away under a still mouse, no pointer-out arrives.
  const gl = useThree((state) => state.gl)
  const hovered = useRef(-1)
  const pointing = useRef(false)
  useFrame(() => {
    const want = hovered.current >= 0 && here()
    if (want === pointing.current) return
    pointing.current = want
    gl.domElement.style.cursor = want ? 'pointer' : ''
  })
  useEffect(() => () => void (gl.domElement.style.cursor = ''), [gl])

  // For the tests: where print `n` is on the screen, to click it.
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)

  // The buttons over the board (`ui/BoardNav.tsx`) follow their places on the screen, only in this room: ← → on the
  // pins of the photo in view, or on the whole board the numbered discs.
  const spots = useMemo(() => boardSpots(DEMOLITION_PHOTOS, room), [room])
  const projected = useMemo(() => new Vector3(), [])
  useFrame(() => {
    const show = live.dark > 0.98 && STOP_LIST[useTour.getState().stop]?.room === room && Boolean(built)
    const count = room.recordings.length
    const slide = count ? wrapIndex(Math.round(useTour.getState().recording[index]), count) : 0
    const place = (button: HTMLElement | null, spot: { x: number; y: number; z: number } | undefined) => {
      if (!button) return
      let visible = show && Boolean(spot)
      if (visible && spot) {
        projected.set(spot.x, spot.y, spot.z).project(camera)
        // Kept on the screen, clear of the top bar, so the way on is always in reach.
        const x = Math.round(MathUtils.clamp((projected.x * 0.5 + 0.5) * size.width, 34, size.width - 34))
        const y = Math.round(MathUtils.clamp((-projected.y * 0.5 + 0.5) * size.height, 100, size.height - 34))
        // Moved only by whole pixels and only when its place changes. Under the pointer it holds still through small
        // shifts (Safari shows even a fraction of a pixel as a twitch); it follows when the camera really moves.
        const dx = Math.abs(x - Number(button.dataset.x ?? -999))
        const dy = Math.abs(y - Number(button.dataset.y ?? -999))
        const still = button.dataset.held !== undefined && dx < 6 && dy < 6
        if (!still && (dx >= 1 || dy >= 1)) {
          button.dataset.x = String(x)
          button.dataset.y = String(y)
          button.style.transform = `translate3d(${x}px, ${y}px, 0)`
        }
        visible = projected.z < 1
      }
      const state = visible ? 'visible' : 'hidden'
      if (button.style.visibility !== state) button.style.visibility = state
    }
    const photo = spots[slide - 1]
    place(boardButtons.back, photo?.left)
    place(boardButtons.next, photo?.right)
    spots.forEach((spot, i) => place(boardButtons.discs[i], slide === 0 ? spot.disc : undefined))
  })

  useEffect(() => {
    const tour = (window as unknown as { __tour?: Record<string, unknown> }).__tour
    if (!tour) return undefined
    tour.printOnScreen = (n: number) => {
      const p = new Vector3(places[n].x, places[n].y, places[n].z).project(camera)
      return { x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height }
    }
    return () => void delete tour.printOnScreen
  }, [camera, size, places])

  useFrame(() => {
    const mesh = outlineMesh.current
    if (!mesh) return
    const count = room.recordings.length
    const current = count ? wrapIndex(Math.round(useTour.getState().recording[index]), count) : 0
    // The first slide is the whole board; photo n is slide n.
    const place = room.recordings[current]?.overview ? null : places[current - 1]
    mesh.visible = Boolean(place && built)
    if (place) {
      mesh.position.set(place.x, place.y, place.z + 0.01)
      mesh.rotation.z = -place.tilt
      mesh.scale.set(place.w + 0.12, place.h + 0.12, 1)
    }
  })

  const [fx, fy, fz] = room.floor
  const [hx, hy, hz] = room.hologram.at
  const width = room.hologram.width
  const height = (width * BOARD.height) / BOARD.width
  const scale = width / BOARD.width
  return (
    <group>
      <mesh position={[fx + hx, fy + hy + height / 2, fz + hz + 0.1]} rotation={[0, room.hologram.yaw, 0]} material={boardMaterial}>
        <planeGeometry args={[width, height]} />
      </mesh>
      <mesh ref={outlineMesh} visible={false} material={outline}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      {pathMaterial && (
        // Drawn last and without depth: it is one big plane, and transparent planes are sorted by their centres, so
        // it could otherwise come first and hide the prints behind it.
        <mesh position={[fx + hx, fy + hy + height / 2, fz + hz + 0.14]} material={pathMaterial} renderOrder={2}>
          <planeGeometry args={[width, height]} />
        </mesh>
      )}
      {built &&
        places.map((place, i) => {
          const margin = built.prints[i].margin * scale * 2
          return (
            <mesh
              key={DEMOLITION_PHOTOS[i].file}
              position={[place.x, place.y, place.z + 0.02]}
              rotation={[0, 0, -place.tilt]}
              material={printMaterials[i]}
              renderOrder={1}
              onClick={(event) => clickPrint(event, i)}
              onPointerOver={() => (hovered.current = i)}
              onPointerOut={() => hovered.current === i && (hovered.current = -1)}
            >
              <planeGeometry args={[place.w + margin, place.h + margin]} />
            </mesh>
          )
        })}
    </group>
  )
}
