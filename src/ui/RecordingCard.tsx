import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { RoomSpec } from '../content/rooms'
import { recordingVideos } from '../state/media'
import { swipeCancel, swipeEnd, swipeMove, swipeStart } from '../state/swipe'
import { useTour, wrapIndex } from '../state/tour'

const ICONS = {
  previous: 'M14.5 5.5 8 12l6.5 6.5',
  next: 'M9.5 5.5 16 12l-6.5 6.5',
  pause: 'M9 6v12M15 6v12',
  play: 'M8.5 5.5v13l10.5-6.5z',
  soundOn: 'M4 10v4h3l4 3.5v-11L7 10zM15 9.5a3.5 3.5 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10',
  soundOff: 'M4 10v4h3l4 3.5v-11L7 10zM16 9.5l5 5M21 9.5l-5 5',
  expand: 'M5 10V5h5M19 14v5h-5M5 5l6 6M19 19l-6-6',
  cube: 'M12 3.5 19.5 7.7v8.6L12 20.5l-7.5-4.2V7.7zM12 12l7.5-4.3M12 12v8.5M12 12 4.5 7.7',
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

/**
 * Playerul filmărilor dintr-o sală: spune ce arată holograma acum și o schimbă cu
 * săgeți, puncte, tastele stânga/dreapta sau cu un swipe pe card ori pe hologramă.
 */
export function RecordingCard({ room, index }: { room: RoomSpec; index: number }) {
  const position = useTour((s) => s.recording[index])
  const muted = useTour((s) => s.muted)
  const failed = useTour((s) => s.scene === 'failed')
  const paused = useTour((s) => s.paused)
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const count = room.recordings.length
  // Without the 3D scene there is no board to show: the overview slide gives way to the first photo.
  const at = wrapIndex(position, count)
  const current = failed && room.recordings[at].overview ? wrapIndex(at + 1, count) : at
  const recording = room.recordings[current]
  const { stepRecording, showRecording, set } = useTour.getState()
  const video = recording.media.kind === 'video' ? recording.media : null
  // The demolitions room speaks of photos; the halls keep their wording, also while their slides are test images.
  const noun = room.slides === 'photos' ? 'photo' : 'video'
  const Noun = noun === 'photo' ? 'Photo' : 'Video'
  // An overview slide (the whole board of the demolitions room) is not counted among the photos.
  const leading = room.recordings.findIndex((item) => !item.overview)
  const counted = room.recordings.filter((item) => !item.overview).length
  const label = (i: number) => (room.recordings[i].overview ? 'The board' : `${Noun} ${i - leading + 1} of ${counted}`)

  // Sunetul și pauza se aplică filmării chiar în click: Safari și iPhone opresc o filmare
  // căreia i se dă sunet în afara unui gest al utilizatorului.
  const toggleSound = () => {
    const element = recordingVideos.get(recording.id)
    if (element) {
      element.muted = !muted
      if (muted && !paused) void element.play().catch(() => {})
    }
    set({ muted: !muted })
  }
  const togglePause = () => {
    const element = recordingVideos.get(recording.id)
    if (element) {
      if (paused) void element.play().catch(() => {})
      else element.pause()
    }
    set({ paused: !paused })
  }

  // A click on the print already in focus (`DemolitionBoardMesh`), or on the video in a hologram (`Holograms`), asks
  // for it full size; the hologram's copy of a video pauses, as with the button.
  const fullRequest = useTour((s) => s.fullRequest)
  useEffect(() => {
    if (!fullRequest || fullRequest !== recording.id) return
    if (recording.media.kind === 'video') {
      recordingVideos.get(recording.id)?.pause()
      set({ fullRequest: null, paused: true })
    } else set({ fullRequest: null })
    setOpen(true)
    dialog.current?.showModal()
  }, [fullRequest, recording.id, recording.media.kind, set])

  // Filmarea mare, cu comenzile browserului: pauză, derulare, ecran complet, acces pentru cititoare de ecran.
  const openLarge = () => {
    recordingVideos.get(recording.id)?.pause()
    set({ paused: true })
    setOpen(true)
    dialog.current?.showModal()
  }

  // The full-size video's dialog sits inside this card, so its events bubble up here. They belong to the video's own
  // controls (play, timeline, volume, full screen): the swipe must neither capture the pointer nor read a drag
  // along the timeline as a swipe to the next video.
  const inDialog = (event: PointerEvent<HTMLElement>) => Boolean((event.target as HTMLElement).closest('dialog'))

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    // Butoanele rămân butoane (and the source link stays a link); gestul pornește doar de pe restul cardului.
    if (inDialog(event) || (event.target as HTMLElement).closest('button, a')) return
    if (swipeStart(event.clientX)) event.currentTarget.setPointerCapture(event.pointerId)
  }

  return (
    <section
      className="recording"
      aria-label={`${Noun}s from ${room.name}`}
      onPointerDown={onPointerDown}
      onPointerMove={(event) => {
        if (!inDialog(event)) swipeMove(event.clientX)
      }}
      onPointerUp={(event) => {
        if (!inDialog(event)) swipeEnd()
      }}
      onPointerCancel={(event) => {
        if (!inDialog(event)) swipeCancel()
      }}
    >
      <div className="recording__top">
        <p className="recording__count">{label(current)}</p>
        {recording.demo && <p className="tag">Test content</p>}
      </div>
      {/* Fără scenă 3D nu există hologramă: filmarea se vede direct în card. */}
      {failed &&
        !recording.overview &&
        (recording.media.kind === 'video' ? (
          <video
            key={recording.id}
            className="recording__media"
            src={recording.media.src}
            poster={recording.media.poster}
            controls
            playsInline
            preload="metadata"
          />
        ) : (
          <img className="recording__media" src={recording.media.src} alt="" />
        ))}
      {/* Cititorul de ecran anunță filmarea nouă cu titlu și descriere, nu doar numărul ei. */}
      <div aria-live="polite">
        <h3>{recording.title}</h3>
        {/* Without the 3D scene the 1:1 models have no model on screen: nothing is said about it then. */}
        {recording.who && !(failed && recording.model) && <p className="recording__who">{recording.who}</p>}
        {recording.text && (
          <p className="recording__text">
            {recording.text}
            {recording.model && !failed && ' Drag the model to turn it, click it to open it.'}
          </p>
        )}
        {recording.source && (
          <a className="link recording__source" href={recording.source.url} target="_blank" rel="noreferrer">
            Source: {recording.source.label}
          </a>
        )}
      </div>
      <div className="recording__controls">
        <button
          type="button"
          className="icon-btn round"
          aria-label={`Previous ${noun}`}
          onClick={() =>
            // Without the 3D scene the overview is skipped: step over it.
            failed && room.recordings[wrapIndex(at - 1, count)].overview
              ? showRecording(index, wrapIndex(at - 2, count))
              : stepRecording(index, -1)
          }
        >
          <Icon d={ICONS.previous} />
        </button>
        <ol className="dots">
          {room.recordings.map((item, i) =>
            // Without the 3D scene there is no board: its dot would only fall through to photo 1.
            failed && item.overview ? null : (
              <li key={item.id}>
                <button
                  type="button"
                  className={item.overview ? 'dot dot--overview' : 'dot'}
                  aria-label={`${item.overview ? 'The board' : `${Noun} ${i - leading + 1}`}: ${item.title}`}
                  aria-current={i === current ? 'true' : undefined}
                  onClick={() => showRecording(index, i)}
                />
              </li>
            ),
          )}
        </ol>
        <button
          type="button"
          className="icon-btn round"
          aria-label={`Next ${noun}`}
          onClick={() =>
            failed && room.recordings[at].overview ? showRecording(index, wrapIndex(at + 2, count)) : stepRecording(index, 1)
          }
        >
          <Icon d={ICONS.next} />
        </button>
        {!failed && (
          <span className="recording__video">
            {video && (
              <button
                type="button"
                className="icon-btn"
                aria-label={paused ? 'Play the video' : 'Pause'}
                onClick={togglePause}
              >
                <Icon d={paused ? ICONS.play : ICONS.pause} />
              </button>
            )}
            {/* O filmare fără pistă audio nu primește buton de sunet. */}
            {video && !video.silent && (
              <button
                type="button"
                className="icon-btn"
                aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
                onClick={toggleSound}
              >
                <Icon d={muted ? ICONS.soundOff : ICONS.soundOn} />
              </button>
            )}
            {/* The 1:1 models room: the plaster model on the plinth, in its full-size viewer (`ModelViewer`). */}
            {recording.model && (
              <button
                type="button"
                className="icon-btn"
                aria-label={`Turn the plaster model in 3D: ${recording.title}`}
                onClick={() => set({ modelView: recording.id })}
              >
                <Icon d={ICONS.cube} />
              </button>
            )}
            {!recording.overview && (
              <button type="button" className="icon-btn" aria-label={`Open the ${noun} full size`} onClick={openLarge}>
                <Icon d={ICONS.expand} />
              </button>
            )}
          </span>
        )}
      </div>

      <dialog
        ref={dialog}
        className="lightbox"
        aria-label={`${recording.title}, ${room.name}`}
        onClose={() => setOpen(false)}
      >
        {open &&
          (recording.media.kind === 'video' ? (
            <video src={recording.media.src} poster={recording.media.poster} controls autoPlay playsInline />
          ) : (
            <img src={recording.media.src} alt={recording.title} />
          ))}
        <form method="dialog" className="lightbox__bar">
          <button className="btn btn--primary">Close the {noun}</button>
        </form>
      </dialog>
    </section>
  )
}
