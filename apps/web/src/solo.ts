/**
 * Games for one player, on their own device: no room and no relay. They stand on the shelf with the others, and each has a page of its own in `app/<slug>/page.tsx`, with the three files for the
 * Home Screen of a phone beside it (home-screen.ts).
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
  {
    slug: "claw-machine",
    title: "Claw machine",
    description: "Steer the claw, drop it, and collect all 24 toys on your shelf. 1 player.",
    beta: true,
  },
  {
    slug: "no-brakes",
    title: "No Brakes",
    description: "It only goes faster. Dodge the traffic, and wait as long as you dare. 1 player.",
    beta: true,
  },
  {
    slug: "slot-machine",
    title: "Slot machine",
    description: "Pull the lever, hold the right drums and fill your card. 1 player.",
    beta: true,
  },
  {
    slug: "bonk-a-cop",
    title: "Bonk a Cop",
    description: "They climb out of nine holes. Wait as long as you dare, then bonk. 1 player.",
    beta: true,
  },
  {
    slug: "uncanny",
    title: "Uncanny",
    description: "Knock every can off the shelf with as few balls as you can. 1 player.",
    beta: true,
  },
] as const;

export type SoloSlug = (typeof solo)[number]["slug"];

/** The game of a page, by its name. Never by its place in the list: that changes when another game comes in before it. */
export const soloOf = (slug: SoloSlug) =>
  solo.find((g) => g.slug === slug) as (typeof solo)[number];

export const findSolo = (slug: string) => solo.find((g) => g.slug === slug);
