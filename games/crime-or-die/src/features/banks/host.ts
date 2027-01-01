/** They brought their cash to a teller, or to the pig of a safehouse. */
import type { Handlers } from "../../room/handler";

/** Metres from the middle of a bank to somebody at one of its tellers. */
const NEAR = 60;

export const BANKS = {
  bank(host, v) {
    const { hero } = v;
    // Where its tellers are only the pages know. Inside of something, and close to a bank, it has to be.
    const near = host.city.islands.some(({ places }) =>
      places.some((p) => p.kind === "bank" && Math.hypot(p.x - hero.x, p.y - hero.y) < NEAR),
    );
    if ((v.shop !== 0 && near) || host.denOf(v)) host.tellers.push(v.id);
  },
} satisfies Partial<Handlers>;
