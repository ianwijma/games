/**
 * Who is in a shop, for what happens there while nobody who plays looks at it: glass that flies in, or an explosion next door. The people in
 * a shop live on every page by themselves, so the town asks a page first. No screen.
 */
import type { Company } from "../shops/company";
import { Inside } from "../shops/inside";
import type { Unit } from "../shops/unit";
import type { Town } from "./town";

/**
 * Who is in that shop, and `id` is its number. When no page here knows, they are where everybody finds them who comes in first: people in a
 * shop only begin to walk when somebody is there.
 */
export function companyOf(town: Town, u: Unit, id: number): Company {
  for (const g of town.guests) {
    const own = g.knows?.(id);
    if (own) return own;
  }
  const { room } = town.stands.roomIn(u);
  const own = new Inside(u, room, town.stands.taken);
  // Who has a round is somewhere on it, by the clock.
  if (room.halls?.crew) own.step(0, null, town.flow.now, town.flow.hour);
  return own;
}
