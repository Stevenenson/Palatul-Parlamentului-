import type { CSSProperties } from 'react'
import { HALLS, type RoomSpec } from '../content/rooms'
import { toRoman } from '../content/roman'
import { useTour } from '../state/tour'
import { stopLink } from './links'
import { PhotoStrip } from './PhotoStrip'
import { RecordingCard } from './RecordingCard'

export function RoomSection({ room, index }: { room: RoomSpec; index: number }) {
  const titleId = `${room.id}-titlu`

  return (
    <section
      id={room.id}
      className="stop room"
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
            {room.special ? (
              'Made for the tour'
            ) : (
              <>
                <span aria-hidden="true">
                  Hall {toRoman(index + 1)} of {toRoman(HALLS.length)}
                </span>
                <span className="sr-only">
                  Hall {index + 1} of {HALLS.length}
                </span>
              </>
            )}
          </p>
          <h2 id={titleId} tabIndex={-1}>
            {room.name}
          </h2>
          <p className="panel__note">{room.note}</p>
          {room.facts.length > 0 && (
          <dl className="facts facts--panel">
            {room.facts.slice(0, 2).map((fact) => (
              <div key={fact.label} className="fact">
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
          )}
          {/* Restul stă pliat, ca panoul să lase sala la vedere. */}
          <details className="about">
            <summary>{room.special ? 'About the room' : 'About the hall'}</summary>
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
          </details>
          {!room.special && (
            <a className="link" {...stopLink('harta')}>
              See the hall on the map
            </a>
          )}
        </article>
        <RecordingCard room={room} index={index} />
      </div>
    </section>
  )
}
