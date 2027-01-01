/** The bags with cash on the maps, of anybody (feedback 185). */
import { bagName } from "../../play/placewords";
import type { Pin } from "../bigmap";
import type { MarkPart } from "../markpart";
import { SACK } from "../minimap";

export const bags = {
  id: "bags",
  spots: ({ town }) =>
    town.systems.finds.marks.map(({ id, x, y, much }): Pin => {
      return { x, y, colour: SACK, kind: "bag", name: bagName(much), bag: id };
    }),
  small: { shows: "closest" },
  big: { shows: "all" },
} satisfies MarkPart;
