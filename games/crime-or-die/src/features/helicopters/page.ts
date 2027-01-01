/** The helicopter of the police or the army, on a page. */
import { mixTurn } from "../../play/track";
import type { PageTown } from "../../room/pagetown";
import type { Near } from "../../room/wire/near";
import { Helicopters } from "./rules";
import type { Flying } from "./types";

export class HelicoptersOnPage extends Helicopters {
  declare protected readonly town: PageTown;
  /** The police helicopter as this page shows it, and as the town said last. It flies there softly. */
  air: Flying | null = null;
  private told: Flying | null = null;
  override get flying(): Flying | null {
    return this.air;
  }
  override hit(much: number) {
    if (this.air) this.town.flash("glass", this.air.x, this.air.y);
    this.town.send(["air", Math.min(100, much)]);
  }
  /** The news about it. */
  hears(air: Near["air"]) {
    this.told = air;
  }
  /** Where it is in this picture. What they heard before a break stays until there is news, so it has no `forgets`. */
  flies(passed: number) {
    const { told } = this;
    if (!told || !this.air || Math.hypot(told.x - this.air.x, told.y - this.air.y) > 40) {
      this.air = told && { ...told };
      return;
    }
    const { air } = this;
    const k = 1 - Math.exp(-passed * 9);
    const soft = (key: "x" | "y" | "h" | "lx" | "ly" | "gx" | "gy") => {
      air[key] += (told[key] - air[key]) * k;
    };
    for (const key of ["x", "y", "h", "lx", "ly"] as const) soft(key);
    air.dir = mixTurn(air.dir, told.dir, k);
    // The spot of its gun begins somewhere else every time.
    if (air.gun === "off") [air.gx, air.gy] = [told.gx, told.gy];
    else for (const key of ["gx", "gy"] as const) soft(key);
    const { sees, falls, whole, army, gun } = told;
    Object.assign(air, { sees, falls, whole, army, gun });
  }
}
