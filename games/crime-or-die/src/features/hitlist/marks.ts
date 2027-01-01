/** Where somebody has to be for a job on their own list, on the maps. */
import type { MarkPart } from "../../draw/markpart";
import { AIM } from "../../draw/minimap";
import { goalOf } from "./rules";

export const hits = {
  id: "hits",
  spots: (world) =>
    world.hits.flatMap((hit) => {
      const goal = goalOf(hit);
      return goal ? [{ ...goal, colour: AIM, kind: "aim" as const }] : [];
    }),
  small: { shows: "near", free: true },
  big: { shows: "all" },
} satisfies MarkPart;
