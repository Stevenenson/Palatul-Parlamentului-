import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { live } from '../../state/tour'
import { riseAt } from '../city/era'
import { buildPalace } from './buildPalace'
import { PALACE } from './massing'

/** Macheta palatului. Devine transparentă când turul intră în săli sau ajunge la hartă. */
export function Palace() {
  const palace = useMemo(() => buildPalace(), [])

  useEffect(() => () => palace.dispose(), [palace])

  useEffect(() => {
    if (!live.debug) return
    const tour = (window as unknown as { __tour?: Record<string, unknown> }).__tour
    if (tour) tour.palace = palace.group
  }, [palace])

  const gl = useThree((state) => state.gl)

  // Planul de sit schematic (piața și axul bulevardului) lasă locul străzilor adevărate cât se vede orașul.
  const site = useMemo(() => palace.group.getObjectByName('sit'), [palace])

  // In the time journey the palace is not there yet: it rises on the building site.
  const risen = useRef(-1)

  useFrame(() => {
    if (palace.update(live.solid, live.map)) gl.shadowMap.needsUpdate = true
    if (site) site.visible = live.city < 0.5
    const rise = riseAt(live.era)
    if (rise !== risen.current) {
      risen.current = rise
      palace.group.visible = rise > 0.004
      // Scaled from the ground up, not from the model's origin, so the palace grows out of the hill.
      const scale = Math.max(0.001, rise)
      palace.group.scale.y = scale
      palace.group.position.y = PALACE.ground * (1 - scale)
      gl.shadowMap.needsUpdate = true
    }
  })

  return <primitive object={palace.group} />
}
