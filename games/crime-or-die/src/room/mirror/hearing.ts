/** One message on a page, for as long as it is taken in. What it is for: `Hearing` in `part.ts`. */
import type { Hearing } from "../part";
import type { Near } from "../wire/near";
import { deckOf } from "./decks";
import type { ThisPage } from "./piece";

export class HearingOnPage implements Hearing {
  private decks: ReturnType<typeof deckOf> | null = null;
  constructor(
    private readonly page: ThisPage,
    private readonly near: Near,
    readonly t: number,
  ) {}
  onDeck<T extends { x: number; y: number; h?: number }>(o: T): T {
    this.decks ??= deckOf(this.page, this.t, this.near);
    return this.decks(o);
  }
}
