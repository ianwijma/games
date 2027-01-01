/** The cars that the team paid for, on the maps. */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { DEN } from "../../draw/minimap";

export const ownCars = {
  id: "own cars",
  spots: (world) =>
    world.ownCars.map(({ x, y, name }): Pin => ({ x, y, colour: DEN, kind: "chop", name })),
  small: { shows: "closest", free: true },
  big: { shows: "all" },
} satisfies MarkPart;
