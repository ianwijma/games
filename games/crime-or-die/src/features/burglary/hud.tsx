/** What somebody found in a room of a hotel, for a moment in the middle of the screen. */
import type { HudNow, HudPart } from "../../designer/part";

function RoomHaul({ seen: { haul } }: HudNow) {
  if (!haul) return null;
  return (
    <p className="cod-play-found" data-haul key={`haul ${haul.times}`} role="status">
      {haul.text}
    </p>
  );
}
export const BURGLARY: HudPart = { id: "room haul", Show: RoomHaul };
