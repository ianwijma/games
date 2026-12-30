/**
 * What somebody sees in a car that fell in the water (feedback 357): that it sinks and how long they have, and the water that closes over
 * them. How it goes down is in `play/depths.ts`.
 */
import type { World } from "../play/world";

export type Sinking = NonNullable<World["sinking"]>;

/** The same box as for the police, because it is as urgent: see `law.tsx`. */
export function SinkLine({ sinking: { left, under } }: { sinking: Sinking }) {
  return (
    <>
      <div className="cod-under" data-deep={under || undefined} aria-hidden="true" />
      <p className="cod-law" data-kind={under ? "grip" : "water"} role="alert">
        <strong>{under ? "You are drowning!" : "Your car is sinking!"}</strong>
        <span>{under ? "Get out and swim up" : "Get out before it is under"}</span>
        <i>
          <i style={{ scale: `${Math.max(0, left)} 1` }} />
        </i>
      </p>
    </>
  );
}
