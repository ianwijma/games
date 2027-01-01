/**
 * Bringing cash to safety: to a teller of a bank, or to the pig of a safehouse. Whether those take it now, and that somebody did. The town
 * itself does nothing with that: whoever keeps count of the day does, and the page of a player reports it. No screen.
 */
import type { Town } from "../../play/town";

export class Banks {
  /** The tellers take cash now. Only by day, in a game with a quota. */
  open = false;
  constructor(protected readonly town: Town) {}
  /** Somebody hands over all they have on them. */
  deposit() {}
}
