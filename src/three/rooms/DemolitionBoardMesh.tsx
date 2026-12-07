import { useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace } from 'three'
import { DEMOLITION_PHOTOS } from '../../content/demolitions'
import type { RoomSpec } from '../../content/rooms'
import { loadPastData } from '../../state/cityData'
import { live, useTour, wrapIndex } from '../../state/tour'
import { BOARD, createDemolitionBoard, type DemolitionBoard } from './demolitionBoard'

const MEDIA = `${import.meta.env.BASE_URL}media/demolitions/`

/**
 * The investigation board of the demolitions room, in place of a hologram. The print of the photo the card shows
 * is outlined in red; the card, its arrows and "full size" work as in the other rooms.
 */
export function DemolitionBoardMesh({ room, index }: { room: RoomSpec; index: number }) {
  const [board, setBoard] = useState<{ art: DemolitionBoard; texture: CanvasTexture } | null>(null)
  const material = useMemo(() => new MeshBasicMaterial({ color: '#e4e0d8', toneMapped: false }), [])

  useEffect(() => {
    let cancelled = false
    let texture: CanvasTexture | null = null
    // Phones get a smaller texture: the whole board is never on their screen at once at full size.
    const pixelsPerCm = window.matchMedia('(max-width: 700px)').matches ? 1.2 : 1.6
    loadPastData()
      .then((past) =>
        createDemolitionBoard(
          past,
          DEMOLITION_PHOTOS,
          DEMOLITION_PHOTOS.map((photo) => MEDIA + photo.file),
          pixelsPerCm,
        ),
      )
      .then((art) => {
        if (cancelled) return
        texture = new CanvasTexture(art.canvas)
        texture.colorSpace = SRGBColorSpace
        texture.anisotropy = 4
        setBoard({ art, texture })
      })
      .catch(() => {})
    return () => {
      cancelled = true
      texture?.dispose()
    }
  }, [])

  useEffect(() => {
    material.map = board?.texture ?? null
    material.color.set(board ? '#e4e0d8' : '#1d1f22')
    material.needsUpdate = true
    if (live.debug && board) {
      const tour = (window as unknown as { __tour?: Record<string, unknown> }).__tour
      if (tour) tour.board = { width: board.art.canvas.width, height: board.art.canvas.height }
    }
  }, [board, material])

  useEffect(() => () => material.dispose(), [material])

  useFrame(() => {
    if (!board) return
    const count = room.recordings.length
    const current = count ? wrapIndex(Math.round(useTour.getState().recording[index]), count) : -1
    if (board.art.highlight(current)) board.texture.needsUpdate = true
  })

  const [fx, fy, fz] = room.floor
  const [hx, hy, hz] = room.hologram.at
  const width = room.hologram.width
  const height = (width * BOARD.height) / BOARD.width
  return (
    <mesh position={[fx + hx, fy + hy + height / 2, fz + hz + 0.1]} rotation={[0, room.hologram.yaw, 0]} material={material}>
      <planeGeometry args={[width, height]} />
    </mesh>
  )
}
