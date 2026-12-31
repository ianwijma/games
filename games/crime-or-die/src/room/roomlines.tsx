/**
 * The lines at the top of the screen in a room, by day: all of `lines.ts`. A line that has nothing to say is not there.
 * `roomlines.test.tsx` guards their order.
 */
import type { LineNow } from "./linepart";
import { LINES } from "./lines";

export const RoomLines = (now: LineNow) => (
  <>
    {LINES.map(({ id, Line }) => (
      <Line key={id} {...now} />
    ))}
  </>
);
