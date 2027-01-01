/**
 * A hold-up, as whoever does it sees it: which till they could empty, how far they are, and what ends it. What is in a till and which shop
 * is closed after it: `holdups.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import { Part } from "../../play/part";
import { hasTill, isShut } from "../../play/tills";
import type { Wish } from "../../play/world";
import type { Inside } from "../../shops/inside";
import type { Person } from "../../shops/person";
import type { Unit } from "../../shops/unit";
import { ALONE, HELPED, stallOf, tillOf } from "./rules";

/** Seconds after they emptied a till in which nobody tells them that this shop is closed. */
const KNOWS = 6;

export class Robbing extends Part {
  /** The till they have emptied now: how much is in it, and which part of that is in their bag. */
  holdup: { shop: Inside; till: Unit; clerk: Person; much: number; part: number } | null = null;
  /** When they let go of the last one: they just heard what they got, and that it is closed. */
  private letGo = Number.NEGATIVE_INFINITY;
  get busyAtTill(): boolean {
    return this.me.holdup !== null || this.me.town.now - this.letGo < KNOWS;
  }
  /** The till they could have emptied here: with a gun in their hands, and with somebody behind it (row 63). */
  tillHere(): { shop: Inside; till: Unit; clerk: Person } | null {
    const { hero, inside, holdup } = this.me;
    if (holdup) return holdup;
    if (!inside || this.me.helpless || this.me.held || hero.down > 0 || this.me.threat < 2)
      return null;
    const p = inside.toRoom(hero.x, hero.y);
    const till = inside.tillAt(p);
    const clerk = till && inside.clerkAt(p);
    if (!till || !clerk || !hasTill(inside.unit, till)) return null;
    return isShut(this.me.town.stands.taken, inside.unit, till)
      ? null
      : { shop: inside, till, clerk };
  }
  /** For as long as they hold the button. What is in the bag by then is theirs. */
  robs(wish: Wish): boolean {
    const here = wish.help ? this.me.tillHere() : null;
    if (!here || here.clerk.down > 0 || this.me.inside !== here.shop || this.me.threat < 2) {
      this.letsTillGo();
      return false;
    }
    const { shop, till, clerk } = here;
    const { hero, town } = this.me;
    if (!this.me.holdup) {
      town.systems.holdups.holdsUp(this.me, shop.unit, stallOf(shop.room, till));
      this.me.holdup = { ...here, much: tillOf(this.me.flow.city, till), part: 0 };
    }
    const [x, y] = shop.toMap(clerk.a, clerk.b);
    const far = Math.hypot(x - hero.x, y - hero.y) || 1;
    [hero.v, hero.dx, hero.dy] = [0, (x - hero.x) / far, (y - hero.y) / far];
    shop.handsUp(clerk, shop.toRoom(hero.x, hero.y), 0.4, this.me.foeIn(shop));
    const helped = this.me.friends.some((f) => f.shop === shop.id && f.state !== "down");
    this.me.holdup.part += STEP / (helped ? HELPED : ALONE);
    if (this.me.holdup.part >= 1) this.letsTillGo();
    return true;
  }
  /** A friend holds up the shop they are in too: whoever stands behind that till puts their hands up here as well. */
  seesHoldup(id: number, stall: number) {
    const shop = this.me.inside;
    if (shop?.id !== id) return;
    const { room, unit } = shop;
    const own = stall < 0 ? unit : room.halls?.stalls[stall]?.unit;
    const till = room.tills.find((t) => (t.of ?? unit).key === own?.key);
    const clerk = till && shop.clerkAt(till.pay);
    if (till && clerk) shop.handsUp(clerk, till.pay, HELPED);
  }
  letsTillGo() {
    const { holdup } = this.me;
    if (!holdup) return;
    [this.me.holdup, this.letGo] = [null, this.me.town.now];
    this.me.town.systems.holdups.letsTillGo(this.me, Math.min(1, holdup.part));
  }
}
