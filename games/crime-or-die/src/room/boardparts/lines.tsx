/** The lines at the top of the screen, by day: what a group does together. */
import type { BoardPart } from "../boardpart";
import { RoomLines } from "../roomlines";

export const lines: BoardPart = {
  id: "lines",
  // There everybody has their own name, also whoever plays here.
  Show: ({ head, run, page, me, here, nameOf, wants }) =>
    page && head && run?.phase !== "night" ? (
      <RoomLines {...{ jobs: head.jobs, page, me, wants }} here={here.length} name={nameOf} />
    ) : null,
};
