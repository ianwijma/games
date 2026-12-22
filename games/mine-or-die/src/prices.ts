/**
 * The day's price list in the three modes (spec 3A "Price modes", d129, d130). Fixed is the pit
 * values. Random draws a factor per item and keeps a simple item from ever being worth more than a
 * complex one. Demand lowers the item sold most the day before and lets it climb back over
 * `demandNights`. All whole numbers; the only dice are the ones handed in.
 */
import type { Random } from "@games/game";
import type { ItemId } from "./items";
import { MONEY_MAX, PIT_VALUES, PRICE_STEPS, TUNING } from "./tuning";
import type { Head, Market, PriceMode } from "./types";

/** The priced items, in `PIT_VALUES` order: the order dice are drawn and ties are broken in. */
export type Priced = keyof typeof PIT_VALUES;
export const PRICED = Object.keys(PIT_VALUES) as Priced[];

/** A market that has seen nothing: no sales, every item at its normal value. */
export const emptyMarket = (): Market => ({ sold: {}, stage: {} });

/** The fixed price list: the pit values. */
export const fixedPrices = (): Head["prices"] => ({ ...PIT_VALUES });

/** The stage of a fully recovered item. */
const FULL_STAGE = 3;

/** Random: a factor in the band per item, then each step capped at the cheapest price of the step above. */
function randomPrices(random: Random): Head["prices"] {
  const span = TUNING.randomBandMax - TUNING.randomBandMin + 1;
  const prices = {} as Record<Priced, number>;
  for (const item of PRICED) {
    const factor = TUNING.randomBandMin + random.int(span);
    prices[item] = Math.max(1, Math.floor((PIT_VALUES[item] * factor + 500) / 1000));
  }
  for (let step = FULL_STAGE - 1; step >= 0; step--) {
    const above = PRICED.filter((i) => PRICE_STEPS[i] === step + 1).map((i) => prices[i]);
    const cap = Math.min(...above);
    for (const item of PRICED) {
      if (PRICE_STEPS[item] === step) prices[item] = Math.min(prices[item], cap);
    }
  }
  return prices;
}

/** Demand: `pit x (3 + stage) / 6`, so stage 0 is half the value and stage 3 the whole of it. */
function demandPrices(market: Market): Head["prices"] {
  const prices = {} as Record<Priced, number>;
  for (const item of PRICED) {
    const stage = market.stage[item] ?? FULL_STAGE;
    prices[item] = Math.max(1, Math.floor((PIT_VALUES[item] * (3 + stage) + 3) / 6));
  }
  return prices;
}

/** A day's price list for the mode. Only the random mode draws from `random`. */
export function dayPrices(mode: PriceMode, market: Market, random: Random): Head["prices"] {
  if (mode === "random") return randomPrices(random);
  if (mode === "demand") return demandPrices(market);
  return fixedPrices();
}

/** One sale of a priced item, counted in the market (capped at `MONEY_MAX`). */
export function noteSold(market: Market, item: ItemId, n: number): void {
  market.sold[item] = Math.min(MONEY_MAX, (market.sold[item] ?? 0) + n);
}

/**
 * A new day begins. In the demand mode every stage rises by 1 (to 3, which is left out), then the
 * item sold most yesterday (the first of equals, in `PIT_VALUES` order; nobody when nothing was
 * sold) falls to stage 0. Today's count starts over in every mode.
 */
export function advanceMarket(market: Market, mode: PriceMode): void {
  if (mode === "demand") {
    for (const item of PRICED) {
      const stage = market.stage[item];
      if (stage === undefined) continue;
      if (stage + 1 >= FULL_STAGE) delete market.stage[item];
      else market.stage[item] = (stage + 1) as 1 | 2;
    }
    let best: Priced | null = null;
    let most = 0;
    for (const item of PRICED) {
      const n = market.sold[item] ?? 0;
      if (n > most) {
        best = item;
        most = n;
      }
    }
    if (best !== null) market.stage[best] = 0;
  }
  market.sold = {};
}
