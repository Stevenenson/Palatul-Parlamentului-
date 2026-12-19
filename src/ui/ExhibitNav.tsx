import type { RoomSpec } from '../content/rooms'
import { exhibitButtons } from '../state/exhibitNav'
import { useTour, wrapIndex } from '../state/tour'

/** Marks a button as under the pointer, so the scene stops moving it (`ModelExhibit`). */
const hold = {
  onPointerEnter: (event: { currentTarget: HTMLElement }) => void (event.currentTarget.dataset.held = ''),
  onPointerLeave: (event: { currentTarget: HTMLElement }) => void delete event.currentTarget.dataset.held,
}

/**
 * The way from photo to photo in the 1:1 models room, on the wall: ← at the left edge of the frame, → at the right,
 * placed by the scene. They do what the card's arrows and the keyboard's ← → do.
 */
export function ExhibitNav({ room, index }: { room: RoomSpec; index: number }) {
  const position = useTour((s) => s.recording[index])
  const count = room.recordings.length
  const slide = wrapIndex(Math.round(position), count)
  const { stepRecording } = useTour.getState()
  const back = `Previous photo: ${room.recordings[wrapIndex(slide - 1, count)].title}`
  const next = `Next photo: ${room.recordings[wrapIndex(slide + 1, count)].title}`

  return (
    <nav className="exhibitnav" aria-label="Photos on the wall">
      <button
        type="button"
        {...hold}
        ref={(el) => void (exhibitButtons.back = el)}
        className="exhibitnav__step"
        aria-label={back}
        title={back}
        onClick={() => stepRecording(index, -1)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14.5 5.5 8 12l6.5 6.5" />
        </svg>
      </button>
      <button
        type="button"
        {...hold}
        ref={(el) => void (exhibitButtons.next = el)}
        className="exhibitnav__step"
        aria-label={next}
        title={next}
        onClick={() => stepRecording(index, 1)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9.5 5.5 16 12l-6.5 6.5" />
        </svg>
      </button>
    </nav>
  )
}
