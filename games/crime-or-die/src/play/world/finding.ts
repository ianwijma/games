/**
 * What they get: whether they have a use for it, and what that was last, for who shows it. From the street, out of a shop or a machine, so
 * it is no part of `features/finds/`, that says what lies where. Money comes by itself: see `earned`. No screen.
 */
import { FULL } from "../../people/health";
import type { Find } from "../../shops/finds";
import { isWeapon } from "../findable";
import { Part } from "../part";

export class Finding extends Part {
  /** What they picked up last, and how often that happened: for who shows it. */
  found: { what: Find; times: number } | null = null;
  /** They pick something up. False when they have no use for it. Money comes by itself: see `earned`. */
  finds(what: Find): boolean {
    const { vitals, fight } = this.me;
    const useful = () => {
      if (what === "cash" || what === "crate") return true;
      if (what === "health") return vitals.heal(FIRST_AID);
      if (what === "bullets") return fight.refill();
      if (isWeapon(what)) return fight.give(what);
      if (vitals.armour >= FULL || vitals.condition !== "up") return false;
      vitals.protect();
      return true;
    };
    if (!useful()) return false;
    this.me.found = { what, times: (this.me.found?.times ?? 0) + 1 };
    return true;
  }
}
/** How much better the green box makes you. */
export const FIRST_AID = 40;
