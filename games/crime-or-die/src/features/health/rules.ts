/**
 * Somebody helped a friend up. The town itself does nothing with that, and who plays alone has no friends: only the page of a player knows
 * how they are, so the page of who helped reports it, and the page of who lay there hears of it. No screen.
 */
import type { Town } from "../../play/town";

export class FirstAid {
  constructor(protected readonly town: Town) {}
  /** They helped this friend long enough. Whoever keeps count lets them get up. */
  helpUp(_friend: string) {}
}
