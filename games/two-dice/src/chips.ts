/** Which chips lie on the cloth, and where. How they go there is in `@games/tumble/table`. Pure. */
import type { Chip } from "@games/tumble/table";
import { betSpot, onSpot } from "./cloth";
import type { Stake } from "./odds";

/** number: a chip for everybody on every field that they bet on. */
export function betChips(bets: readonly (readonly Stake[])[], own: number): Chip[] {
  const others = new Map<number, number>();
  for (const [seat, stakes] of bets.entries()) {
    if (seat === own) continue;
    for (const [field] of stakes) others.set(field, (others.get(field) ?? 0) + 1);
  }
  const nth = new Map<number, number>();
  return bets.flatMap((stakes, seat) =>
    stakes.map(([field]): Chip => {
      const n = nth.get(field) ?? 0;
      if (seat !== own) nth.set(field, n + 1);
      return {
        ...{ id: `${seat}.${field}`, seat },
        spot: betSpot(field, seat === own, n, others.get(field) ?? 1),
      };
    }),
  );
}
/** jump: everybody who is still on, and who did not lose it all just now. */
export function onChips(on: readonly boolean[], pots: readonly number[], own: number): Chip[] {
  const others = [...on.keys()].filter((s) => s !== own);
  return [...on.keys()].flatMap((seat): Chip[] =>
    // Who is off leaves a place, so nobody else moves.
    on[seat] && (pots[seat] ?? 0) > 0
      ? [
          {
            ...{ id: `${seat}`, seat },
            spot: onSpot(seat === own, others.indexOf(seat), others.length),
          },
        ]
      : [],
  );
}
