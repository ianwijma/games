/** On the maps: where many boats lie together (feedback 291), and the boat they left somewhere. */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { DEN, SAIL } from "../../draw/minimap";

export const marinas = {
  id: "marinas",
  spots: ({ town }) =>
    town.marinas.map(({ name, x, y, boats }): Pin => {
      return { x, y, colour: SAIL, kind: "sail", name: `${name}, ${boats.length} boats` };
    }),
  small: { shows: "near", free: true, once: true },
  big: { shows: "still" },
} satisfies MarkPart;

export const ownBoat = {
  id: "own boat",
  spots: ({ ownBoat: b }): Pin[] =>
    b ? [{ ...b, colour: DEN, kind: "ship", name: `Your ${b.name}` }] : [],
  small: { shows: "all" },
  big: { shows: "all" },
} satisfies MarkPart;
