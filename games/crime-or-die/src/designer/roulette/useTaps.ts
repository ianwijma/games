/** Your own chips lie on the cloth at once, and the owner's device says a moment later whether they really do. */
import { useEffect, useState } from "react";
import type { Stake } from "../../casino/boardview";
import { alike, heap } from "./words";

/** Milliseconds that the owner's device has to answer, before the page believes the table again. */
export const ANSWERS = 1800;
/** And so long it stays as they tapped it when the table says the same: an older answer may still be on its way. */
const QUIET = 500;

/** `mine`: what the table says. `open`: they can bet now. */
export function useTaps(mine: readonly Stake[], open: boolean) {
  const [own, setOwn] = useState<{ taps: Stake[]; waits: boolean }>({ taps: [], waits: false });
  const { taps, waits } = own;
  const same = alike(heap(taps), mine);
  // biome-ignore lint/correctness/useExhaustiveDependencies: with every tap they have as long again
  useEffect(() => {
    if (!waits) return;
    const timer = setTimeout(() => setOwn((o) => ({ ...o, waits: false })), same ? QUIET : ANSWERS);
    return () => clearTimeout(timer);
  }, [taps, waits, same]);
  const shown = waits && open ? heap(taps) : [...mine];
  // After a reload nobody knows which chips it were.
  const known = alike(heap(taps), shown);
  return {
    shown,
    /** One chip after the other, as they put them down. */
    taps: known ? taps : [],
    put(stake: Stake) {
      setOwn((o) => {
        const before = o.waits || alike(heap(o.taps), mine) ? o.taps : [...mine];
        return { taps: [...before, stake], waits: true };
      });
    },
    /** The last one comes back. */
    back() {
      if (known && taps.length > 0) setOwn({ taps: taps.slice(0, -1), waits: true });
    },
  };
}
