/**
 * Oil on the sea, on a page. It gets wider and burns on here by itself, in `spills` of the town, but where it lies and what burns comes in.
 */
import type { Patch } from "../../play/oil";
import type { NearOil } from "../wire/near";
import { Piece } from "./piece";

/** Seconds without a word about a patch of oil, and then it is not there any more. They hear of each every three. */
const FORGETS_OIL = 9;

export class OilOnPage extends Piece {
  /** When this page heard of each patch of oil last. */
  private readonly oiled = new WeakMap<Patch, number>();
  /** Oil on the sea. It gets wider and burns on here by itself, but the owner's device says where it lies and what burns. */
  slicks(news: readonly NearOil[]) {
    const { oil } = this.page.spills;
    for (const { id, ...own } of news) {
      const old = oil.all.find((p) => p.id === id);
      const patch: Patch = old ?? { id, stamp: 0, by: null, ...own };
      // Nothing jumps because a message was a bit late.
      const lit = own.lit < 0 ? own.lit : Math.max(patch.lit, own.lit);
      if (old) Object.assign(old, { ...own, lit, old: Math.max(old.old, own.old) });
      else oil.all.push(patch);
      this.oiled.set(patch, this.page.now);
    }
    const heard = (p: Patch) => this.page.now - (this.oiled.get(p) ?? 0) < FORGETS_OIL;
    if (!oil.all.every(heard)) oil.all.splice(0, oil.all.length, ...oil.all.filter(heard));
  }
}
