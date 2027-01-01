/** What lies about on a page: things to pick up, and bags with cash. What somebody does with a bag goes up as a report. */
import type { Drop } from "../../play/drop";
import type { Guest } from "../../play/guest";
import { Supplies } from "../../play/supplies";
import type { PageTown } from "../pagetown";
import type { Near } from "../wire/near";

/** Where something is here that the message saw on the deck of a ship: see `Hearing` in `room/part.ts`. */
interface Places {
  onDeck<T extends { x: number; y: number; h?: number }>(o: T): T;
}

export class FindsOnPage extends Supplies {
  declare protected readonly town: PageTown;
  /** Bags they picked up here, and the report of it. Until the town knows that they still come in. */
  readonly grabbed = new Map<number, number>();
  /** All bags there are, as the town said last. */
  sacks: Near["bags"] = [];

  override get marks(): Near["bags"] {
    return this.sacks;
  }
  override leaveBag(_who: Guest, _much: number, x: number, y: number, lost = false) {
    this.town.paid = this.town.send(["bag", x, y, lost]);
  }
  /** What is in it the town says a moment later. */
  override picksUp(_who: Guest, bag: Drop) {
    const { all } = this;
    all.splice(0, all.length, ...all.filter((d) => d !== bag));
    this.grabbed.set(bag.id, this.town.send(["grab", bag.id]));
  }
  override rob(friend: string) {
    this.town.send(["rob", friend]);
  }

  /** The news about what lies on the street, or in the shop they are in. */
  hears(news: Near["drops"], ack: number, hearing: Places) {
    const { all, grabbed, town } = this;
    // It only comes with what is on the street, or in the shop they are in.
    const shop = town.me?.shop ?? 0;
    for (const [id, when] of grabbed) if (ack >= when) grabbed.delete(id);
    const drops = news.filter((d) => !grabbed.has(d.id)).map((d) => hearing.onDeck(d));
    all.splice(0, all.length, ...drops.map((d) => ({ ...d, much: 0, from: "", shop })));
  }
}
