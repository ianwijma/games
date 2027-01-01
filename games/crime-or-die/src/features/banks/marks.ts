/** The banks you can go into, on the maps. */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { VAULT } from "../../draw/minimap";
import { bankDoor } from "../../shops/bank";

export const banks = {
  id: "banks",
  spots: (world) =>
    world.banks.map((u): Pin => {
      const [x, y] = bankDoor(u);
      return { x, y, colour: VAULT, kind: "bank", name: u.title.name };
    }),
  small: { shows: "closest", free: true, once: true, when: (now) => now.banks },
  big: { shows: "still" },
} satisfies MarkPart;
