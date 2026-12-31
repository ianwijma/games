/**
 * The lines at the top of the screen in a room, by day: the job of the group, all of `lines.ts`, and the jobs of a player's own. A line
 * that has nothing to say is not there. `roomlines.test.tsx` guards their order.
 */
import type { PlayerId } from "@games/game";
import type { JobBoard } from "../play/jobs";
import { HitLine } from "./hitlist";
import { LINES } from "./lines";
import { JobLine, type Wants } from "./oddjobs";
import type { RoomPage } from "./page";

export function RoomLines({
  jobs,
  page,
  me,
  here,
  name,
  wants,
}: {
  jobs: JobBoard;
  page: RoomPage;
  me: PlayerId | null;
  /** How many are in the city. */
  here: number;
  name: (id: PlayerId) => string;
  wants: Wants;
}) {
  return (
    <>
      <JobLine {...{ jobs, page, me, here, name, wants }} />
      {LINES.map(({ id, Line }) => (
        <Line key={id} page={page} name={name} />
      ))}
      <HitLine page={page} />
    </>
  );
}
