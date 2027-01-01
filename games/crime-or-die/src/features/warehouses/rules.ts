/**
 * What the town does for who is in a warehouse or in a yard: the big door that goes up, and a thing that goes on a truck. It keeps nothing
 * itself: what is gone is in `Stands`, and how much is on a truck is with the truck. What fits: `rules-stock.ts`. No screen.
 */
import type { Guest } from "../../play/guest";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import { frontKey, liftKey } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { hasRoom, stockOf, TRUCK_NEAR } from "./rules-stock";

export class Warehouses {
  constructor(protected readonly town: Town) {}

  /** Somebody pulls the chain of its big door. Up it goes, and until the next day the hall is a part of the street. */
  liftGate(_by: Guest | null, unit: Unit) {
    const { stands } = this.town;
    const gate = stands.roomIn(unit).pieces.filter((p) => p.gate && !stands.taken.has(p.key));
    if (gate.length === 0) return;
    for (const key of [liftKey(unit), frontKey(unit)]) stands.take(key, unit.x, unit.y);
    for (const p of gate) {
      stands.take(p.key, ...onMapOf(unit, (p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2));
    }
  }
  /** They put this thing out of a yard on that truck (L7). False: it does not go. */
  loadsUp(by: Guest, k: Kerb, car: Loose): boolean {
    const { town } = this;
    const near = Math.hypot(car.x - k.x, car.y - k.y) < TRUCK_NEAR * 1.3;
    if (!near || !hasRoom(car) || town.stands.taken.has(k.key)) return false;
    if (!stockOf(town.flow.city, k.key)) return false;
    town.stands.take(k.key, k.x, k.y);
    car.load = (car.load ?? 0) + 1;
    // Nobody calls the police for a pallet. But they mind when they see it.
    town.police.crime(by, "theft", k.x, k.y);
    return true;
  }
}
