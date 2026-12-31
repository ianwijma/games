/** The games that every arcade and every casino has at least one of. */
import type { Fixture, Rule, ThingName } from "../kind";
import type { Variant } from "../variant";

/**
 * The machines somebody can play at in an arcade, a line for each game: the small one that fits everywhere, and its bigger sisters.
 * Nobody has to go from door to door for the one they want (feedback 331). The widest come first, while the walls are still free.
 */
export const PLAYED: readonly (readonly [small: ThingName, ...others: ThingName[]])[] = [
  ["derby", "horserace"],
  ["bandit"],
  ["claw", "claws", "giantclaw"],
  ["pusher", "roundpusher", "pennycarousel"],
  ["arcadegame", "racer", "racers", "moto"],
  ["hammer"],
  ["lightgun", "gunbooth"],
];
/**
 * The same for a casino (feedback 332). These stand in the pits, with a dealer. In this order three and three of them make two
 * rows of eleven metres, and that is all there is in the smallest slot hall: see `fill` in `shops/casino.ts`.
 */
export const DEALT: typeof PLAYED = [
  ["craps"],
  ["poker"],
  ["blackjack"],
  ["baccarat"],
  ["roulette", "robotroulette"],
  ["sicbo"],
];
/** And these along the walls. */
export const ALONE: typeof PLAYED = [
  ["moneywheel"],
  ["derby", "horserace"],
  ["pusher"],
  ["bandit", "slot", "slotring"],
];
export const BETS: typeof PLAYED = [...DEALT, ...ALONE];

/** One of each of these games, but only what is not there yet. */
export const one = (games: typeof PLAYED, rule: Rule): Fixture[] =>
  games.map((game) => ({ thing: game[0], rule, count: [1, 1], same: game }));
/** One of each for every so many square metres, up to so many (row 492). */
export const more = (games: typeof PLAYED, rule: Rule, per: number, most: number): Fixture[] =>
  one(games, rule).map((f) => ({ ...f, count: [1, most], per, aisle: 2 }));
/** First one of each game, while there is still room, and then what makes this place another one than the next. */
export const first = (v: Variant, games: Fixture[]): Variant => {
  const own = v.things ?? [];
  // A big one that it is known for counts too, and that needs its place before all others.
  const sure = (t: Fixture) =>
    (t.rule === "island" || t.rule === "corner") && (t.count?.[0] ?? 0) > 0;
  const big = own.flatMap((t) => {
    const same = sure(t) && games.find((g) => g.same?.includes(t.thing))?.same;
    return same ? [{ ...t, same }] : [];
  });
  const known = new Set(big.map((t) => t.thing));
  return { ...v, things: [...big, ...games, ...own.filter((t) => !known.has(t.thing))] };
};
