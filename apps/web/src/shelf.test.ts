import { game as baccarat } from "@games/baccarat/game";
import { game as blackjack } from "@games/blackjack/game";
import { game as boxedIn } from "@games/boxed-in/game";
import { game as crimeOrDie } from "@games/crime-or-die/game";
import { game as fastPoker } from "@games/fast-poker/game";
import { game as mineOrDie } from "@games/mine-or-die/game";
import { game as moneyWheel } from "@games/money-wheel/game";
import { game as ohno } from "@games/ohno/game";
import { game as roulette } from "@games/roulette/game";
import { game as threeDice } from "@games/three-dice/game";
import { game as ticTacToe } from "@games/tic-tac-toe/game";
import { game as tinCrooks } from "@games/tin-crooks/game";
import { game as twoDice } from "@games/two-dice/game";
import { expect, it } from "vitest";
import { catalog, type Slug } from "./catalog";
import { playersShort, playersSpoken, shelf } from "./shelf";
import { solo } from "./solo";

const rules: Record<Slug, { minPlayers: number; maxPlayers: number }> = {
  "crime-or-die": crimeOrDie,
  "mine-or-die": mineOrDie,
  blackjack,
  "fast-poker": fastPoker,
  roulette,
  "tin-crooks": tinCrooks,
  "two-dice": twoDice,
  "three-dice": threeDice,
  "money-wheel": moneyWheel,
  baccarat,
  "boxed-in": boxedIn,
  ohno,
  "tic-tac-toe": ticTacToe,
};

// The home page once said 1 to 4 for Mine or Die, long after it took 20.
it.each(catalog)("$slug says how many can really play it", ({ slug, players }) => {
  expect(players).toEqual([rules[slug].minPlayers, rules[slug].maxPlayers]);
});

it("has every game on the shelf once, with the two big ones first", () => {
  const slugs = shelf.flatMap((group) => group.games.map((game) => game.slug));
  expect([...slugs].sort()).toEqual([...catalog, ...solo].map((game) => game.slug).sort());
  expect(slugs.slice(0, 2)).toEqual(["crime-or-die", "mine-or-die"]);
});

it("leaves the number of players to the corner of the box", () => {
  for (const { slug, description } of [...catalog, ...solo]) {
    expect(description, slug).not.toMatch(/players?\b/i);
  }
});

it("writes the number of players", () => {
  expect([playersShort([1, 8]), playersSpoken([1, 8])]).toEqual(["1–8", "1 to 8 players"]);
  expect([playersShort([2, 2]), playersSpoken([2, 2])]).toEqual(["2", "2 players"]);
  expect([playersShort([1, 1]), playersSpoken([1, 1])]).toEqual(["1", "1 player"]);
});
