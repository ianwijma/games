/**
 * The trip planner: tap where you are and where you want to go, and it says where to walk, get on,
 * change and get off. A first version of the transit app on the phone in the game.
 */
import { lineColour } from "../draw/transit";
import type { Island, Journey, Leg, TransitLine } from "../map/index";

export interface Spot {
  x: number;
  y: number;
  /** The name of the stop, when it is one. */
  name?: string;
}
export interface Trip {
  from: Spot | null;
  to: Spot | null;
  /** Which of the two the next tap on the map fills in. */
  next: "from" | "to";
  /** Null: no way there. Undefined: not both spots are known yet. */
  journey?: Journey | null;
}

const clock = (seconds: number): string => {
  const all = Math.max(1, Math.round(seconds));
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, "0")}`;
};
const metres = (m: number): string =>
  m >= 950 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`;
const css = ([r, g, b]: readonly [number, number, number]) => `rgb(${r}, ${g}, ${b})`;

const WORDS = {
  metro: "the metro",
  express: "the elevated train",
  tram: "the tram",
  bus: "the bus",
};

function Walk({ leg, islands }: { leg: Leg & { kind: "walk" }; islands: Island[] }) {
  const { from, to } = leg;
  const system = islands[to.island]?.transit.stops[to.stop]?.system;
  // On your way out of a station the exit counts, on your way in the entrance.
  const change = from.stop >= 0 && to.stop >= 0;
  return (
    <>
      <strong>
        {change ? "Change: walk" : "Walk"} {metres(leg.metres)}
        {system && change ? ` to ${WORDS[system]}` : ""}
      </strong>
      {from.exit && (
        <span>
          Out by exit <b className="cod-exit">{from.exit}</b> {from.leads}
        </span>
      )}
      <span>
        To {to.name}
        {to.exit && (
          <>
            , in by <b className="cod-exit">{to.exit}</b>
          </>
        )}
      </span>
    </>
  );
}

function Ride({ leg }: { leg: Leg & { kind: "ride" } }) {
  return (
    <>
      <strong>
        {leg.title} <small>towards {leg.towards}</small>
      </strong>
      <span>
        On at <b>{leg.from.name}</b>
      </span>
      <span>
        Off at <b>{leg.to.name}</b>, {leg.stops} {leg.stops === 1 ? "stop" : "stops"}
      </span>
    </>
  );
}

export function TripPanel({
  trip,
  islands,
  onNext,
  onSwap,
  onLeg,
  onClose,
}: {
  trip: Trip;
  islands: Island[];
  onNext: (which: "from" | "to") => void;
  onSwap: () => void;
  onLeg: (leg: Leg) => void;
  onClose: () => void;
}) {
  const { journey } = trip;
  const field = (which: "from" | "to", label: string) => {
    const spot = trip[which];
    const wanted = trip.next === which && (!trip.from || !trip.to);
    return (
      <button
        type="button"
        className="cod-end"
        aria-pressed={trip.next === which}
        onClick={() => onNext(which)}
      >
        <i data-end={which} aria-hidden="true" />
        <span>{label}</span>
        <b>{spot ? (spot.name ?? "A spot on the map") : wanted ? "Tap the map" : "Not chosen"}</b>
      </button>
    );
  };
  return (
    <section className="cod-board cod-trip" aria-label="Trip planner">
      <header>
        <div>
          <h2>Trip planner</h2>
          <p>Tap where you are, then where you want to go</p>
        </div>
        <button type="button" aria-label="Close the trip planner" onClick={onClose}>
          ✕
        </button>
      </header>
      <div className="cod-ends">
        <div>
          {field("from", "From")}
          {field("to", "To")}
        </div>
        <button type="button" aria-label="Turn the trip round" onClick={onSwap}>
          ⇅
        </button>
      </div>
      <div className="cod-board-body" aria-live="polite">
        {journey === null && (
          <p className="cod-note cod-lost">
            No way there. Pick spots on land, on islands that are joined.
          </p>
        )}
        {journey && (
          <>
            <p className="cod-time">
              <strong>{clock(journey.seconds)}</strong>
              {journey.onFoot !== null && journey.onFoot > journey.seconds + 1 && (
                <span>{clock(journey.onFoot)} on foot</span>
              )}
            </p>
            <ol className="cod-legs">
              {journey.legs.map((leg, i) => {
                const lines = leg.kind === "ride" ? (islands[leg.island]?.transit.lines ?? []) : [];
                const line = leg.kind === "ride" ? (lines[leg.line] as TransitLine) : null;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a trip can pass the same stop twice
                  <li key={`${i} ${leg.kind} ${leg.to.name}`}>
                    <button type="button" onClick={() => onLeg(leg)}>
                      <i
                        aria-hidden="true"
                        data-kind={leg.kind}
                        style={line ? { background: css(lineColour(line, lines)) } : undefined}
                      />
                      <div>
                        {leg.kind === "walk" ? (
                          <Walk leg={leg} islands={islands} />
                        ) : (
                          <Ride leg={leg} />
                        )}
                      </div>
                      <time>{clock(leg.seconds + (leg.kind === "ride" ? leg.wait : 0))}</time>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="cod-note cod-lost">
              Waiting is in it: about half of the time between two.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
