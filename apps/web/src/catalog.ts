/**
 * What the static pages need to know about each game. Plain data, so server components can import
 * it without pulling any game code (not even a dynamic import: Turbopack would then preload the
 * game's client chunks on pages that import the registry). Add new games here and in games.ts.
 */
export const catalog = [
  {
    slug: "mine-or-die",
    title: "Mine or Die",
    description: "Mine, build and feed the pit to meet the daily quota. 1 to 4 players, co-op.",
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
] as const;

export type Slug = (typeof catalog)[number]["slug"];

export const findCatalogEntry = (slug: string) => catalog.find((g) => g.slug === slug);
