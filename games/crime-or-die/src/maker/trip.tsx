/**
 * The trip planner: tap where you are and where you want to go, and it says where to walk, get on,
 * change and get off. A first version of the transit app on the phone in the game. Both show those steps with `designer/legs.tsx`.
 */
import { clock, Legs } from "../designer/legs";
import type { Journey, Leg } from "../map/journey";
import type { Island } from "../map/types";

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
      {/* The times count down, so they are not read out by themselves. */}
      <div className="cod-board-body" aria-live={journey ? "off" : "polite"}>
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
            <Legs journey={journey} islands={islands} onLeg={onLeg} />
            {journey.legs.length > 1 && (
              <p className="cod-note cod-lost">
                For when you leave now, with the timetable of what drives on the map.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
