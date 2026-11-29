import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { ROOMS } from '../../content/rooms'
import { live } from '../../state/tour'
import { riseAt } from '../city/era'
import { buildRoom } from './buildRoom'

/**
 * Cele patru săli, așezate în interiorul palatului. Stau montate tot timpul: sunt
 * câteva mesh-uri fiecare, iar de pe hartă și din zbor trebuie să se vadă toate.
 * In the time journey, before the palace has finished rising, they are hidden with it.
 */
export function Rooms() {
  const rooms = useMemo(() => ROOMS.map(buildRoom), [])
  const group = useRef<Group>(null)

  useEffect(() => () => rooms.forEach((room) => room.dispose()), [rooms])

  useFrame(() => {
    if (group.current) group.current.visible = riseAt(live.era) >= 0.999
  })

  return (
    <group ref={group}>
      {rooms.map((room) => (
        <primitive key={room.group.name} object={room.group} />
      ))}
    </group>
  )
}
