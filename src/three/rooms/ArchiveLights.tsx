import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { type Group, MathUtils, Object3D, type SpotLight } from 'three'
import { DEMOLITION_PHOTOS } from '../../content/demolitions'
import type { RoomSpec } from '../../content/rooms'
import { live, useTour, wrapIndex } from '../../state/tour'
import { mapInScene, printInScene } from './demolitionBoard'
import { MATERIALS } from './kit'

/** How far in front of the board the ceiling track runs, and how far below the ceiling the lamps hang (m). */
const TRACK_OUT = 9
const TRACK_DROP = 0.55
/** A lamp's light on its print, and a little more on the print the camera is on. */
const SPOT = 170
const SPOT_FOCUS = 1.15
/** Aim a little below each print's centre, so its typed caption gets as much light as the photo. */
const AIM_BELOW = 0.3
/** The 1911 map's lamp: weaker, enough to read it on the whole board. */
const MAP_SPOT = 0.45

/**
 * The demolitions room is kept dark (`Lights` dims everything in the archive): these are the lamps on a ceiling
 * track, one aimed at each print of the board, like the lights over the wall of a case being presented.
 * Always mounted and always visible (at zero outside the archive): hiding a light changes the shaders' light count
 * and would recompile every lit material mid-flight.
 */
export function ArchiveLights({ room, index }: { room: RoomSpec; index: number }) {
  // The 4 prints, then the map sheet.
  const places = useMemo(
    () => [
      ...DEMOLITION_PHOTOS.map((photo) => {
        const place = printInScene(photo, room)
        return { x: place.x, y: place.y - AIM_BELOW, z: place.z }
      }),
      mapInScene(room),
    ],
    [room],
  )
  const [fx, fy, fz] = room.floor
  const ceiling = fy + room.size[1]
  const trackZ = fz + room.hologram.at[2] + TRACK_OUT
  const lamps = places.map((place) => ({ x: place.x, y: ceiling - TRACK_DROP, z: trackZ }))
  const targets = useMemo(() => places.map(() => Object.assign(new Object3D(), { name: 'spot-target' })), [places])
  const lights = useRef<(SpotLight | null)[]>([])
  const cans = useRef<(Group | null)[]>([])
  const level = useRef(places.map(() => 0))

  useLayoutEffect(() => {
    places.forEach((place, i) => {
      targets[i].position.set(place.x, place.y, place.z)
      targets[i].updateMatrixWorld()
      const light = lights.current[i]
      if (light) light.target = targets[i]
      cans.current[i]?.lookAt(place.x, place.y, place.z)
    })
  }, [places, targets])

  useFrame((_, dt) => {
    const count = room.recordings.length
    const slide = count ? wrapIndex(Math.round(useTour.getState().recording[index]), count) : 0
    lights.current.forEach((light, i) => {
      if (!light) return
      const strength = i === DEMOLITION_PHOTOS.length ? MAP_SPOT : slide === i + 1 ? SPOT_FOCUS : 1
      level.current[i] = MathUtils.damp(level.current[i], SPOT * live.archive * strength, 4, dt)
      light.intensity = level.current[i] < 0.01 ? 0 : level.current[i]
    })
  })

  return (
    <group>
      {/* The track: one dark bar across the room, in front of the board. */}
      <mesh
        position={[fx + room.hologram.at[0], ceiling - TRACK_DROP + 0.25, trackZ]}
        material={MATERIALS.mount}
      >
        <boxGeometry args={[room.hologram.width - 2, 0.1, 0.12]} />
      </mesh>
      {lamps.map((lamp, i) => (
        <group key={i}>
          <group ref={(group) => void (cans.current[i] = group)} position={[lamp.x, lamp.y, lamp.z]}>
            {/* A small can, its lens facing the print. */}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={MATERIALS.mount}>
              <cylinderGeometry args={[0.16, 0.2, 0.5, 16]} />
            </mesh>
            <mesh position={[0, 0, 0.26]} material={MATERIALS.glow}>
              <circleGeometry args={[0.15, 16]} />
            </mesh>
          </group>
          <mesh position={[lamp.x, lamp.y + 0.13, lamp.z]} material={MATERIALS.mount}>
            <boxGeometry args={[0.05, 0.26, 0.05]} />
          </mesh>
          <spotLight
            ref={(light) => void (lights.current[i] = light)}
            position={[lamp.x, lamp.y, lamp.z]}
            intensity={0}
            angle={0.42}
            penumbra={0.7}
            distance={30}
            decay={2}
            color="#fff3df"
          />
          <primitive object={targets[i]} />
        </group>
      ))}
    </group>
  )
}
