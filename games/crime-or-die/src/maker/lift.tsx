/**
 * The lift: goes up and down through the floors of what is on the screen, and takes off everything above
 * the one you are on. And the sign that says which tram, train or bus the camera stays with.
 */
import type { Colour } from "../draw/solids";
import type { Storeys } from "../map/floors";

/** With more floors than this there is a number instead of a stripe for each. */
const STRIPES = 12;

export function Lift({
  storeys,
  value,
  onChange,
}: {
  storeys: Storeys[];
  value: string;
  onChange: (value: string) => void;
}) {
  const all = storeys.flatMap((of) => of.floors.map((floor) => ({ ...floor, of })));
  if (all.length < 2) return null;
  const at = Math.max(
    0,
    all.findIndex((f) => f.value === value),
  );
  const here = all[at];
  const floors = here?.of.floors ?? [];
  const step = (by: number, sign: string, label: string) => {
    const next = all[at + by];
    // Out of the metro to the street, or the other way: then the button says where it goes.
    const out = next && next.of !== here?.of ? next.of.name : null;
    return (
      <button
        type="button"
        aria-label={out ? `${label}, to: ${out}` : label}
        disabled={!next}
        onClick={() => next && onChange(next.value)}
      >
        {by < 0 && sign}
        {out && <small>{out}</small>}
        {by > 0 && sign}
      </button>
    );
  };
  return (
    <div className="cod-lift">
      {step(-1, "▲", "One floor up")}
      <p aria-live="polite">
        {here?.name}
        {floors.length > STRIPES ? (
          <small>
            {floors.findIndex((f) => f.value === value) + 1} of {floors.length}
          </small>
        ) : (
          floors.length > 1 && (
            <span aria-hidden="true">
              {floors.map((f) => (
                <i
                  key={f.value}
                  data-on={f === floors.find((o) => o.value === value) || undefined}
                />
              ))}
            </span>
          )
        )}
      </p>
      {step(1, "▼", "One floor down")}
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
