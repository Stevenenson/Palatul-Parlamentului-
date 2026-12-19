import { lazy, Suspense, type CSSProperties } from 'react'
import { ROOMS, type RoomSpec } from '../content/rooms'
import { ARCHIVE } from '../content/stops'
import { toRoman } from '../content/roman'
import { useTour } from '../state/tour'
import { stopLink } from './links'
import { HISTORY_URL } from './pages'
import { PhotoStrip } from './PhotoStrip'
import { BoardNav } from './BoardNav'
import { RecordingCard } from './RecordingCard'
import { ConstructionSite } from './ConstructionSite'
// The full-size model viewer needs three.js: loaded only when a model is opened, not with the page's text.
const ModelViewer = lazy(() => import('./ModelViewer').then((module) => ({ default: module.ModelViewer })))
import { ExhibitNav } from './ExhibitNav'

/** The real halls only: a virtual room (the demolitions) stays out of the numbering and comes after them. */
const HALL_COUNT = ROOMS.filter((room) => !room.virtual).length

export function RoomSection({ room, index }: { room: RoomSpec; index: number }) {
  // The construction room is a section of its own: a model that grows while the page scrolls.
  if (room.id === 'constructia') return <ConstructionSite room={room} index={index} />
  return <HallSection room={room} index={index} />
}

function HallSection({ room, index }: { room: RoomSpec; index: number }) {
  const titleId = `${room.id}-titlu`
  const place = room.virtual ? 'room' : 'hall'
  // The demolitions board, with the 3D scene running: only the photos and the buttons on the board's discs. The panel
  // and the card step aside (they stay for screen readers' names and the full-size photo, and come back without WebGL).
  const failed = useTour((s) => s.scene === 'failed')
  const bare = room.hologram.kind === 'board' && !failed
  // The 1:1 models room, with the 3D scene running: the photo takes the middle and the plinth the panel's corner, so
  // the panel steps aside (kept for screen readers' name of the section; it comes back without WebGL).
  const exhibit = room.hologram.kind === 'plinth' && !failed
  const viewing = useTour((s) => !failed && room.recordings.some((item) => item.model && item.id === s.modelView))

  return (
    <section
      id={room.id}
      className={`stop room${room.virtual ? ' room--archive' : ''}${bare ? ' room--bare' : ''}${exhibit ? ' room--exhibit' : ''}`}
      aria-labelledby={titleId}
      style={{ '--accent': room.accent } as CSSProperties}
    >
      {/* Before the panel and the card, so the card's buttons stay the section's last stops for Tab. */}
      {exhibit && <ExhibitNav room={room} index={index} />}
      <div className="wrap room__grid">
        {room.streetView && (
          <div className="view">
            <div className="segmented glass" role="group" aria-label={`View of the hall: ${room.name}`}>
              <button type="button" aria-pressed="true">
                Model
              </button>
              <button
                type="button"
                className="view__real"
                aria-pressed="false"
                onClick={() => useTour.getState().set({ real: index })}
              >
                Real hall 360°
              </button>
            </div>
            <p className="view__note">The real images load from Google Street View.</p>
          </div>
        )}
        <article className="panel">
          <p className="panel__index">
            {room.virtual ? (
              <>
                The archive · file {ARCHIVE.indexOf(room) + 1} of {ARCHIVE.length}
              </>
            ) : (
              <>
                <span aria-hidden="true">
                  Hall {toRoman(index + 1)} of {toRoman(HALL_COUNT)}
                </span>
                <span className="sr-only">
                  Hall {index + 1} of {HALL_COUNT}
                </span>
              </>
            )}
          </p>
          <h2 id={titleId} tabIndex={-1}>
            {room.name}
          </h2>
          <p className="panel__note">{room.note}</p>
          {/* On the phone these two figures move into "About" (the copy below), so the card stays short. */}
          <dl className="facts facts--panel facts--lead">
            {room.facts.slice(0, 2).map((fact) => (
              <div key={fact.label} className="fact">
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
          {/* Restul stă pliat, ca panoul să lase sala la vedere. */}
          <details className="about">
            <summary>About the {place}</summary>
            <dl className="facts facts--panel facts--phone">
              {room.facts.slice(0, 2).map((fact) => (
                <div key={fact.label} className="fact">
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
            <p>{room.text}</p>
            {room.facts.length > 2 && (
              <dl className="facts facts--panel">
                {room.facts.slice(2).map((fact) => (
                  <div key={fact.label} className="fact">
                    <dt>{fact.label}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <PhotoStrip room={room} />
            {room.chapter && (
              <a className="link" href={`${HISTORY_URL}#${room.chapter}`}>
                Read the full chapter in the History
              </a>
            )}
            <a className="link about__map" {...stopLink('harta')}>
              See the {place} on the map
            </a>
          </details>
          <a className="link panel__map" {...stopLink('harta')}>
            See the {place} on the map
          </a>
        </article>
        <RecordingCard room={room} index={index} />
      </div>
      {viewing && (
        <Suspense fallback={null}>
          <ModelViewer room={room} />
        </Suspense>
      )}
      {bare && <BoardNav room={room} index={index} />}
    </section>
  )
}
