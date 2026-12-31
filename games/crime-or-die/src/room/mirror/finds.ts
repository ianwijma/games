/** What lies about on a page: things to pick up, and bags with cash. */
import type { Hearing } from "../part";
import type { Near } from "../wire/near";
import { Piece } from "./piece";

export class FindsOnPage extends Piece {
  /** Bags they picked up here, and the report of it. Until the town knows that they still come in. */
  readonly grabbed = new Map<number, number>();
  /** All bags there are, as the town said last. */
  sacks: Near["bags"] = [];
  /** The news about what lies on the street, or in the shop they are in. */
  hears(news: Near["drops"], ack: number, hearing: Hearing) {
    const { grabbed, page } = this;
    const { all } = page.supplies;
    // It only comes with what is on the street, or in the shop they are in.
    const shop = page.me?.shop ?? 0;
    for (const [id, when] of grabbed) if (ack >= when) grabbed.delete(id);
    const drops = news.filter((d) => !grabbed.has(d.id)).map((d) => hearing.onDeck(d));
    all.splice(0, all.length, ...drops.map((d) => ({ ...d, much: 0, from: "", shop })));
  }
}
