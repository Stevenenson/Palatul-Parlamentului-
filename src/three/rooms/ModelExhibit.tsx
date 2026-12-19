import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import {
  type Group,
  MathUtils,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SRGBColorSpace,
  type SpotLight,
  type Texture,
  TextureLoader,
} from 'three'
import type { RoomSpec } from '../../content/rooms'
import { stopOfRoom } from '../../content/stops'
import { swipeCancel } from '../../state/swipe'
import { live, useTour, wrapIndex } from '../../state/tour'
import { buildPlasterModel, createPlasterMaterial, FIT } from './plasterModels'

/** The plinth: a white block, as wide as a model may be, a little lower than eye height. */
export const PLINTH = { width: 0.95, height: 1.3 }

/** How fast the model turns on its own while nobody holds it (radians a second). */
const SPIN = 0.32
/** Radians per pixel of drag. */
const DRAG_TURN = 0.011
/** The photo's frame: the white mount around the print and the thin dark moulding around both (m). */
const MOUNT = 0.16
const MOULDING = 0.06
/** A spot over the plinth and one over the photo; at zero outside the room. */
const MODEL_SPOT = 26
const PHOTO_SPOT = 20

/**
 * Where things stand, relative to the room's floor centre. Wide screens: the photo on the back wall to the left, over
 * the room's panel, and the plinth in front of the wall in the middle, between the panel and the card. Narrow ones
 * (phones): the photo high on the wall, the plinth in front of it, its model just above the card.
 */
function layoutFor(room: RoomSpec, narrow: boolean) {
  const [hx, hy, hz] = room.hologram.at
  return narrow
    ? { photo: { x: 0, y: 3.85, z: hz, w: 4.6, h: 2.6 }, plinth: { x: 0, z: -6.3 } }
    : { photo: { x: hx, y: hy, z: hz, w: room.hologram.width, h: 2.65 }, plinth: { x: -0.95, z: -8.2 } }
}

type Piece = {
  id: string
  aspect: number
  texture: Texture
  photo: MeshBasicMaterial
  frame: MeshStandardMaterial
  mount: MeshStandardMaterial
}

/** The shortest distance from the slide position to slide `i`, counted around the ring of `count` slides. */
function ringDistance(position: number, i: number, count: number) {
  let d = (((position - i) % count) + count) % count
  if (d > count / 2) d -= count
  return d
}

/**
 * The 1:1 models room: on the back wall the archive photo of the slide in front, framed; on a white plinth in front
 * of it the plaster model of the same part, turning slowly. Changing the slide (the card, ← →, a swipe) fades the
 * photo across and swaps the model: the old one sinks into the plinth as the next rises. A drag on the model turns
 * it; a click opens it in the full-size viewer (`ui/ModelViewer.tsx`); a click on the photo opens the photo full
 * size (the card's dialog, through `fullRequest`).
 */
export function ModelExhibit({ room, index }: { room: RoomSpec; index: number }) {
  const group = useRef<Group>(null)
  const recordings = room.recordings
  const count = recordings.length
  const size = useThree((three) => three.size)
  const narrow = size.width / Math.max(1, size.height) < 0.8
  const layout = layoutFor(room, narrow)
  const [fx, fy, fz] = room.floor
  const top = fy + PLINTH.height

  // The photos: each with its own materials, so one can fade out while the next fades in.
  const [pieces, setPieces] = useState<Piece[]>([])
  useEffect(() => {
    const loader = new TextureLoader()
    const made = recordings.map((recording) => {
      const piece: Piece = {
        id: recording.id,
        aspect: 4 / 3,
        texture: null as unknown as Texture,
        photo: new MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false }),
        frame: new MeshStandardMaterial({ color: '#1d1e1f', roughness: 0.6, transparent: true, opacity: 0 }),
        mount: new MeshStandardMaterial({ color: '#f1efe9', roughness: 0.9, transparent: true, opacity: 0 }),
      }
      piece.texture = loader.load(recording.media.src, (texture) => {
        const image = texture.image as { width: number; height: number }
        if (image.height > 0) piece.aspect = image.width / image.height
        piece.photo.needsUpdate = true
      })
      piece.texture.colorSpace = SRGBColorSpace
      piece.photo.map = piece.texture
      return piece
    })
    setPieces(made)
    return () => {
      for (const piece of made) {
        piece.texture.dispose()
        piece.photo.dispose()
        piece.frame.dispose()
        piece.mount.dispose()
      }
    }
  }, [recordings])

  // The models, one per slide that has one, and the plinth.
  const plaster = useMemo(() => createPlasterMaterial(), [])
  const plinthMaterial = useMemo(() => new MeshStandardMaterial({ color: '#e6e3dd', roughness: 0.93 }), [])
  // An unseen block around the model takes the pointer, so it is easy to grab between balusters or under the arch.
  const hitMaterial = useMemo(() => new MeshBasicMaterial({ colorWrite: false, depthWrite: false }), [])
  const models = useMemo(() => recordings.map((recording) => (recording.model ? buildPlasterModel(recording.model) : null)), [recordings])
  useEffect(
    () => () => {
      for (const geometry of models) geometry?.dispose()
    },
    [models],
  )
  useEffect(
    () => () => {
      plaster.dispose()
      plinthMaterial.dispose()
      hitMaterial.dispose()
    },
    [plaster, plinthMaterial, hitMaterial],
  )

  const photoMeshes = useRef<(Group | null)[]>([])
  const modelMeshes = useRef<(Mesh | null)[]>([])
  const spinner = useRef<Group>(null)
  const state = useRef({ position: 0, power: 0, asleep: false, yaw: 0.5 })

  // A drag on the model turns it; window listeners, so the drag goes on when the pointer leaves the model.
  const grab = useRef<{ id: number; x: number; moved: number } | null>(null)
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const held = grab.current
      if (!held || event.pointerId !== held.id) return
      const dx = event.clientX - held.x
      held.x = event.clientX
      held.moved += Math.abs(dx)
      state.current.yaw += dx * DRAG_TURN
    }
    const onUp = (event: PointerEvent) => {
      if (grab.current?.id !== event.pointerId) return
      grab.current = null
      live.grab = false
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [])

  /** The slide in front, if the tour has settled in this room; `null` while it flies or is elsewhere. */
  const inFront = () => {
    const { stop, settled, flying, recording } = useTour.getState()
    if (stop !== stopOfRoom(index) || !settled || flying) return null
    return recordings[wrapIndex(Math.round(recording[index]), count)]
  }
  const grabModel = (event: ThreeEvent<PointerEvent>) => {
    if (!inFront() || event.button !== 0) return
    event.stopPropagation()
    // The scene's own drag in a room swipes to the next slide: not while the model is held.
    live.grab = true
    swipeCancel()
    grab.current = { id: event.pointerId, x: event.clientX, moved: 0 }
  }
  const clickModel = (event: ThreeEvent<MouseEvent>) => {
    const item = inFront()
    if (!item?.model || event.delta > 6) return
    event.stopPropagation()
    useTour.getState().set({ modelView: item.id })
  }
  const clickPhoto = (event: ThreeEvent<MouseEvent>) => {
    const item = inFront()
    if (!item || event.delta > 6) return
    event.stopPropagation()
    useTour.getState().set({ fullRequest: item.id })
  }

  // The hand over the photo, an open hand over the model; checked every frame, as in the halls (`Holograms`).
  const gl = useThree((three) => three.gl)
  const hover = useRef<'photo' | 'model' | null>(null)
  const cursor = useRef('')
  useFrame(() => {
    const want = grab.current ? 'grabbing' : hover.current && inFront() ? (hover.current === 'photo' ? 'pointer' : 'grab') : ''
    if (want === cursor.current) return
    cursor.current = want
    gl.domElement.style.cursor = want
  })

  // The spots: always mounted (a light that comes and goes recompiles every lit material), at zero away from here.
  const modelSpot = useRef<SpotLight>(null)
  const photoSpot = useRef<SpotLight>(null)
  const targets = useMemo(() => [new Object3D(), new Object3D()], [])
  useLayoutEffect(() => {
    targets[0].position.set(fx + layout.plinth.x, top + 0.4, fz + layout.plinth.z)
    targets[1].position.set(fx + layout.photo.x, fy + layout.photo.y, fz + layout.photo.z)
    for (const target of targets) target.updateMatrixWorld()
    if (modelSpot.current) modelSpot.current.target = targets[0]
    if (photoSpot.current) photoSpot.current.target = targets[1]
  }, [targets, fx, fy, fz, top, layout.plinth.x, layout.plinth.z, layout.photo.x, layout.photo.y, layout.photo.z])

  useFrame((_, delta) => {
    const s = state.current
    const dt = Math.min(delta, 0.1)
    const store = useTour.getState()
    const stop = stopOfRoom(index)
    const here = store.stop === stop && Math.abs(live.t - stop) < 0.3
    s.power = live.reducedMotion ? (here ? 1 : 0) : MathUtils.damp(s.power, here ? 1 : 0, 4.5, dt)
    if (modelSpot.current) modelSpot.current.intensity = MODEL_SPOT * s.power
    if (photoSpot.current) photoSpot.current.intensity = PHOTO_SPOT * s.power
    if (!here && s.power < 0.004) {
      if (!s.asleep) {
        s.asleep = true
        s.power = 0
        if (group.current) group.current.visible = false
      }
      return
    }
    s.asleep = false
    if (group.current) group.current.visible = true

    const target = store.recording[index] + (here ? live.swipe : 0)
    s.position = live.reducedMotion ? target : MathUtils.damp(s.position, target, 7, dt)
    if (Math.abs(s.position - target) < 0.0005) s.position = target
    if (!grab.current && !live.reducedMotion && !live.debug) s.yaw += SPIN * dt
    if (spinner.current) spinner.current.rotation.y = s.yaw

    for (let i = 0; i < count; i++) {
      // 1 for the slide in front, falling to 0 one slide away.
      const near = MathUtils.clamp(1 - Math.abs(ringDistance(s.position, i, count)), 0, 1)
      const piece = pieces[i]
      const photo = photoMeshes.current[i]
      if (piece && photo) {
        const fade = near * s.power
        piece.photo.opacity = fade
        piece.frame.opacity = fade
        piece.mount.opacity = fade
        photo.visible = fade > 0.002
        // The print fits the frame's box, keeping its own shape.
        const box = layout.photo
        const w = Math.min(box.w, box.h * piece.aspect)
        const h = w / piece.aspect
        photo.scale.set(w, h, 1)
      }
      const model = modelMeshes.current[i]
      if (model) {
        // The model in front stands on the plinth; the others have sunk into it, scaled down.
        const rise = MathUtils.smoothstep(near, 0.15, 1)
        model.visible = rise > 0.002
        model.scale.setScalar(Math.max(0.001, rise))
        model.position.y = (rise - 1) * 0.35
      }
    }
  })

  const plinthX = fx + layout.plinth.x
  const plinthZ = fz + layout.plinth.z
  const photoX = fx + layout.photo.x
  const photoY = fy + layout.photo.y
  const photoZ = fz + layout.photo.z

  return (
    <>
      <spotLight
        ref={modelSpot}
        position={[plinthX + 0.8, fy + room.size[1] - 0.4, plinthZ + 3.2]}
        angle={0.32}
        penumbra={0.7}
        decay={1.4}
        distance={0}
        intensity={0}
      />
      <spotLight
        ref={photoSpot}
        position={[photoX, fy + room.size[1] - 0.4, photoZ + 4.5]}
        angle={0.42}
        penumbra={0.6}
        decay={1.4}
        distance={0}
        intensity={0}
      />
      <group ref={group} visible={false}>
        <mesh position={[plinthX, fy + PLINTH.height / 2, plinthZ]} material={plinthMaterial} castShadow receiveShadow>
          <boxGeometry args={[PLINTH.width, PLINTH.height, PLINTH.width]} />
        </mesh>
        <group ref={spinner} position={[plinthX, top, plinthZ]}>
          {models.map(
            (geometry, i) =>
              geometry && (
                <mesh
                  key={recordings[i].id}
                  ref={(mesh) => {
                    modelMeshes.current[i] = mesh
                  }}
                  geometry={geometry}
                  material={plaster}
                  castShadow
                  visible={false}
                />
              ),
          )}
        </group>
        <mesh
          position={[plinthX, top + FIT.height / 2, plinthZ]}
          material={hitMaterial}
          onPointerDown={grabModel}
          onClick={clickModel}
          onPointerOver={() => (hover.current = 'model')}
          onPointerOut={() => (hover.current = null)}
        >
          <boxGeometry args={[FIT.across + 0.1, FIT.height, FIT.across + 0.1]} />
        </mesh>
        {pieces.map((piece, i) => (
          // A unit-sized print, scaled each frame to its photo's shape; the mount and moulding scale with it.
          <group
            key={piece.id}
            ref={(item) => {
              photoMeshes.current[i] = item
            }}
            position={[photoX, photoY, photoZ]}
            visible={false}
          >
            <mesh position={[0, 0, 0.03]} material={piece.photo} renderOrder={3} onClick={clickPhoto}
              onPointerOver={() => (hover.current = 'photo')}
              onPointerOut={() => (hover.current = null)}
            >
              <planeGeometry args={[1, 1]} />
            </mesh>
            <Frame mount={piece.mount} frame={piece.frame} />
          </group>
        ))}
      </group>
    </>
  )
}

/**
 * The mount and the moulding behind a unit print. The group is scaled to the print, so they are drawn as thin
 * borders that keep their width: each frame the parent's scale is divided out of their size.
 */
function Frame({ mount, frame }: { mount: MeshStandardMaterial; frame: MeshStandardMaterial }) {
  const back = useRef<Mesh>(null)
  const edge = useRef<Mesh>(null)
  useFrame(() => {
    const parent = back.current?.parent
    if (!parent || !back.current || !edge.current) return
    const sx = parent.scale.x
    const sy = parent.scale.y
    back.current.scale.set(1 + (MOUNT * 2) / sx, 1 + (MOUNT * 2) / sy, 1)
    edge.current.scale.set(1 + ((MOUNT + MOULDING) * 2) / sx, 1 + ((MOUNT + MOULDING) * 2) / sy, 1)
  })
  return (
    <>
      <mesh ref={back} position={[0, 0, 0.02]} material={mount} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={edge} position={[0, 0, 0.01]} material={frame} renderOrder={1}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  )
}
