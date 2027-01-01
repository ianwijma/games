/** Oil on the sea, on a page. It gets wider and burns on here by itself, but the owner's device says where it lies and what burns. */
import { STEP } from "../../drive/car";
import type { Patch } from "../../play/slick";
import type { PageTown } from "../../room/pagetown";
import type { NearOil } from "../../room/wire/near";
import { Oil } from "./rules";

/** Seconds without a word about a patch of oil, and then it is not there any more. They hear of each every three. */
const FORGETS_OIL = 9;

export class OilOnPage extends Oil {
  declare protected readonly town: PageTown;
  /** When this page heard of each patch of oil last. A break needs no more than that: what nobody tells of is gone by itself. */
  private readonly oiled = new WeakMap<Patch, number>();

  /** It gets wider and burns on. Where the fire goes comes in. */
  follows() {
    this.step(STEP, false);
  }
  hears(news: readonly NearOil[]) {
    const { all, town } = this;
    for (const { id, ...own } of news) {
      const old = all.find((p) => p.id === id);
      const patch: Patch = old ?? { id, stamp: 0, by: null, ...own };
      // Nothing jumps because a message was a bit late.
      const lit = own.lit < 0 ? own.lit : Math.max(patch.lit, own.lit);
      if (old) Object.assign(old, { ...own, lit, old: Math.max(old.old, own.old) });
      else all.push(patch);
      this.oiled.set(patch, town.now);
    }
    const heard = (p: Patch) => town.now - (this.oiled.get(p) ?? 0) < FORGETS_OIL;
    if (!all.every(heard)) all.splice(0, all.length, ...all.filter(heard));
  }
}
