import type { CSSProperties } from "react";
import { ROOMS, type RoomSpec } from "../content/rooms";
import { ARCHIVE, HALLS } from "../content/stops";
import { toRoman } from "../content/roman";
import { useTour } from "../state/tour";
import { pinElements } from "../state/pins";
import { stopLink } from "./links";

/**
 * Harta sălilor: legenda din panou și pinurile de pe machetă duc în aceleași săli.
 * Pinurile sunt pentru mouse și atingere; din tastatură se folosește legenda, deci
 * pinurile sunt scoase din ordinea de Tab ca să nu apară fiecare sală de două ori.
 * Cifrele romane din legendă se regăsesc pe pinuri; pe ecrane înguste pinurile arată doar cifra.
 */
/** The archive's rooms are numbered 1, 2, 3; the halls keep their Roman numerals. */
function badge(room: RoomSpec) {
  return room.virtual
    ? String(ARCHIVE.indexOf(room) + 1)
    : toRoman(HALLS.indexOf(room) + 1);
}

export function MapSection() {
  const hovered = useTour((s) => s.hoverRoom);
  const hover = (room: number | null) =>
    useTour.getState().set({ hoverRoom: room });

  return (
    <section id="harta" className="stop map" aria-labelledby="harta-titlu">
      <div className="wrap room__grid">
        <div className="panel">
          <h2 id="harta-titlu" tabIndex={-1}>
            Map of the halls
          </h2>
          <p>
            Pick a room from the list or a pin on the model to go straight to
            it.
          </p>
          {[
            { title: "The archive", rooms: ARCHIVE },
            { title: "The halls", rooms: HALLS },
          ].map((group) => (
            <div key={group.title} className="legend__group">
              <h3 className="legend__title">{group.title}</h3>
              <ol className="legend">
                {group.rooms.map((room) => {
                  const i = ROOMS.indexOf(room);
                  return (
                    <li key={room.id}>
                      <a
                        className="legend__item"
                        data-hover={hovered === i || undefined}
                        style={{ "--accent": room.accent } as CSSProperties}
                        onPointerEnter={() => hover(i)}
                        onPointerLeave={() => hover(null)}
                        onFocus={() => hover(i)}
                        onBlur={() => hover(null)}
                        {...stopLink(room.id)}
                      >
                        <span
                          className={`legend__dot${room.virtual ? " legend__dot--archive" : ""}`}
                          aria-hidden="true"
                        >
                          {badge(room)}
                        </span>
                        <span className="legend__name">
                          {room.name}
                          {room.streetView && (
                            <span
                              className="badge"
                              title="Has a real 360° view"
                            >
                              360°
                            </span>
                          )}
                        </span>
                        <span className="legend__note">{room.note}</span>
                      </a>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </div>

      <div className="pins" aria-hidden="true">
        {ROOMS.map((room, i) => (
          <a
            key={room.id}
            ref={(el) => {
              pinElements[i] = el;
            }}
            className="pin"
            data-hover={hovered === i || undefined}
            style={{ "--accent": room.accent } as CSSProperties}
            tabIndex={-1}
            onPointerEnter={() => hover(i)}
            onPointerLeave={() => hover(null)}
            {...stopLink(room.id)}
          >
            <span className="pin__label">
              <span
                className={`pin__number${room.virtual ? " pin__number--archive" : ""}`}
              >
                {badge(room)}
              </span>
              <span className="pin__name">{room.name}</span>
            </span>
            <span className="pin__stem" />
            <span className="pin__dot" />
          </a>
        ))}
      </div>
    </section>
  );
}
