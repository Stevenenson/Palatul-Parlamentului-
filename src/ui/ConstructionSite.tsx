import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { CONSTRUCTION_STAGES, stageImage } from '../content/construction'
import type { RoomSpec } from '../content/rooms'
import { ARCHIVE } from '../content/stops'
import { live, useTour, wrapIndex } from '../state/tour'

const COUNT = CONSTRUCTION_STAGES.length
/** Portrait screens get the building alone, with the photo below it; the same query picks the image. */
const PORTRAIT = '(max-aspect-ratio: 1/1)'

/** 0 below `a`, 1 above `b`, smooth in between. */
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Each stage holds for the first half of its stretch of scroll, then the next one fades in over it: the building
 * grows while the page scrolls. `p` runs from 0 (stage 1) to COUNT - 1 (the last stage).
 */
const opacityAt = (p: number, i: number) => (i === 0 ? 1 : smooth(0.5, 0.9, p - (i - 1)))
const stageAt = (p: number) => Math.min(COUNT - 1, Math.max(0, Math.floor(p + 0.3)))

/**
 * "The construction": a section taller than the screen (the tour stays in the room while it scrolls, see
 * `director.ts`). A sticky frame inside it shows the illustrated model; scrolling moves it through the five stages,
 * and the caption and the archive photo change with it. ← → (from the tour's keys) and the numbered steps move one
 * stage at a time by scrolling to it.
 */
export function ConstructionSite({ room, index }: { room: RoomSpec; index: number }) {
  const section = useRef<HTMLElement>(null)
  const layers = useRef<(HTMLImageElement | null)[]>([])
  const dialog = useRef<HTMLDialogElement>(null)
  const [stage, setStage] = useState(0)
  const [open, setOpen] = useState(false)
  const shown = useRef(0)
  const titleId = `${room.id}-titlu`

  const progress = () => {
    const el = section.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const extra = Math.max(1, rect.height - window.innerHeight)
    return Math.min(1, Math.max(0, -rect.top / extra)) * (COUNT - 1)
  }

  // Scroll drives the model: opacities every frame (no re-render), the stage only when it changes.
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const p = progress()
      layers.current.forEach((img, i) => {
        if (img) img.style.opacity = String(opacityAt(p, i))
      })
      const next = stageAt(p)
      if (next !== shown.current) {
        shown.current = next
        setStage(next)
        // Keeps the tour's slide in step, so ← → continue from the stage on screen.
        const state = useTour.getState()
        if (wrapIndex(state.recording[index], COUNT) !== next) state.showRecording(index, next)
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [index])

  const goTo = (i: number) => {
    const el = section.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const extra = Math.max(1, rect.height - window.innerHeight)
    // Into the hold of the stage, past the fade from the one before.
    const p = i === 0 ? 0 : Math.min(COUNT - 1, i + 0.1)
    const top = rect.top + window.scrollY + (extra * p) / (COUNT - 1)
    window.scrollTo({ top, behavior: live.reducedMotion ? 'auto' : 'smooth' })
  }

  // ← → step the tour's slide for this room (`CameraRig`): follow it by scrolling to that stage.
  const slide = useTour((s) => wrapIndex(s.recording[index], COUNT))
  const lastSlide = useRef(slide)
  useEffect(() => {
    // Only a change of the slide moves the page (not the first render), and only one the scroll did not make: a
    // scroll that changed the slide has already set `shown`.
    if (slide === lastSlide.current) return
    lastSlide.current = slide
    if (slide !== shown.current) goTo(slide)
  }, [slide])

  const current = CONSTRUCTION_STAGES[stage]
  const image = stageImage(stage + 1)
  const openPhoto = () => {
    setOpen(true)
    dialog.current?.showModal()
  }

  return (
    <section
      ref={section}
      id={room.id}
      className="stop room room--archive room--site"
      aria-labelledby={titleId}
      style={{ '--accent': room.accent, '--stages': COUNT } as CSSProperties}
    >
      <div className="site">
        <div className="site__model">
          {CONSTRUCTION_STAGES.map((item, i) => {
            const files = stageImage(i + 1)
            return (
              <picture key={item.id}>
                <source media={PORTRAIT} srcSet={files.phone} />
                <img
                  ref={(img) => {
                    layers.current[i] = img
                  }}
                  className="site__layer"
                  srcSet={`${files.medium} 1280w, ${files.wide} 1920w`}
                  sizes="100vw"
                  src={files.medium}
                  alt={i === stage ? `Illustrated model, stage ${i + 1} of ${COUNT}: ${item.model}` : ''}
                  aria-hidden={i === stage ? undefined : true}
                  loading={i < 2 ? 'eager' : 'lazy'}
                  decoding="async"
                  style={{ opacity: i === 0 ? 1 : 0 }}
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
              </span>{' '}
              {current.title}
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
                    aria-label={`Stage ${i + 1}: ${item.title}`}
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
          {current.photo} {current.credit}.
        </p>
        <form method="dialog" className="lightbox__bar">
          <button className="btn btn--primary">Close the photo</button>
        </form>
      </dialog>
    </section>
  )
}
