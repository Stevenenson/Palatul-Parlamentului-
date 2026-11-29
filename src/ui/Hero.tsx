import { ALL_LABELS } from '../content/city'
import { PAST_SOURCE, PAST_TEXT, PLAN_1911, PORTMANTEAU, SITE_TEXT } from '../content/past'
import { PALACE_FACTS, ROOMS } from '../content/rooms'
import { cityLabelElements } from '../state/cityLabels'
import { useTour } from '../state/tour'
import { stopLink } from './links'
import { Meander } from './Meander'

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
          <a className="ascend" {...stopLink('santier')}>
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
          <Meander units={9} />
          <p className="lead">First in the city, at the end of Unirii Boulevard. Then up close, hall by hall.</p>
          {failed && (
            <p className="notice">
              This browser can’t draw the 3D model. The texts about the halls and their list are below.
            </p>
          )}
        </div>

        <div className="hero__foot">
          <a className="descend" {...stopLink('palat')}>
            Down to the palace
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4v15M6 13l6 6 6-6" />
            </svg>
          </a>
        </div>
      </div>

      <a className="osm" href="https://www.openstreetmap.org/copyright">
        © OpenStreetMap
      </a>

      <div className="citylabels" aria-hidden="true">
        {ALL_LABELS.map((label, i) => (
          <span
            key={label.id}
            ref={(el) => {
              cityLabelElements[i] = el
            }}
            className="citylabel"
          >
            <span className="citylabel__dot" />
            <span className="citylabel__name">{label.name}</span>
          </span>
        ))}
      </div>
    </section>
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
          <Meander units={9} />
          <p className="lead">{PAST_TEXT.lead}</p>
          <p className="pastnote">{PAST_TEXT.note}</p>
        </div>
        <div className="hero__foot">
          <BuiltToggle />
          <a className="descend" {...stopLink('santier')}>
            On to the building site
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

/** Between the past and today: the demolitions and the building site, 1983–1989. */
export function SiteSection() {
  return (
    <section id="santier" className="stop hero hero--city hero--past" aria-labelledby="santier-titlu">
      <div className="wrap hero__grid">
        <div className="hero__head">
          <p className="overline">{SITE_TEXT.overline}</p>
          <h2 id="santier-titlu" className="hero__title" tabIndex={-1}>
            {SITE_TEXT.title}
          </h2>
          <Meander units={9} />
          <p className="lead">{SITE_TEXT.lead}</p>
        </div>
        <div className="hero__foot">
          <dl className="facts hero__facts">
            {SITE_TEXT.facts.map((fact) => (
              <div key={fact.label} className="fact">
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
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
          <p className="lead">Turn the model, then go down through four halls and watch the videos in each.</p>
        </div>

        <div className="hero__foot">
          <div className="actions">
            <a className="btn btn--primary" {...stopLink(ROOMS[0].id)}>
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
