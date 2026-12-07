import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, type Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three'
import { DEMOLITION_PHOTOS } from '../../content/demolitions'
import type { RoomSpec } from '../../content/rooms'
import { loadPastData } from '../../state/cityData'
import { live, useTour, wrapIndex } from '../../state/tour'
import { NARROW_WIDTH } from '../poses'
import { BOARD, createDemolitionBoard, printInScene } from './demolitionBoard'

const MEDIA = `${import.meta.env.BASE_URL}media/demolitions/`

type Built = { board: CanvasTexture; path: CanvasTexture; prints: { texture: CanvasTexture; margin: number }[] }

/**
 * The investigation board of the demolitions room, in place of a hologram: the board on the wall and, in front of
 * it, one mesh per print. The print of the card's current photo gets a red outline; on the overview slide, none.
 * The camera follows the same slides (`CameraRig`, `boardFocus`).
 */
export function DemolitionBoardMesh({ room, index }: { room: RoomSpec; index: number }) {
  const [built, setBuilt] = useState<Built | null>(null)
  const boardMaterial = useMemo(() => new MeshBasicMaterial({ color: '#1d1f22', toneMapped: false }), [])
  const outline = useMemo(() => new MeshBasicMaterial({ color: '#c0281f', toneMapped: false }), [])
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
        (print) => new MeshBasicMaterial({ map: print.texture, transparent: true, toneMapped: false, color: '#ece8e0' }),
      ) ?? [],
    [built],
  )
  const pathMaterial = useMemo(
    () => (built ? new MeshBasicMaterial({ map: built.path, transparent: true, depthWrite: false, toneMapped: false, color: '#ece8e0' }) : null),
    [built],
  )
  useEffect(() => () => printMaterials.forEach((material) => material.dispose()), [printMaterials])
  useEffect(() => () => pathMaterial?.dispose(), [pathMaterial])

  useEffect(() => {
    boardMaterial.map = built?.board ?? null
    boardMaterial.color.set(built ? '#e4e0d8' : '#1d1f22')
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
            >
              <planeGeometry args={[place.w + margin, place.h + margin]} />
            </mesh>
          )
        })}
    </group>
  )
}
