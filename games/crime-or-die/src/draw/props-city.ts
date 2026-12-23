/** What stands in the storm channel, at the airport, on the hills and at the landmarks. */
import { CONCRETE, DARK, type Prop, STEEL } from "./palette";
import { PATTERN } from "./solids";

export const CITY = {
  /** The mouth of a sewer, where the storm channel begins. It looks down the channel. */
  culvert: {
    solids: (s) => {
      s.box([-4, 0], [-9, 9], [0, 5.4], CONCRETE);
      for (const b of [-5, 0, 5]) {
        s.box([0, 0.3], [b - 1.7, b + 1.7], [0.3, 3.4], DARK);
        for (const k of [-0.9, 0, 0.9]) {
          s.box([0.3, 0.5], [b + k - 0.12, b + k + 0.12], [0.3, 3.4], STEEL);
        }
      }
      s.box([-4.4, 0.6], [-9.4, 9.4], [5.4, 5.8], [156, 148, 160], PATTERN.planks);
    },
  },
} satisfies Record<string, Prop>;
