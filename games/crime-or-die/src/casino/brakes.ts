/**
 * "No Brakes" on the machines of an arcade: the cabinets, the racing seats and the motorbike. It is the game on the site
 * (`games/no-brakes`), with the same rules, out of `@games/road`. What it costs, and who has the record, is in `score.ts`. Pure.
 */
import { mostPoints } from "@games/road";
import type { Rng } from "../map/num";
import type { ThingName } from "../shops/kind";
import type { BrakesView, Machine } from "./brakesview";
import type { Own } from "./gameview";
import type { Maker } from "./maker";
import { ScoreGame } from "./score";

export { DONE, endsWith, PLAY, PRICE, RECORD } from "./score";

/** The record that stands there in the morning, and how much more it can be. A beginner drives about 1,200 points, a good one 5,000. */
const RECORDS = [3000, 3000] as const;
export const machineOf = (thing: ThingName): Machine =>
  thing === "racers" ? "seats" : thing === "racer" ? "seat" : thing === "moto" ? "bike" : "cabinet";

export class Brakes extends ScoreGame {
  private readonly look: number;
  constructor(
    private readonly machine: Machine,
    rng: Rng,
  ) {
    super(rng, { record: RECORDS, most: mostPoints });
    this.look = rng.int(1000);
  }
  view(seat: number): Own<BrakesView> {
    const { machine, look } = this;
    return { game: "brakes", machine, look, seat, ...this.stands(seat) };
  }
}
export const makesBrakes: Maker<BrakesView> = ({ rng, thing }) => new Brakes(machineOf(thing), rng);
