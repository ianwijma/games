/** The signs of trams and trains: what comes here, and where the one they are in stops next. */
import type { HudNow, HudPart } from "../../designer/part";

/** "now", "40 s", "3 min". */
const waitText = (seconds: number) =>
  seconds < 1
    ? "now"
    : seconds < 60
      ? `${Math.ceil(seconds)} s`
      : `${Math.round(seconds / 60)} min`;

function NextStops({ seen: { ride } }: HudNow) {
  if (!ride) return null;
  return (
    <section className="cod-play-board" aria-label="Next stops">
      <ol>
        {ride.stops.map((s, i, all) => (
          // At the end of its line it turns round, and then the same stop comes twice.
          <li key={`${s.name} ${all.slice(0, i).filter((o) => o.name === s.name).length}`}>
            <span>{s.name}</span>
            <time>{waitText(s.seconds)}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}

export const NEXT_STOPS: HudPart = { id: "next stops", Show: NextStops };

function Departures({ seen: { board } }: HudNow) {
  if (!board) return null;
  return (
    <section className="cod-play-board" aria-label="Departures">
      <strong>{board.name}</strong>
      <ul>
        {board.list.slice(0, 5).map((d) => (
          <li key={`${d.title} ${d.towards}`}>
            <b style={{ background: `rgb(${d.colour.join(" ")})` }}>{d.title}</b>
            <span>{d.towards}</span>
            <time>{waitText(d.in)}</time>
            {d.via.length > 0 && <small>{d.via.join(" · ")}</small>}
          </li>
        ))}
      </ul>
      {board.list.length === 0 && (
        <span>{board.ends ? "Last stop. Get on at the other side" : "Nothing comes here now"}</span>
      )}
    </section>
  );
}
export const DEPARTURES: HudPart = { id: "departures", Show: Departures };
