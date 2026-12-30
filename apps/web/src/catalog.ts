/**
 * What the static pages need to know about each game. Plain data, so server components can import
 * it without pulling any game code (not even a dynamic import: Turbopack would then preload the
 * game's client chunks on pages that import the registry). Add new games here and in games.ts.
 */
export const catalog = [
  {
    slug: "crime-or-die",
    title: "Crime or Die",
    description: "Rob a pixel city and bank the quota before nightfall. 1 to 8 players, co-op.",
    beta: true,
  },
  {
    slug: "mine-or-die",
    title: "Mine or Die",
    description: "Mine, build and feed the pit to meet the daily quota. 1 to 4 players, co-op.",
  },
  {
    slug: "blackjack",
    title: "Blackjack",
    description: "Break the bank of one dealer after the other. 1 to 5 players, together.",
    beta: true,
  },
  {
    slug: "fast-poker",
    title: "Fast poker",
    description: "Everybody chooses at once, under a cup. Read your friends. 1 to 8 players.",
    beta: true,
  },
  {
    slug: "roulette",
    title: "Roulette",
    description: "Ten spins, one wheel, and numbers that get your name. 1 to 20 players.",
    beta: true,
  },
  {
    slug: "tin-crooks",
    title: "Tin Crooks",
    description: "Six wind-up crooks run to the car. Bet, wind, or throw bananas. 1 to 20 players.",
    beta: true,
  },
  {
    slug: "two-dice",
    title: "Two Dice",
    description: "One of you throws, and the whole table wins or loses. 1 to 20 players.",
    beta: true,
  },
  {
    slug: "three-dice",
    title: "Three Dice",
    description: "They lie under the dome, and nobody knows what. 1 to 20 players.",
    beta: true,
  },
  {
    slug: "money-wheel",
    title: "The Money Wheel",
    description: "One wheel, redder with every swing. How long do you stay on? 1 to 20 players.",
    beta: true,
  },
  {
    slug: "baccarat",
    title: "Baccarat",
    description: "Bend a card open with your thumb. Closest to 9 wins. 1 to 20 players.",
    beta: true,
  },
  {
    slug: "boxed-in",
    title: "Boxed In",
    description: "Drop in, loot up and be the last token standing. 2 to 20 players.",
  },
  {
    slug: "ohno",
    title: "Ohno!",
    description: "Match the colour or the figure and empty your hand first. 2 to 12 players.",
  },
  {
    slug: "tic-tac-toe",
    title: "Tic-tac-toe",
    description: "Three in a row wins. Two players, optional turn timer.",
  },
] as const satisfies readonly Entry[];

interface Entry {
  slug: string;
  title: string;
  description: string;
  /** It is still being made, and its box says so. */
  beta?: boolean;
}

export type Slug = (typeof catalog)[number]["slug"];

export const isBeta = (entry: Entry): boolean => entry.beta === true;

export const findCatalogEntry = (slug: string) => catalog.find((g) => g.slug === slug);
