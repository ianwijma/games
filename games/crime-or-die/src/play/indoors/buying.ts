/** What they buy, the colour they pick for it, and what it does for them. What is for sale is in `selling.ts`. No screen. */
import type { Rgb } from "../../drive/vehicles";
import { cureOf, mealOf } from "../../people/health";
import type { Find } from "../../shops/finds";
import type { Effect } from "../../shops/kind";
import { type Fitting, OWN, SHADES, shadeOf, wornAs } from "../../shops/wear";
import { isTooMuch, oneMore } from "../drink";
import { isWeapon } from "../findable";
import { dealsAt } from "../garage";
import type { Indoors } from "../indoors";
import type { Loose } from "../loose";
import { Part } from "../part";
import { isShared } from "../upgrades";

/** Seconds a coffee works. */
const AWAKE = 60;
/** What a gun shop sells that also lies on the street. */
type Arms = Extract<Effect, Find>;
const isArms = (does: Effect): does is Arms => does === "bullets" || isWeapon(does);

export class Buying extends Part<Indoors> {
  /** What they pick the colour of: its place in the list of this till, and its name (feedback 270). */
  private picks: { index: number; name: string } | null = null;
  /** The same for who shows it. Null: nothing, or they walked away from that till. */
  get fitting(): Fitting | null {
    const { picks } = this;
    const { style } = this.me;
    if (!picks) return null;
    const g = this.me.offer()?.goods[picks.index];
    const worn = g ? wornAs(g.does) : null;
    if (!g || !worn || g.name !== picks.name) {
      this.picks = null;
      return null;
    }
    const own = (worn === "top" ? this.me.colour : null) ?? OWN[worn];
    return { name: g.name, price: g.price, worn, now: shadeOf(style[worn]), own };
  }
  /** They take it in this colour, by its place in `SHADES`. */
  wears(shade: number): boolean {
    const { picks } = this;
    const { fitting } = this.me;
    if (!picks || !fitting || !SHADES[shade] || shade === fitting.now) return false;
    return this.me.buy(picks.index, shade);
  }
  /** They do not want it after all. */
  putsBack() {
    this.picks = null;
  }

  /** Buys number so much of the shop they are in. False when they cannot pay for it. `shade`: in which colour they want it. */
  buy(index: number, shade?: number): boolean {
    const wanted = this.me.offer()?.goods[index];
    if (!wanted || wanted.theirs || wanted.price > this.me.funds) return false;
    const worn = wornAs(wanted.does);
    // First they pick a colour, and only then they pay.
    this.picks = worn && shade === undefined ? { index, name: wanted.name } : null;
    if (this.picks) return true;
    if (wanted.does === "floor") {
      this.me.lifts.goTo(wanted.name);
      return true;
    }
    if (wanted.soon) return false;
    // In a room the owner's device has the last word about these, and until it said so nothing changes here.
    if (wanted.up && this.me.town.betters(wanted.up.id, wanted.up.step)) return true;
    if (wanted.does === "garage" || wanted.steps !== undefined) {
      const { places = [], day = false } = this.me.town.garage ?? {};
      const deal = dealsAt(places, this.me.sells.bay(), day)[index];
      if (deal) this.me.town.deals(this.me.sells.bay(), deal);
      return deal !== undefined;
    }
    if (wanted.does === "room" && !this.me.rooms.rent()) return false;
    if (wanted.does === "patch" && !(this.me.inside && this.me.care.lieDown(this.me.inside, true)))
      return false;
    // Nor for a car that is not there.
    const car = this.me.sells.theirs;
    if ((wanted.does === "paint" || wanted.does === "plates") && !car) return false;
    // Nobody pays for bullets they cannot carry.
    if (isArms(wanted.does) && !this.me.finds(wanted.does)) return false;
    const { inside } = this.me;
    const at = inside?.toRoom(this.me.hero.x, this.me.hero.y);
    if (
      inside &&
      at &&
      this.me.sells.samples.takes(inside, at, this.me.town.stands.taken, this.me.town.now)
    ) {
      this.me.vitals.heal(mealOf(0));
      return true;
    }
    // What costs nothing was not for sale: they take it out of a rack.
    if (inside?.rackAt(inside.toRoom(this.me.hero.x, this.me.hero.y)))
      this.me.offends(inside, null);
    if (this.me.team !== null) this.me.town.spends(wanted.price);
    else {
      this.me.score -= wanted.price;
      this.me.town.pay(wanted.price);
    }
    const { style, hero } = this.me;
    const { now } = this.me.town;
    // Other hair every time: the dice are the clock.
    const roll = (k: number) =>
      Math.floor((Math.sin(now * 91.7 + k * 12.9) * 0.5 + 0.5) * 215) + 30;
    if (worn) style[worn] = SHADES[shade ?? 0]?.rgb ?? null;
    else if (wanted.does === "hair") style.hair = [roll(4), roll(5), roll(6)];
    else if (wanted.does === "shoes") style.shoes = 1.12;
    else if (wanted.does === "coffee") style.awake = now + AWAKE;
    else if (wanted.does === "booze") {
      this.me.vitals.heal(mealOf(wanted.price));
      if (isTooMuch(style.sober, now)) this.me.topples();
      style.sober = oneMore(style.sober, now);
    } else if (wanted.does === "repair" && this.me.last) this.me.town.mend(this.me.last);
    else if (wanted.does === "paint" && car) this.me.town.respray(car, this.newPaint(car));
    // The same colour as it had: only the police do not know it any more.
    else if (wanted.does === "plates" && car) this.me.town.respray(car, [...car.colour]);
    else if (wanted.does === "snack") this.me.vitals.heal(mealOf(wanted.price));
    else if (wanted.does === "cure") this.me.vitals.heal(cureOf(wanted.price));
    else if (wanted.does === "vest") this.me.vitals.protect();
    else if (wanted.up && !isShared(wanted.up.id)) {
      this.me.ups = { ...this.me.ups, [wanted.up.id]: wanted.up.step };
    }
    if (worn || wanted.does === "hair") this.me.town.dress(style.top, style.hair, style.legs);
    if (wanted.does === "bag") this.me.bag.push(wanted.name);
    this.me.town.flash("money", hero.x, hero.y);
    return true;
  }
  /** Another colour than it has: one that such a car is sold in, when there is more than one. */
  private newPaint({ vehicle, colour }: Loose): Rgb {
    const others = vehicle.colours.map(([c]) => c).filter((c) => c.join() !== colour.join());
    const roll = Math.sin(this.me.town.now * 53.3) * 0.5 + 0.5;
    const other = others[Math.floor(roll * others.length * 0.999)];
    return other ? [...other] : [120, 60 + roll * 120, 200];
  }
}
