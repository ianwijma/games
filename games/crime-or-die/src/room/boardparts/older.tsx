/**
 * They go on with a world of another release, so the city can be another one. The lobby said so to who was in it. This says it to everybody,
 * also when the owner's page was loaded again in the middle of a round and there was no lobby.
 */
import { useEffect, useState } from "react";
import { RELEASE } from "../../map/release";
import type { BoardNow, BoardPart } from "../boardpart";

function Says({ head, inside, over: { asleep, reading, picks } }: BoardNow) {
  const madeIn = head?.madeIn;
  const [begun, setBegun] = useState(false);
  // It goes by itself after a few seconds, so it waits until nothing lies over it: where a day begins, or how the last one went.
  const isSeen = inside && !asleep && !reading && !picks;
  useEffect(() => {
    if (madeIn && isSeen) setBegun(true);
  }, [madeIn, isSeen]);
  if (!madeIn || !begun) return null;
  return (
    <p className="cod-room-rule cod-room-older" role="status">
      <strong>The city can be different now</strong>
      <span>
        This world was made in version {madeIn}, and this is version {RELEASE}
      </span>
    </p>
  );
}
export const older: BoardPart = { id: "older world", Show: Says };
