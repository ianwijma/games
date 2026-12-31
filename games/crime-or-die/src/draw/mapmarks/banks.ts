/** The banks you can go into, on the maps. */
import { bankDoor } from "../../shops/bank";
import type { Pin } from "../bigmap";
import type { MarkPart } from "../markpart";
import { VAULT } from "../minimap";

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
