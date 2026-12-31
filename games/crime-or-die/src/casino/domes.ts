/** The three ways to play with three dice under a dome, and which of them a house has. What they have in common is in `dome.ts`. Pure. */
import type { DomeWay } from "./dome";
import { Liar } from "./domeliar";
import { OpenUp } from "./domeopen";
import { Streak } from "./domestreak";
import { levelOf } from "./house";
import type { Maker, Shop } from "./maker";
import type { DomeTableView } from "./table";

/** From a back room to a grand casino. */
export const domeIn = (shop: Shop): DomeWay =>
  (["liar", "streak", "open", "open"] as const)[levelOf(shop) ?? 0];
const DOMES = { liar: Liar, streak: Streak, open: OpenUp } as const;
export const makesDice: Maker<DomeTableView> = ({ house, rng, shop }) =>
  new DOMES[domeIn(shop)](house, rng);
