/**
 * A building that burns, and who puts that out: how the fire goes through it is in `spread.ts`, and who goes in there with a hose in
 * `hoses.ts`. How a fire engine gets there is in `traffic/brigade.ts`. No screen.
 */
import { Hoses } from "./hoses";
import { Spread } from "./spread";
import type { Town } from "./town";

/** On a page both stay empty: what burns in a building it hears as fire on the ground, and of the hoses it hears where they lie. */
export class Fires {
  /** Fire that goes through a building. */
  readonly spread: Spread;
  /** Firefighters who go in there with a hose. */
  readonly hoses: Hoses;

  constructor(protected readonly town: Town) {
    this.spread = new Spread(town);
    this.hoses = new Hoses(town);
  }
}
