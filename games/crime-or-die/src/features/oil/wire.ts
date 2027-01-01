/** The oil round a player, and what their page does with that. Its bytes share one with the rafts, so those are in `room/wire/afloat.ts`. */
import type { Around } from "../../room/around";
import type { Host, TellPart } from "../../room/part";
import type { NearOil } from "../../room/wire/near";

/** Metres in which they hear of a patch: as far as of the parts of piers that float. */
const FAR = 260;

/** Every patch counts on by itself on their page, so only what is new about it has to go there. */
function oilFor({ town }: Host, around: Around): NearOil[] {
  const oil: NearOil[] = [];
  for (const p of town.systems.oil.all) {
    if (Math.hypot(p.x - around.x, p.y - around.y) > FAR) continue;
    if (around.looks("oil", oil.length, p.stamp)) oil.push(p);
  }
  return oil;
}
export const OIL: TellPart<"oil"> = {
  near(host, _v, near, around) {
    near.oil = oilFor(host, around);
  },
  hear({ systems }, { oil }) {
    systems.oil.hears(oil);
  },
};
