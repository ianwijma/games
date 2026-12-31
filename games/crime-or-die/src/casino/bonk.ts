/**
 * "Bonk a Cop" on the hammer game of an arcade. It is the game on the site (`games/bonk-a-cop`), with the same rules, out of
 * `@games/bonk`. What it costs, and who has the record, is in `score.ts`. Pure.
 */
import { mostPoints } from "@games/bonk";
import type { Rng } from "../map/num";
import type { BonkView } from "./bonkview";
import { bagOf } from "./dark";
import type { Own } from "./gameview";
import type { Maker } from "./maker";
import type { BagName } from "./prizes";
import { ScoreGame } from "./score";

export { DONE, endsWith, PLAY, PRICE, RECORD } from "./score";

/**
 * The record that stands there in the morning, how much more it can be, and the points for which something falls out. Whoever plays
 * for the first time has about 2,200 points, who knows it 7,500, and somebody good 16,000.
 */
const RECORDS = [7000, 5000] as const;
export const GOAL = 2500;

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
export const makesBonk: Maker<BonkView> = ({ rng, shop }) => new Bonk(bagOf(shop), rng);
