/**
 * Games for one player, on their own device: no room, no lobby and no relay. They stand on the shelf
 * with the others, and each has a page of its own in `app/<slug>/page.tsx`.
 *
 * Not in catalog.ts: that list is also what a release lets the relay accept (scripts/game-ids.mjs).
 */
export const solo = [
  {
    slug: "coin-pusher",
    title: "Coin pusher",
    description: "Pick your moment, light the lamps and push a card over the edge. 1 player.",
    /** It is still being made, and its box says so. */
    beta: true,
  },
] as const;

export type SoloSlug = (typeof solo)[number]["slug"];

/** For the page of a solo game. */
export const findSolo = (slug: SoloSlug) => solo.find((g) => g.slug === slug);
