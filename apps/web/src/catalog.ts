/**
 * What the static pages need to know about each game. Plain data, so server components can import
 * it without pulling any game code (not even a dynamic import: Turbopack would then preload the
 * game's client chunks on pages that import the registry). Add new games here and in games.ts.
 */
export const catalog = [
  {
    slug: "crime-or-die",
    title: "Crime or Die",
    // \u2011 is a hyphen that keeps "Co-op" on one line.
    description: "Rob a pixel city and bank the quota before nightfall. Co\u2011op.",
    players: [1, 8],
    group: "full",
  },
  {
    slug: "mine-or-die",
    title: "Mine or Die",
    description: "Mine, build and feed the pit to meet the daily quota. Co\u2011op.",
    players: [1, 20],
    group: "full",
  },
  {
    slug: "blackjack",
    title: "Blackjack",
    description: "Break the bank of one dealer after the other, together.",
    players: [1, 5],
    group: "casino",
  },
  {
    slug: "fast-poker",
    title: "Fast poker",
    description: "Everybody chooses at once, under a cup. Read your friends.",
    players: [1, 8],
    group: "casino",
  },
  {
    slug: "roulette",
    title: "Roulette",
    description: "Ten spins, one wheel, and numbers that get your name.",
    players: [1, 20],
    group: "casino",
  },
  {
    slug: "tin-crooks",
    title: "Tin Crooks",
    description: "Six wind-up crooks run to the car. Bet, wind, or throw bananas.",
    players: [1, 20],
    group: "casino",
  },
  {
    slug: "two-dice",
    title: "Two Dice",
    description: "One of you throws, and the whole table wins or loses.",
    players: [1, 20],
    group: "casino",
  },
  {
    slug: "three-dice",
    title: "Three Dice",
    description: "They lie under the dome, and nobody knows what.",
    players: [1, 20],
    group: "casino",
  },
  {
    slug: "money-wheel",
    title: "The Money Wheel",
    description: "One wheel, redder with every swing. How long do you stay on?",
    players: [1, 20],
    group: "casino",
  },
  {
    slug: "baccarat",
    title: "Baccarat",
    description: "Bend a card open with your thumb. Closest to 9 wins.",
    players: [1, 20],
    group: "casino",
  },
  {
    slug: "boxed-in",
    title: "Boxed In",
    description: "Drop in, loot up and be the last token standing.",
    players: [1, 20],
    group: "full",
  },
  {
    slug: "ohno",
    title: "Ohno!",
    description: "Match the colour or the figure and empty your hand first.",
    players: [2, 12],
    group: "cards",
  },
  {
    slug: "tic-tac-toe",
    title: "Tic-tac-toe",
    description: "Three in a row wins. Optional turn timer.",
    players: [2, 2],
    group: "cards",
  },
] as const satisfies readonly Entry[];

/** The part of the home page a game stands in. Their names and their order are in shelf.ts. */
export type Group = "full" | "cards" | "casino" | "arcade";

/** The fewest and the most. */
export type Players = readonly [least: number, most: number];

interface Entry {
  slug: string;
  title: string;
  /** Short, and without the number of players: that is in the corner of the box. */
  description: string;
  /** The same as `minPlayers` and `maxPlayers` of the game (shelf.test.ts). */
  players: Players;
  group: Group;
}

export type Slug = (typeof catalog)[number]["slug"];

export const findCatalogEntry = (slug: string) => catalog.find((g) => g.slug === slug);
