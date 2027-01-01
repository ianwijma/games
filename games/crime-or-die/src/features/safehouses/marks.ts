/**
 * The safehouses on the maps, and their doors at the water (row 135). The small map has one of the two: on the water it says where they can
 * go in from there. The big map has both, and there a door at the water is a ship.
 */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { DEN } from "../../draw/minimap";
import { denDoor } from "../../shops/den";

export const dens = {
  id: "safehouses",
  spots: (world) =>
    world.dens.map((u): Pin => {
      const [x, y] = denDoor(u);
      return { x, y, colour: DEN, kind: "den", name: u.title.name };
    }),
  small: { shows: "closest", once: true, when: (now) => !now.afloat },
  big: { shows: "still" },
} satisfies MarkPart;

export const waterDoors = {
  id: "water doors",
  spots: ({ town }) =>
    town.waterDoors.map(({ x, y, unit }): Pin => {
      return { x, y, colour: DEN, kind: "ship", name: `${unit.title.name}, from the water` };
    }),
  small: { shows: "closest", once: true, when: (now) => now.afloat, kind: "den" },
  big: { shows: "still" },
} satisfies MarkPart;
