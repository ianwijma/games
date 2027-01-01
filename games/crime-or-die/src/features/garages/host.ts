/** What the owner's device does when somebody in a safehouse wants something at a place of the garage. The round does the rest. */
import { DEALS } from "../../play/garage";
import type { Handlers } from "../../room/handler";

export const GARAGE = {
  garage(host, v, r) {
    const what = DEALS[r[2]];
    if (what && host.denOf(v)) {
      host.deals.push({ by: v.id, place: r[1], deal: { what, stock: r[3] } });
    }
  },
} satisfies Partial<Handlers>;
