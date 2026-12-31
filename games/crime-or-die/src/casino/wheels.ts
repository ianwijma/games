/** The two ways to play at a money wheel, and which of them a house has. What they have in common is in `wheel.ts`. Pure. */
import { levelOf } from "./house";
import type { Maker, Shop } from "./maker";
import type { WheelTableView } from "./table";
import type { WheelWay } from "./wheel";
import { FiveColours } from "./wheelcolours";
import { StayOn } from "./wheelstay";

/** In a real casino you stay on for more, and elsewhere you bet on a colour. */
export const wheelIn = (shop: Shop): WheelWay => ((levelOf(shop) ?? 0) >= 2 ? "stay" : "colours");
export const makesMoneywheel: Maker<WheelTableView> = ({ house, rng, shop }) =>
  wheelIn(shop) === "colours"
    ? new FiveColours(house, rng)
    : new StayOn(house, rng, levelOf(shop) === 3 ? "grand" : "casino");
