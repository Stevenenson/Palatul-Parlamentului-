import { useEffect } from 'react'
import { CHURCHES } from '../content/churches'
import { ALL_LABELS } from '../content/city'
import { PAST_SOURCE, PAST_TEXT, PLAN_1911, PORTMANTEAU } from '../content/past'
import { PALACE_FACTS } from '../content/rooms'
import { PALACE_STOP, STOP_LIST } from '../content/stops'
import { cityLabelElements } from '../state/cityLabels'
import { useTour } from '../state/tour'
import { closeChurch, openChurch } from './churches'
import { stopLink } from './links'

/**
 * Primul ecran: palatul văzut de sus, în oraș. Titlul stă sus, iar reperele din jur sunt
 * etichete așezate de scena 3D peste macheta orașului.
 */
export function Hero() {
  const failed = useTour((s) => s.scene === 'failed')

  return (
    <section id="oras" className="stop hero hero--city" aria-labelledby="titlu">
      <div className="wrap hero__grid">
        <div className="hero__head">
          <a className="ascend" {...stopLink('uranus')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 20V5M6 11l6-6 6 6" />
            </svg>
            Back in time: before the palace
          </a>
          <p className="overline">Today · Bucharest · 3D tour</p>
          <h1 id="titlu" tabIndex={-1}>
            Palace of the Parliament
            <span className="sr-only"> in Bucharest, in 3D</span>
          </h1>
          <p className="lead">First in the city, at the end of Unirii Boulevard. Then up close, hall by hall.</p>
          {failed && (
            <p className="notice">
              This browser can’t draw the 3D model. The texts about the halls and their list are below.
            </p>
          )}
        </div>

        <div className="hero__foot">
          <ChurchesControl />
          <a className="descend" {...stopLink('palat')}>
            Down to the palace
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4v15M6 13l6 6 6-6" />
            </svg>
          </a>
        </div>
      </div>

      <ChurchList />

      <a className="osm" href="https://www.openstreetmap.org/copyright">
        © OpenStreetMap
      </a>

      <div className="citylabels" aria-hidden="true">
        {ALL_LABELS.map((label, i) => {
          const church = label.era === 'church' ? CHURCHES.findIndex((c) => `church-${c.id}` === label.id) : -1
          return (
            <span
              key={label.id}
              ref={(el) => {
                cityLabelElements[i] = el
              }}
              className="citylabel"
              data-kind={label.era === 'plan' || label.era === 'church' ? label.era : undefined}
            >
              <span className="citylabel__dot" />
              {church >= 0 ? (
                // The same action as the chips below, which are the accessible way in; this one is for the pointer.
                <button
                  type="button"
                  tabIndex={-1}
                  className="citylabel__name"
                  onClick={(event) => openChurch(church, event.currentTarget)}
                >
                  <span className="citylabel__num">{church + 1}</span>
                  {label.name}
                </button>
              ) : (
                <span className="citylabel__name">{label.name}</span>
              )}
            </span>
          )
        })}
      </div>
    </section>
  )
}

/** A small church with an arrow: the icon of the moved churches. */
function MovedIcon() {
  return (
    <svg className="churches__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 4v3M7.5 5.5h3M5 20v-8l4-4 4 4v8zM8 20v-3a1 1 0 0 1 2 0v3M15 15h6M19 13l2 2-2 2" />
    </svg>
  )
}

/**
 * "Moved churches" on today's city: a toggle, and while it is on, one numbered chip per church. A chip (or the
 * church's name on the model) opens its panel; the camera flies to it.
 */
function ChurchList() {
  const on = useTour((s) => s.churches)
  const open = useTour((s) => s.church)
  if (!on) return null
  // A column on the left on wide screens, a row above the buttons on phones: off the churches' own labels.
  return (
    <ol className="churches__list" aria-label="Moved churches">
      {CHURCHES.map((church, i) => (
        <li key={church.id}>
          <button
            type="button"
            className="churches__chip"
            aria-pressed={open === i}
            onClick={(event) => (open === i ? closeChurch() : openChurch(i, event.currentTarget))}
          >
            <span className="churches__num" aria-hidden="true">
              {i + 1}
            </span>
            {church.name}
          </button>
        </li>
      ))}
    </ol>
  )
}

function ChurchesControl() {
  const on = useTour((s) => s.churches)
  const failed = useTour((s) => s.scene === 'failed')
  // While the mode is on, the page knows it: the screen's title steps back for the map (see the CSS).
  useEffect(() => {
    const root = document.documentElement
    if (on) root.dataset.churches = ''
    else delete root.dataset.churches
    return () => {
      delete root.dataset.churches
    }
  }, [on])
  if (failed) return null
  return (
    <div className="churches">
      <button
        type="button"
        className="churches__toggle"
        aria-pressed={on}
        onClick={() => useTour.getState().set({ churches: !on, church: null })}
      >
        <MovedIcon />
        Moved churches
      </button>
    </div>
  )
}

/** The red plan of what was built, over the old neighbourhood: off until the visitor asks for it. */
function BuiltToggle() {
  const built = useTour((s) => s.built)
  const failed = useTour((s) => s.scene === 'failed')
  if (failed) return null
  return (
    <div className="built">
      <button
        type="button"
        className="built__button"
        aria-pressed={built}
        onClick={() => useTour.getState().set({ built: !built })}
      >
        <span className="built__swatch" aria-hidden="true" />
        {built ? 'Hide what was built' : 'Show what was built'}
      </button>
      {built && (
        <ul className="built__key" aria-label="Key">
          <li>
            <span className="built__mark built__mark--hatch" aria-hidden="true" />
            Built 1984–today
          </li>
          <li>
            <span className="built__mark built__mark--limit" aria-hidden="true" />
            Area cleared (approx.)
          </li>
        </ul>
      )}
      <p className="built__credit">
        Idea: <a href={PORTMANTEAU.url}>portmanteau.ro</a> ({PORTMANTEAU.authors})
      </p>
    </div>
  )
}

/** The plan and the sources of the time journey, small, at the foot of its screens. */
function PastCredits() {
  return (
    <p className="pastcredit">
      <a href={PLAN_1911.url}>1911 city plan</a> · <a href={PAST_SOURCE.url}>{PAST_SOURCE.title}</a> ·{' '}
      <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
    </p>
  )
}

/** The first screen of the page, above where it opens: the Uranus neighbourhood before the palace. */
export function PastSection() {
  return (
    <section id="uranus" className="stop hero hero--city hero--past" aria-labelledby="uranus-titlu">
      <div className="wrap hero__grid">
        <div className="hero__head">
          <p className="overline">{PAST_TEXT.overline}</p>
          <h2 id="uranus-titlu" className="hero__title" tabIndex={-1}>
            {PAST_TEXT.title}
          </h2>
          <p className="lead">{PAST_TEXT.lead}</p>
          <p className="pastnote">{PAST_TEXT.note}</p>
        </div>
        <div className="hero__foot">
          <BuiltToggle />
          <a className="descend" {...stopLink('oras')}>
            On to today
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4v15M6 13l6 6 6-6" />
            </svg>
          </a>
          <PastCredits />
        </div>
      </div>
    </section>
  )
}

/** Al doilea ecran: macheta mare a palatului, pe care o poți roti, cu cifrele ei. */
export function PalaceSection() {
  const hasOrbited = useTour((s) => s.hasOrbited)
  const failed = useTour((s) => s.scene === 'failed')

  return (
    <section id="palat" className="stop hero hero--palace" aria-labelledby="palat-titlu">
      <div className="wrap hero__grid">
        <div className="hero__head">
          <p className="overline">The model</p>
          <h2 id="palat-titlu" className="hero__title" tabIndex={-1}>
            The palace, up close
          </h2>
          <p className="lead">
            Turn the model, then go down through the archive and four halls, and watch the videos in each.
          </p>
        </div>

        <div className="hero__foot">
          <div className="actions">
            {/* The stop after the palace: the archive's first room. */}
            <a className="btn btn--primary" {...stopLink(STOP_LIST[PALACE_STOP + 1].id)}>
              Start the tour
            </a>
            <a className="link" {...stopLink('harta')}>
              Map of the halls
            </a>
          </div>
          <dl className="facts hero__facts">
            {PALACE_FACTS.map((fact) => (
              <div key={fact.label} className="fact">
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="hint" data-done={hasOrbited || failed || undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12a8 4 0 0 0 16 0M4 12a8 4 0 0 1 16 0M17 15.5l3-3.5-4-1.5" />
          </svg>
          Drag to turn the model
        </p>
      </div>
    </section>
  )
}
