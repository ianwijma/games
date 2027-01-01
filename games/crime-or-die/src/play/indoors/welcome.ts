/** Whether a shop wants them: a door that stays shut for them, and a till where they get nothing. No screen. */
import type { Inside } from "../../shops/inside";
import type { Because, Indoors } from "../indoors";
import { Part } from "../part";
import { isShut } from "../tills";

/** Seconds they are told that a door stays shut for them. */
const REFUSED = 2.5;

export class Welcome extends Part<Indoors> {
  /** When a door refused them last. */
  private refused = Number.NEGATIVE_INFINITY;
  /** This door stays shut for them. Whoever is in there already can always get out. */
  refuses(shop: Inside): boolean {
    if (shop === this.me.inside) return false;
    // Nobody minds the police any more: with heat every door is open (feedback 347).
    const minds = this.me.town.systems.casinos.barred(this.me.self).includes(shop.id);
    if (minds) this.turnsAway("cheat");
    return minds;
  }
  private because: Because = "night";
  /** They do not get through here now. */
  turnsAway(why: Because) {
    [this.refused, this.because] = [this.me.town.now, why];
  }
  /** They were just told that this door stays shut, or they stand at a till that somebody emptied. */
  get unwanted(): Because | null {
    if (this.me.town.now - this.refused < REFUSED) return this.because;
    if (this.atShutTill()) return "shut";
    return this.atWaryTeller() ? "wary" : null;
  }
  /** At a teller of a bank with cash on them, while the police want them. */
  private atWaryTeller(): boolean {
    const { inside, hero } = this.me;
    const { open } = this.me.town.systems.banks;
    if (!open || !inside?.unit.mall?.bank || this.me.heat === 0) return false;
    if (hero.down > 0 || this.me.busyAtTill || Math.floor(this.me.score) === 0) return false;
    return inside.tillAt(inside.toRoom(hero.x, hero.y)) !== null;
  }
  /** Nobody sells anything at this till any more today: see `play/tills.ts`. */
  private atShutTill(): boolean {
    const { inside, hero } = this.me;
    if (!inside || hero.down > 0 || this.me.busyAtTill) return false;
    const till = inside.tillAt(inside.toRoom(hero.x, hero.y));
    return till !== null && isShut(this.me.town.stands.taken, inside.unit, till);
  }
}
