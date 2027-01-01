/** The steps of a trip, one below the other: where to walk, get on, change and get off. On the phone, and in the trip planner of the map maker. */
import type { CSSProperties } from "react";
import type { Journey, Leg, Ride, Walk } from "../map/journey";
import type { Island } from "../map/types";
import { LIVERY } from "../traffic/ferries";
import { lineColour } from "../traffic/linecolours";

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
