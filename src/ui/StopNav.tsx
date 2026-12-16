import { useTour } from '../state/tour'
import { STOP_LIST as STOPS } from '../content/stops'
import { stopLink } from './links'

/** Punctele din marginea ecranului: arată unde ești în tur și duc direct la orice oprire. */
export function StopNav() {
  const current = useTour((s) => s.stop)

  return (
    <>
      {/* Phone only (the dots don't fit there): one thin segment per stop under the top bar. Decorative: the menu
          and the headings already say where you are. */}
      <div className="stopbar" aria-hidden="true">
        {STOPS.map((stop, i) => (
          <span
            key={stop.id}
            className="stopbar__seg"
            data-state={i < current ? 'done' : i === current ? 'now' : undefined}
          />
        ))}
      </div>
      <nav className="stopnav" aria-label="Tour stops">
        <ol>
          {STOPS.map((stop, i) => (
            <li key={stop.id}>
              <a
                className="stopnav__item"
                aria-current={i === current ? 'step' : undefined}
                {...stopLink(stop.id)}
              >
                <span className="stopnav__label">{stop.label}</span>
                <span className="stopnav__dot" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </>
  )
}
