/** The boards over the map: that of a stop, the trip planner, and the bar for who goes past the weak spots of the score. */
import type { Leg } from "../map/journey";
import type { City } from "../map/types";
import { type Picked, StopBoard } from "./board";
import { type Tour, TourBar } from "./scores";
import { type Trip, TripPanel } from "./trip";

export function Boards({
  city,
  board,
  trip,
  tour,
  onBoard,
  onStop,
  onTrip,
  onPlan,
  onLook,
  onTour,
}: {
  /** The map, once all of it is there. */
  city: City | null;
  board: Picked | null;
  trip: Trip | null;
  tour: Tour | null;
  onBoard: (board: null) => void;
  /** To another stop: the map goes along. */
  onStop: (picked: Picked) => void;
  /** Another end of the trip is next, or none at all. */
  onTrip: (trip: Trip | null) => void;
  /** A trip with other ends: how to go there. */
  onPlan: (trip: Trip) => void;
  /** Looks at a piece of the map that is so wide and high. */
  onLook: (x: number, y: number, wide: number, high: number) => void;
  /** To another spot of the score, or to none. */
  onTour: (at: number | null) => void;
}) {
  const island = board && city?.islands[board.island];
  const lookAt = ({ from, to }: Leg) => {
    const [wide, high] = [Math.abs(from.x - to.x), Math.abs(from.y - to.y)];
    const least = 260;
    const [x, y] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
    onLook(x, y, Math.max(wide, least), Math.max(high, least));
  };
  return (
    <>
      {board && island && (
        <StopBoard
          // A board of its own per stop, so it opens on its first line again.
          key={`${board.island} ${board.stop}`}
          island={island}
          stop={board.stop}
          onStop={(stop) => onStop({ island: board.island, stop })}
          onTrip={(end) => {
            const s = island.transit.stops[board.stop];
            if (!s) return;
            const spot = { x: s.x, y: s.y, name: s.name };
            const none = { from: null, to: null };
            onPlan({ ...none, [end]: spot, next: end === "from" ? "to" : "from" });
          }}
          onClose={() => onBoard(null)}
        />
      )}
      {trip && city && (
        <TripPanel
          trip={trip}
          islands={city.islands}
          onNext={(next) => onTrip({ ...trip, next })}
          onSwap={() =>
            onPlan({ from: trip.to, to: trip.from, next: trip.next === "from" ? "to" : "from" })
          }
          onLeg={lookAt}
          onClose={() => onTrip(null)}
        />
      )}
      {tour && <TourBar tour={tour} onGo={onTour} />}
    </>
  );
}
