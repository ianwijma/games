/** Where the ferry leaves, on the maps (row 493). */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { FOAM } from "../../traffic/ferries";

export const landings = {
  id: "landings",
  spots: (world) =>
    world.landings.map(({ x, y, to }): Pin => {
      return { x, y, colour: FOAM, kind: "ship", name: `Ferry to ${to}` };
    }),
  small: { shows: "near", free: true, once: true },
  big: { shows: "still" },
} satisfies MarkPart;
