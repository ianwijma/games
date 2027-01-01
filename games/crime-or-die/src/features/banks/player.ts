/** Somebody who brings their cash to safety: at the teller of a bank, or at the pig of a safehouse. No screen. */
import type { Indoors } from "../../play/indoors";
import { isAtPig } from "../../shops/den";

/** What they can hand to the teller they stand at, or feed to the pig of a safehouse. Null: there is none here, or not now. */
export function teller(me: Indoors): number | null {
  const { inside, hero } = me;
  if (!me.town.systems.banks.open || hero.down > 0 || !inside) return null;
  const { mall } = inside.unit;
  const at = inside.toRoom(hero.x, hero.y);
  // A safehouse takes it with the police behind them too (row 31).
  const takes = mall?.den
    ? isAtPig(inside.unit, at)
    : mall?.bank && me.heat === 0 && inside.tillAt(at);
  return takes ? Math.floor(me.score) : null;
}
/** Hands over all they have on them. */
export function deposit(me: Indoors): boolean {
  const much = teller(me);
  if (!much) return false;
  me.score -= much;
  me.town.systems.banks.deposit();
  me.town.flash("money", me.hero.x, me.hero.y, much);
  return true;
}
