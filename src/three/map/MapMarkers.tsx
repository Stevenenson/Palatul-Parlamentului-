import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BoxGeometry,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Vector3,
} from 'three'
import { ROOMS } from '../../content/rooms'
import { pinElements } from '../../state/pins'
import { live, useTour } from '../../state/tour'

/**
 * Harta 3D: conturul fiecărei săli, în culoarea ei, și poziția pe ecran a pinurilor.
 * Pinurile propriu-zise sunt linkuri din pagină (`ui/MapSection.tsx`); aici doar le
 * spunem unde să stea, proiectând centrul fiecărei săli prin camera scenei.
 */

const anchor = new Vector3()
const screenX = ROOMS.map(() => 0)
const screenY = ROOMS.map(() => 0)
const lifts = ROOMS.map(() => 0)
const shifts = ROOMS.map(() => 0)
/** Lățimile etichetelor, măsurate o dată pentru fiecare lățime de fereastră. */
const widths = ROOMS.map(() => 0)
let widthsFor = 0
const order = ROOMS.map((_, i) => i)
/** Dreptunghiurile etichetelor deja așezate în cadrul curent: stânga, dreapta, sus, jos. */
const placed = [...ROOMS, null].map(() => [0, 0, 0, 0])
/** Înălțimea tijei și a etichetei, în pixeli (aceleași valori ca în CSS). */
const LIFT = 34
const LABEL = 44
/** Labels stay below the top bar (by this margin) and inside the screen's sides. */
const BELOW_BAR = 10
const SIDE = 6

export function MapMarkers() {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)

  const outlines = useMemo(
    () =>
      ROOMS.map((room) => {
        const [w, h, d] = room.size
        const box = new BoxGeometry(w, h, d)
        const edges = new EdgesGeometry(box)
        box.dispose()
        const material = new LineBasicMaterial({ color: room.accent, transparent: true, opacity: 0 })
        const lines = new LineSegments(edges, material)
        lines.position.set(room.floor[0], room.floor[1] + h / 2, room.floor[2])
        lines.visible = false
        lines.renderOrder = 4
        return { lines, material }
      }),
    [],
  )

  useEffect(
    () => () => {
      for (const { lines, material } of outlines) {
        lines.geometry.dispose()
        material.dispose()
      }
    },
    [outlines],
  )

  useFrame(() => {
    const map = live.map
    const hovered = useTour.getState().hoverRoom
    ROOMS.forEach((room, i) => {
      const { lines, material } = outlines[i]
      material.opacity = map * (hovered === i ? 1 : 0.6)
      lines.visible = map > 0.02

      const pin = pinElements[i]
      if (!pin) return
      if (map < 0.02) {
        if (pin.style.visibility !== 'hidden') pin.style.visibility = 'hidden'
        return
      }
      // Pinul stă deasupra sălii, ca tija lui să coboare până în tavanul ei.
      anchor.set(room.floor[0], room.floor[1] + room.size[1], room.floor[2]).project(camera)
      screenX[i] = (anchor.x * 0.5 + 0.5) * size.width
      screenY[i] = (-anchor.y * 0.5 + 0.5) * size.height
      pin.style.visibility = 'visible'
      pin.style.opacity = String(MathUtils.smoothstep(map, 0.55, 1))
      pin.style.transform = `translate3d(${screenX[i].toFixed(1)}px, ${screenY[i].toFixed(1)}px, 0)`
    })
    if (map < 0.02) return

    // Etichetele nu au voie să se acopere: pornind de la pinul cel mai de jos, o etichetă
    // care ar călca peste una deja așezată urcă pe o tijă mai lungă.
    order.sort((a, b) => screenY[b] - screenY[a])
    let count = 0
    // The legend card is in the way too: labels keep off it where they can.
    const card = document.querySelector('#harta .panel')?.getBoundingClientRect()
    const barBottom = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 56
    const TOP = barBottom + BELOW_BAR
    const hasCard = Boolean(card && card.width > 0)
    if (card && hasCard) {
      const slot = placed[count++]
      slot[0] = card.left
      slot[1] = card.right
      slot[2] = card.top
      slot[3] = card.bottom
    }
    for (const i of order) {
      const pin = pinElements[i]
      if (!pin) continue
      if (widthsFor !== size.width || widths[i] === 0) {
        widths[i] = (pin.firstElementChild as HTMLElement).offsetWidth
      }
      const half = widths[i] / 2 + 5
      // Kept inside the screen's sides: the label slides along, its stem stays on the hall.
      const inside = MathUtils.clamp(screenX[i], SIDE + half, size.width - SIDE - half) - screenX[i]
      // The highest a label may go: its top under the top bar (never lower than the first step).
      // (A hall right under the bar gets a shorter stem than usual.)
      const highest = Math.max(10, screenY[i] - TOP - LABEL - 5)
      // A hall already under the card (a narrow screen) keeps its label close by, over the card, rather than on a long
      // stem across it.
      const under =
        card !== undefined &&
        hasCard &&
        screenX[i] > card.left &&
        screenX[i] < card.right &&
        screenY[i] > card.top &&
        screenY[i] < card.bottom
      const first = hasCard && under ? 1 : 0
      const clashes = (lift: number, shift: number) => {
        const x = screenX[i] + shift
        const top = screenY[i] - lift - LABEL - 5
        const bottom = screenY[i] - lift + 5
        for (let k = first; k < count; k++) {
          const other = placed[k]
          if (x - half < other[1] && x + half > other[0] && top < other[3] && bottom > other[2]) return true
        }
        return false
      }
      // First up on a longer stem, as far as the top bar allows; then, at that height, to one side or the other.
      let lift = Math.min(LIFT, highest)
      let shift = inside
      while (clashes(lift, shift) && lift + LABEL + 8 <= highest) lift += LABEL + 8
      if (clashes(lift, shift)) {
        const step = half * 2 + 4
        for (const way of [1, -1, 2, -2]) {
          const tried = MathUtils.clamp(screenX[i] + inside + way * step, SIDE + half, size.width - SIDE - half) - screenX[i]
          if (!clashes(lift, tried)) {
            shift = tried
            break
          }
        }
      }
      const slot = placed[count++]
      slot[0] = screenX[i] + shift - half
      slot[1] = screenX[i] + shift + half
      slot[2] = screenY[i] - lift - LABEL - 5
      slot[3] = screenY[i] - lift + 5
      if (Math.abs(shifts[i] - shift) > 0.5 || lifts[i] !== lift) {
        shifts[i] = shift
        pin.style.setProperty('--shift', `${shift.toFixed(1)}px`)
        // A label slid aside keeps its stem: a slanted line from the hall up to the label's middle.
        const rise = lift - 4
        pin.style.setProperty('--stem', `${Math.hypot(shift, rise).toFixed(1)}px`)
        pin.style.setProperty('--tilt', `${((Math.atan2(shift, rise) * 180) / Math.PI).toFixed(2)}deg`)
      }
      if (lifts[i] !== lift) {
        lifts[i] = lift
        pin.style.setProperty('--lift', `${lift}px`)
      }
    }
    widthsFor = size.width
  })

  return (
    <>
      {outlines.map(({ lines }, i) => (
        <primitive key={ROOMS[i].id} object={lines} />
      ))}
    </>
  )
}
