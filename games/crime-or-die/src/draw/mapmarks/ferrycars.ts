/** Where the ferry leaves, on the maps (row 493). */
import { FOAM } from "../../traffic/ferries";
import type { Pin } from "../bigmap";
import type { MarkPart } from "../markpart";

export const landings = {
  id: "landings",
  spots: (world) =>
    world.landings.map(({ x, y, to }): Pin => {
      return { x, y, colour: FOAM, kind: "ship", name: `Ferry to ${to}` };
    }),
  small: { shows: "near", free: true, once: true },
  big: { shows: "still" },
} satisfies MarkPart;
