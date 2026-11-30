import { useEffect, useRef, useState } from 'react'
import { CHURCHES } from '../content/churches'
import { TODAY_STOP } from '../content/stops'
import { useTour } from '../state/tour'
import { closeChurch, openChurch } from './churches'

const PHOTO_DIR = `${import.meta.env.BASE_URL}media/churches/`

/**
 * The panel of a moved church: its photo, what happened to it and where it stands, beside the 3D model (right
 * on wide screens, a sheet at the bottom on phones). The camera flies to the church as the panel slides in;
 * ← → go from church to church, Esc, ✕, a click on the model or a scroll close it.
 */
export function ChurchPanel() {
  const open = useTour((s) => s.church)
  /** The church shown: it stays while the panel slides out, so the content does not vanish first. */
  const [shown, setShown] = useState<number | null>(open)
  const [loaded, setLoaded] = useState<string | null>(null)
  const panel = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const wasOpen = useRef(false)

  if (open !== null && open !== shown) setShown(open)

  // The page knows a church is open: the title of the screen steps back for the close-up (see the CSS).
  useEffect(() => {
    const root = document.documentElement
    if (open !== null) root.dataset.church = ''
    else delete root.dataset.church
    return () => {
      delete root.dataset.church
    }
  }, [open])

  // Focus goes into the panel when it opens; `closeChurch` gives it back to the chip.
  useEffect(() => {
    if (open !== null && !wasOpen.current) heading.current?.focus({ preventScroll: true })
    wasOpen.current = open !== null
  }, [open])

  // Leaving today's city turns the moved churches off.
  useEffect(
    () =>
      useTour.subscribe((state, previous) => {
        if (state.stop !== previous.stop && state.stop !== TODAY_STOP && (state.churches || state.church !== null)) {
          useTour.getState().set({ churches: false, church: null })
        }
      }),
    [],
  )

  // While a church is open: keys step through them, and a scroll or a click on the model closes the panel first,
  // instead of moving the tour.
  useEffect(() => {
    if (open === null) return
    const step = (direction: number) => openChurch((open + direction + CHURCHES.length) % CHURCHES.length)
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Escape') closeChurch()
      else if (event.key === 'ArrowRight') step(1)
      else if (event.key === 'ArrowLeft') step(-1)
      else return
      event.preventDefault()
    }
    const outside = (event: Event) => !(event.target instanceof Node && panel.current?.contains(event.target))
    const onWheel = (event: WheelEvent) => {
      if (!outside(event) || event.ctrlKey) return
      event.preventDefault()
      closeChurch()
    }
    let touchY: number | null = null
    const onTouchStart = (event: TouchEvent) => {
      touchY = outside(event) ? event.touches[0].clientY : null
    }
    const onTouchMove = (event: TouchEvent) => {
      if (touchY === null || Math.abs(event.touches[0].clientY - touchY) < 12) return
      event.preventDefault()
      touchY = null
      closeChurch()
    }
    const canvas = document.querySelector('.stage canvas')
    let down: { x: number; y: number } | null = null
    const onDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY }
    }
    const onUp = (event: PointerEvent) => {
      if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) < 6) closeChurch()
      down = null
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    canvas?.addEventListener('pointerdown', onDown as EventListener)
    canvas?.addEventListener('pointerup', onUp as EventListener)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      canvas?.removeEventListener('pointerdown', onDown as EventListener)
      canvas?.removeEventListener('pointerup', onUp as EventListener)
    }
  }, [open])

  // A horizontal swipe on the panel goes to the next or previous church.
  const swipe = useRef<number | null>(null)

  if (shown === null) return null
  const church = CHURCHES[shown]
  const photo = PHOTO_DIR + church.photo.file
  const go = (direction: number) => openChurch((shown + direction + CHURCHES.length) % CHURCHES.length)

  return (
    <dialog
      ref={panel}
      className="churchpanel"
      open={open !== null}
      data-open={open !== null || undefined}
      aria-labelledby="church-name"
      onTouchStart={(event) => {
        swipe.current = event.touches[0].clientX
      }}
      onTouchEnd={(event) => {
        if (swipe.current === null) return
        const dx = event.changedTouches[0].clientX - swipe.current
        swipe.current = null
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1)
      }}
    >
      <div className="churchpanel__body" key={church.id}>
        <figure className="churchpanel__photo">
          <img
            src={photo}
            alt={church.photo.alt}
            data-loaded={loaded === photo || undefined}
            onLoad={() => setLoaded(photo)}
          />
          <figcaption>
            {church.photo.creditUrl ? <a href={church.photo.creditUrl}>{church.photo.credit}</a> : church.photo.credit}
          </figcaption>
        </figure>
        <p className="overline">{church.moved}</p>
        <h2 id="church-name" ref={heading} tabIndex={-1}>
          {church.name}
        </h2>
        <p className="churchpanel__address">{church.address}</p>
        {church.history.map((text) => (
          <p key={text.slice(0, 24)} className="churchpanel__text">
            {text}
          </p>
        ))}
        <p className="churchpanel__source">
          Source: <a href={church.source.url}>{church.source.title}</a>
        </p>
      </div>
      <div className="churchpanel__bar">
        <button type="button" className="icon-btn" aria-label="Previous church" onClick={() => go(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="churchpanel__count">
          {shown + 1} / {CHURCHES.length}
        </span>
        <button type="button" className="icon-btn" aria-label="Next church" onClick={() => go(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
        <button type="button" className="icon-btn churchpanel__close" aria-label="Close" onClick={() => closeChurch()}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </dialog>
  )
}
