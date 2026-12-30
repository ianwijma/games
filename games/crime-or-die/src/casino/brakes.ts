/**
 * "No Brakes" on the machines of an arcade: the cabinets, the racing seats and the motorbike. It is the game on the site
 * (`games/no-brakes`), with the same rules, out of `@games/road`. What it costs, and who has the record, is in `score.ts`. Pure.
 */
import { mostPoints } from "@games/road";
import type { Rng } from "../map/index";
import type { ThingName } from "../shops/kinds";
import { ScoreGame, type ScoreView } from "./score";
import type { Own, View } from "./table";

export { DONE, endsWith, PLAY, PRICE, RECORD } from "./score";

/** The record that stands there in the morning, and how much more it can be. A beginner drives about 1,200 points, a good one 5,000. */
const RECORDS = [3000, 3000] as const;

/** On which kind of machine it is. */
export type Machine = "cabinet" | "seat" | "seats" | "bike";
export const machineOf = (thing: ThingName): Machine =>
  thing === "racers" ? "seats" : thing === "racer" ? "seat" : thing === "moto" ? "bike" : "cabinet";

export interface BrakesView extends View, ScoreView {
  game: "brakes";
  machine: Machine;
  /** Every machine has a street and a car of its own: a number from 0 to 999, see `designer/brakes/look.ts`. And which seat this is. */
  look: number;
  seat: number;
}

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
