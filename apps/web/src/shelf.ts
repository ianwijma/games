/** The home page: which games stand together, and in which order. */
import { catalog, type Group, type Players } from "./catalog";
import { solo } from "./solo";

const ONE: Players = [1, 1];

const games = [
  ...catalog,
  ...solo.map((game) => ({ ...game, players: ONE, group: "arcade" as const })),
];

const TITLES: readonly (readonly [Group, string])[] = [
  ["full", "Full games"],
  ["cards", "Cards and boards"],
  ["casino", "Casino"],
  ["arcade", "Arcade"],
];

/** From the top of the page down. Inside a group the games keep the order of their list. */
export const shelf = TITLES.map(([id, title]) => ({
  id,
  title,
  games: games.filter((game) => game.group === id),
}));

/** In the corner of a box: "1–8", or "2" when it is always the same number. */
export const playersShort = ([least, most]: Players): string =>
  least === most ? `${least}` : `${least}–${most}`;

/** The same for who hears the page: "1 to 8 players". */
export const playersSpoken = ([least, most]: Players): string => {
  const count = least === most ? `${least}` : `${least} to ${most}`;
  return `${count} ${most === 1 ? "player" : "players"}`;
};
