import type { CSSProperties } from 'react'
import { ROOMS, type RoomSpec } from '../content/rooms'
import { ARCHIVE } from '../content/stops'
import { toRoman } from '../content/roman'
import { useTour } from '../state/tour'
import { stopLink } from './links'
import { HISTORY_URL } from './pages'
import { PhotoStrip } from './PhotoStrip'
import { RecordingCard } from './RecordingCard'

/** The real halls only: a virtual room (the demolitions) stays out of the numbering and comes after them. */
const HALL_COUNT = ROOMS.filter((room) => !room.virtual).length

export function RoomSection({ room, index }: { room: RoomSpec; index: number }) {
  const titleId = `${room.id}-titlu`
  const place = room.virtual ? 'room' : 'hall'

  return (
    <section
      id={room.id}
      className={room.virtual ? 'stop room room--archive' : 'stop room'}
      aria-labelledby={titleId}
      style={{ '--accent': room.accent } as CSSProperties}
    >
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
          <dl className="facts facts--panel">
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
          </details>
          {/* The archive's rooms are not halls of the palace: the hall map leaves them out. */}
          {!room.virtual && (
            <a className="link" {...stopLink('harta')}>
              See the {place} on the map
            </a>
          )}
        </article>
        <RecordingCard room={room} index={index} />
      </div>
    </section>
  )
}
