/**
 * The trip planner: tap where you are and where you want to go, and it says where to walk, get on,
 * change and get off. A first version of the transit app on the phone in the game.
 */
import type { CSSProperties } from "react";
import type { Journey, Leg, Ride, Walk } from "../map/journey";
import type { Island } from "../map/types";
import { LIVERY } from "../traffic/ferries";
import { lineColour } from "../traffic/linecolours";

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

/** Minutes and seconds: "1:20". */
export const clock = (seconds: number): string => {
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
  train: "the train",
  ferry: "the ferry",
};
/** You go down or up to these. */
const STATIONS = new Set(["metro", "express", "train"]);

/** With less time left than this you have to hurry, in seconds. */
const TIGHT = 20;
/** Closer than this you are there already, in metres. */
const THERE = 8;

/** How much of the time before a ride goes to walking, and how much is left. */
function Gap({ walk, ride }: { walk: Walk; ride: Ride }) {
  const tight = ride.wait < TIGHT;
  const part = (100 * walk.seconds) / (walk.seconds + ride.wait);
  return (
    <>
      <span
        className="cod-gap"
        aria-hidden="true"
        data-tight={tight || undefined}
        style={{ "--walk": `${part.toFixed(1)}%` } as CSSProperties}
      />
      <span>
        {clock(walk.seconds)} to get there, <b>{clock(ride.wait)} to spare</b>
      </span>
      {tight && (
        <span className="cod-tight">Tight. The next one is {clock(ride.every)} later.</span>
      )}
    </>
  );
}

function OnFoot({
  leg,
  next,
  islands,
  end,
}: {
  leg: Walk;
  next?: Ride;
  islands: Island[];
  end: string;
}) {
  const { from, to } = leg;
  const system = next?.system ?? islands[to.island]?.transit.stops[to.stop]?.system;
  const bridge = from.island !== to.island;
  const change = from.stop >= 0 && to.stop >= 0 && !bridge;
  const stay = leg.metres < THERE;
  // From the street in front of a station you still take the stairs.
  const wait = STATIONS.has(system ?? "") ? "To the platform" : "Wait here";
  return (
    <>
      <strong>
        {change ? "Change" : stay ? (next ? wait : "You are there") : "Walk"}
        {bridge ? " over the bridge," : ""}
        {system && change ? ` to ${stay ? "the other line" : WORDS[system]}` : ""}
        {stay ? "" : change ? `, ${metres(leg.metres)}` : ` ${metres(leg.metres)}`}
      </strong>
      {next && <Gap walk={leg} ride={next} />}
      {/* On your way out of a station the exit counts, on your way in the entrance. */}
      {from.exit && (
        <span>
          Out by exit <b className="cod-exit">{from.exit}</b> {from.leads}
        </span>
      )}
      {!stay && (
        <span>
          To {to.stop < 0 ? end : to.name}
          {to.exit && (
            <>
              , in by <b className="cod-exit">{to.exit}</b>
            </>
          )}
        </span>
      )}
    </>
  );
}

function OnBoard({ leg }: { leg: Ride }) {
  return (
    <>
      <strong>
        {leg.title} <small>towards {leg.towards}</small>
      </strong>
      <span>
        On at <b>{leg.from.name}</b>
      </span>
      <span>
        Off at <b>{leg.to.name}</b>
        {leg.system === "ferry" ? "" : `, ${leg.stops} ${leg.stops === 1 ? "stop" : "stops"}`}
      </span>
    </>
  );
}

/**
 * All parts of a trip, one below the other. `at`: the one they are at now, when they are on their way. `end`: what the
 * place is called that they go to.
 */
export function Legs({
  journey,
  islands,
  at,
  end = "where you want to be",
  onLeg,
}: {
  journey: Journey;
  islands: Island[];
  at?: number;
  end?: string;
  onLeg: (leg: Leg) => void;
}) {
  return (
    <ol className="cod-legs">
      {journey.legs.map((leg, i) => {
        const lines = leg.kind === "ride" ? (islands[leg.island]?.transit.lines ?? []) : [];
        // The ferry is no line of an island, and has its own colour.
        const line = leg.kind === "ride" ? lines[leg.line] : undefined;
        const colour = line ? lineColour(line, lines) : leg.kind === "ride" ? LIVERY : null;
        const after = journey.legs[i + 1];
        const next = after?.kind === "ride" ? after : undefined;
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: a trip can pass the same stop twice
            key={`${i} ${leg.kind} ${leg.to.name}`}
            data-done={(at !== undefined && i < at) || undefined}
            aria-current={i === at ? "step" : undefined}
          >
            <button type="button" onClick={() => onLeg(leg)}>
              <i
                aria-hidden="true"
                data-kind={leg.kind}
                style={colour ? { background: css(colour) } : undefined}
              />
              <div>
                {leg.kind === "walk" ? (
                  <OnFoot leg={leg} next={next} islands={islands} end={end} />
                ) : (
                  <OnBoard leg={leg} />
                )}
              </div>
              {/* Before a ride: all the time you have until it leaves. */}
              <time>{clock(Math.round(leg.seconds) + Math.round(next?.wait ?? 0))}</time>
            </button>
          </li>
        );
      })}
    </ol>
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
