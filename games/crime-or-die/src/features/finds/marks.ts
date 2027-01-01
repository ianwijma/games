/** The bags with cash on the maps, of anybody (feedback 185). */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { SACK } from "../../draw/minimap";
import { bagName } from "../../play/placewords";

export const bags = {
  id: "bags",
  spots: ({ town }) =>
    town.systems.finds.marks.map(({ id, x, y, much }): Pin => {
      return { x, y, colour: SACK, kind: "bag", name: bagName(much), bag: id };
    }),
  small: { shows: "closest" },
  big: { shows: "all" },
} satisfies MarkPart;
