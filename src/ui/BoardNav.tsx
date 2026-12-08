import { useEffect } from 'react'
import type { RoomSpec } from '../content/rooms'
import { STOP_LIST } from '../content/stops'
import { DEMOLITION_PHOTOS } from '../content/demolitions'
import { boardButtons } from '../state/boardNav'
import { useTour, wrapIndex } from '../state/tour'

/**
 * The way along the demolitions board, on the board itself. On a photo: ← on the red pin of its left edge, → on the
 * pin of its right edge, where the string runs on (before the first photo and after the last, the whole board). On
 * the whole board: a button on each photo's numbered disc. The scene places them (`DemolitionBoardMesh`); the
 * keyboard's ← → do the same.
 */
/** Marks a button as under the pointer, so the scene stops moving it (`DemolitionBoardMesh`). */
const hold = {
  onPointerEnter: (event: { currentTarget: HTMLElement }) => void (event.currentTarget.dataset.held = ''),
  onPointerLeave: (event: { currentTarget: HTMLElement }) => void delete event.currentTarget.dataset.held,
}

export function BoardNav({ room, index }: { room: RoomSpec; index: number }) {
  const position = useTour((s) => s.recording[index])
  const count = room.recordings.length
  const slide = wrapIndex(Math.round(position), count)
  const { showRecording } = useTour.getState()
  const title = (i: number) => room.recordings[i]?.title ?? ''
  const last = DEMOLITION_PHOTOS.length
  const back = slide === 1 ? 'Back to the whole board' : `Previous photo: ${title(slide - 1)}`
  const next = slide === last ? 'Back to the whole board' : `Next photo: ${title(slide + 1)}`

  // Esc, at any moment on a photo, steps back to the whole board. An open full-size photo closes first (the
  // dialog takes that Esc itself); the next Esc then shows the board.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return
      const { stop, recording, showRecording: show } = useTour.getState()
      if (STOP_LIST[stop]?.room !== room) return
      if (wrapIndex(Math.round(recording[index]), room.recordings.length) === 0) return
      event.preventDefault()
      show(index, 0)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [room, index])

  return (
    <nav className="boardnav" aria-label="Photos on the board">
      <button
        type="button"
        {...hold}
        ref={(el) => void (boardButtons.back = el)}
        className="boardnav__step"
        aria-label={back}
        title={back}
        hidden={slide === 0}
        onClick={() => showRecording(index, slide - 1)}
      >
        <span aria-hidden="true">←</span>
      </button>
      <button
        type="button"
        {...hold}
        ref={(el) => void (boardButtons.next = el)}
        className="boardnav__step"
        aria-label={next}
        title={next}
        hidden={slide === 0}
        onClick={() => showRecording(index, slide === last ? 0 : slide + 1)}
      >
        <span aria-hidden="true">→</span>
      </button>
      {DEMOLITION_PHOTOS.map((_, i) => (
        <button
          key={i}
          type="button"
          {...hold}
          ref={(el) => void (boardButtons.discs[i] = el)}
          className="boardnav__disc"
          aria-label={`Photo ${i + 1}: ${title(i + 1)}`}
          title={title(i + 1)}
          hidden={slide !== 0}
          onClick={() => showRecording(index, i + 1)}
        >
          <span aria-hidden="true">{i + 1}</span>
        </button>
      ))}
    </nav>
  )
}
