/** A carrier of the army with its squad in it, for the tests. */
import { vehicleOf } from "../drive/vehicles";
import { CREW, lookOf } from "../traffic/folk";
import { CARRIER, SQUAD } from "./army";
import { Patrol } from "./patrol";
import type { Police } from "./police";
import type { Town } from "./town";

export function ownOf({ town, police }: { town: Town; police: Police }, x: number, y: number) {
  const car = town.free(vehicleOf(CARRIER), [94, 104, 62], 0.4, x, y, 0);
  car.aboard = SQUAD.map((kind, k) => lookOf(CREW[kind], k + 1));
  const unit = new Patrol(police);
  unit.adopt(car);
  police.units.push(unit);
  return unit;
}
