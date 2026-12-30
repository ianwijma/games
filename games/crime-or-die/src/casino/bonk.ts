/**
 * "Bonk a Cop" on the hammer game of an arcade. It is the game on the site (`games/bonk-a-cop`), with the same rules, out of
 * `@games/bonk`. What it costs, and who has the record, is in `score.ts`. Pure.
 */
import { mostPoints } from "@games/bonk";
import type { Rng } from "../map/index";
import type { BagName } from "./prizes";
import { ScoreGame, type ScoreView } from "./score";
import type { Own, View } from "./table";

export { DONE, endsWith, PLAY, PRICE, RECORD } from "./score";

/**
 * The record that stands there in the morning, how much more it can be, and the points for which something falls out. Whoever plays
 * for the first time has about 2,200 points, who knows it 7,500, and somebody good 16,000.
 */
const RECORDS = [7000, 5000] as const;
export const GOAL = 2500;

export interface BonkView extends View, ScoreView {
  game: "bonk";
  /** Every machine has a hammer, hats and paint of its own: a number from 0 to 999, see `designer/bonk/look.ts`. */
  look: number;
  /** What fell out, by its place in `PRIZES`, or null. */
  got: number | null;
}

export class Bonk extends ScoreGame {
  private readonly look: number;
  constructor(bag: BagName, rng: Rng) {
    super(rng, { record: RECORDS, most: mostPoints, prize: { goal: GOAL, bag } });
    this.look = rng.int(1000);
  }
  view(seat: number): Own<BonkView> {
    return { game: "bonk", look: this.look, got: this.fell(seat), ...this.stands(seat) };
  }
}
