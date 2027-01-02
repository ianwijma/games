/**
 * They go on with a world of another release, so the city can be another one. The lobby said so to who was in it. This says it to everybody,
 * also when the owner's page was loaded again in the middle of a round and there was no lobby.
 */
import { RELEASE } from "../../map/release";
import type { BoardNow, BoardPart } from "../boardpart";

const Says = ({ head, inside }: BoardNow) =>
  inside && head?.madeIn ? (
    <p className="cod-room-rule cod-room-older" role="status">
      <strong>The city can be different now</strong>
      <span>
        This world was made in version {head.madeIn}, and this is version {RELEASE}
      </span>
    </p>
  ) : null;
export const older: BoardPart = { id: "older world", Show: Says };
