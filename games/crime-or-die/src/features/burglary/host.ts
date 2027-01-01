/** A door of a hotel that somebody broke open, and a room that they went through. */
import type { Handlers, Hears } from "../../room/handler";

const hotelRoom: Hears<"door" | "search"> = (host, v, r) => {
  const { town } = host;
  const { hero } = v;
  const floor = v.shop === r[1] ? town.stands.unitOf(r[1], hero.x, hero.y) : null;
  if (!floor) return;
  if (r[0] === "door") town.systems.burglaries.opens(v, floor, r[2], r[3]);
  else town.systems.burglaries.searches(v, floor, r[2]);
};

export const BURGLARY = {
  door: hotelRoom,
  search: hotelRoom,
} satisfies Partial<Handlers>;
