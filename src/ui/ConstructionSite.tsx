import { useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react'
import { CONSTRUCTION_STAGES, stageImage } from '../content/construction'
import type { RoomSpec } from '../content/rooms'
import { ARCHIVE } from '../content/stops'
import { swipeCancel, swipeEnd, swipeMove, swipeStart } from '../state/swipe'
import { useTour, wrapIndex } from '../state/tour'

const COUNT = CONSTRUCTION_STAGES.length
/** Portrait screens get the building alone, with the photo below it; the same query picks the image. */
const PORTRAIT = '(max-aspect-ratio: 1/1)'
const portraitQuery = window.matchMedia(PORTRAIT)
const onPortraitChange = (notify: () => void) => {
  portraitQuery.addEventListener('change', notify)
  return () => portraitQuery.removeEventListener('change', notify)
}

/**
 * Whether the screen is upright. Chosen in script, not with `<picture><source media>`: React sets the `<img>`'s
 * sources before it is inside the `<picture>`, so the browser fetched the landscape files too on every phone.
 */
function usePortrait() {
  return useSyncExternalStore(onPortraitChange, () => portraitQuery.matches)
}

/**
 * "The construction": one screen, like the other rooms, so a scroll goes straight on to the next room. The
 * illustrated model moves through its five stages with the numbered steps, ← → (the tour's keys) and a sideways
 * swipe on the model; the caption and the archive photo change with it. The stage is the tour's slide for this
 * room, so all three stay in step. Every layer up to the current stage is shown, stacked in order: going on, the
 * next stage fades in over the last; going back, the later ones fade out.
 */
export function ConstructionSite({ room, index }: { room: RoomSpec; index: number }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const stage = useTour((s) => wrapIndex(s.recording[index], COUNT))
  const portrait = usePortrait()
  const titleId = `${room.id}-titlu`

  const goTo = (i: number) => useTour.getState().showRecording(index, i)

  // A sideways drag on the model steps the stage (the same gesture as the videos in the halls); buttons stay buttons.
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button, a')) return
    if (swipeStart(event.clientX)) event.currentTarget.setPointerCapture(event.pointerId)
  }

  const current = CONSTRUCTION_STAGES[stage]
  const image = stageImage(stage + 1)
  const openPhoto = () => {
    setOpen(true)
    dialog.current?.showModal()
  }

  return (
    <section
      id={room.id}
      className="stop room room--archive room--site"
      aria-labelledby={titleId}
      style={{ '--accent': room.accent } as CSSProperties}
    >
      <div className="site">
        <div
          className="site__model"
          onPointerDown={onPointerDown}
          onPointerMove={(event) => swipeMove(event.clientX)}
          onPointerUp={swipeEnd}
          onPointerCancel={swipeCancel}
        >
          {CONSTRUCTION_STAGES.map((item, i) => {
            const files = stageImage(i + 1)
            return (
              <picture key={item.id}>
                <img
                  key={portrait ? 'phone' : 'wide'}
                  // `loading` before the sources: the attributes are set in this order, and a source set first starts
                  // the download before the image is known to be lazy.
                  loading={i < 2 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="site__layer"
                  sizes={portrait ? undefined : '100vw'}
                  srcSet={portrait ? undefined : `${files.medium} 1280w, ${files.wide} 1920w`}
                  src={portrait ? files.phone : files.medium}
                  alt={i === stage ? `Illustrated model, stage ${i + 1} of ${COUNT}: ${item.model}` : ''}
                  aria-hidden={i === stage ? undefined : true}
                  style={{ opacity: i <= stage ? 1 : 0 }}
                />
              </picture>
            )
          })}
          {CONSTRUCTION_STAGES.map(
            (item, i) =>
              item.detail && (
                <figure key={item.id} className="site__detail" data-on={i === stage ? '' : undefined} aria-hidden={i !== stage}>
                  <img src={item.detail.src} alt={i === stage ? item.detail.alt : ''} loading="lazy" decoding="async" />
                  <figcaption>{item.detail.caption}</figcaption>
                </figure>
              ),
          )}
        </div>

        <article className="site__card">
          <p className="panel__index">
            The archive · file {ARCHIVE.indexOf(room) + 1} of {ARCHIVE.length}
          </p>
          <h2 id={titleId} tabIndex={-1}>
            {room.name}
          </h2>
          <div className="site__now" aria-live="polite">
            <p className="site__step">
              <span>
                Stage {stage + 1} of {COUNT}
              </span>
            </p>
            <p className="site__text">{current.model}</p>
            <figure className="site__photo">
              <button type="button" className="site__thumb" onClick={openPhoto} aria-label={`Open the photo of stage ${stage + 1} full size`}>
                <img src={image.photo} alt="" />
              </button>
              {/* the credit is shown with the full-size photo only, to keep the card short */}
              <figcaption>{current.photo}</figcaption>
            </figure>
          </div>
          <div className="site__nav">
            <ol className="site__steps">
              {CONSTRUCTION_STAGES.map((item, i) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-label={`Stage ${i + 1}`}
                    aria-current={i === stage ? 'step' : undefined}
                    onClick={() => goTo(i)}
                  >
                    {i + 1}
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" className="link site__open" onClick={openPhoto}>
              Open the photo
            </button>
          </div>
          <p className="site__note">{room.text}</p>
        </article>
      </div>

      <dialog ref={dialog} className="lightbox" aria-label={`Photo of stage ${stage + 1}, ${room.name}`} onClose={() => setOpen(false)}>
        {open && <img src={image.photo} alt={current.photo} />}
        <p className="lightbox__caption">
          {current.photo}
          {current.credit && ` ${current.credit}.`}
        </p>
        <form method="dialog" className="lightbox__bar">
          <button className="btn btn--primary">Close the photo</button>
        </form>
      </dialog>
    </section>
  )
}
