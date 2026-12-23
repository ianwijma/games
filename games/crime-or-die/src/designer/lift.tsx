/**
 * The lift: goes up and down through the floors of the map, and takes off everything above the one you
 * are on. And the sign that says which tram, train or bus the camera stays with.
 */
import type { Colour } from "../draw/solids";
import { floorOfLine, LEVELS, type Transit, titleOf } from "../map/index";

export interface Level {
  value: string;
  floor: number;
  name: string;
}

/** The floors this map has, from the top down. */
export function levelsOf(transit: Transit[]): Level[] {
  const has = (system: string) => transit.some((t) => t.lines.some((l) => l.system === system));
  const over = has("express");
  const halls = transit.some((t) => t.stations.some((s) => s.plan === "hall-below"));
  /** Per floor below the street: which lines run there. */
  const below = new Map<number, Set<string>>();
  for (const t of transit) {
    for (const line of t.lines) {
      if (line.system !== "metro") continue;
      const floor = floorOfLine(line, t.lines);
      const name = line.to === undefined ? titleOf(line) : "Island line";
      below.set(floor, (below.get(floor) ?? new Set()).add(name));
    }
  }
  return LEVELS.flatMap(({ value, floor, name }): Level[] => {
    if (floor === 3) return [{ value, floor, name: over ? name : "Street" }];
    if (floor >= 0) return over && (floor !== 1 || halls) ? [{ value, floor, name }] : [];
    if (floor === -1) return below.size > 0 ? [{ value, floor, name }] : [];
    const lines = below.get(floor);
    return lines ? [{ value, floor, name: [...lines].sort().join(", ") }] : [];
  });
}

export function Lift({
  levels,
  value,
  onChange,
}: {
  levels: Level[];
  value: string;
  onChange: (value: string) => void;
}) {
  if (levels.length < 2) return null;
  const at = Math.max(
    0,
    levels.findIndex((l) => l.value === value),
  );
  const go = (step: number) => {
    const next = levels[at + step];
    if (next) onChange(next.value);
  };
  return (
    <div className="cod-lift">
      <button type="button" aria-label="One floor up" disabled={at === 0} onClick={() => go(-1)}>
        ▲
      </button>
      <p aria-live="polite">
        {levels[at]?.name}
        <span aria-hidden="true">
          {levels.map((l, n) => (
            <i
              key={l.value}
              data-on={n === at || undefined}
              data-below={l.floor < 0 || undefined}
            />
          ))}
        </span>
      </p>
      <button
        type="button"
        aria-label="One floor down"
        disabled={at === levels.length - 1}
        onClick={() => go(1)}
      >
        ▼
      </button>
    </div>
  );
}

export interface Followed {
  name: string;
  route: string;
  colour: Colour;
}

export function FollowBar({ ride, onStop }: { ride: Followed; onStop: () => void }) {
  return (
    <section className="cod-follow" aria-label="Following">
      <b style={{ background: `rgb(${ride.colour.join()})` }}>{ride.name}</b>
      <p>
        {ride.route}
        <span>Touch the map to let go</span>
      </p>
      <button type="button" aria-label="Stop following" onClick={onStop}>
        ✕
      </button>
    </section>
  );
}
