import type { AnyGameModule } from "@games/react";
import { catalog, type Slug } from "./catalog";

type AnyModule = AnyGameModule;

/**
 * The registry: how to load each game in `catalog.ts`. Import this only from client components.
 * Every game has its own dynamic import, so its code lives in its own chunk.
 */
const loaders: Record<Slug, () => Promise<AnyModule>> = {
  "crime-or-die": () => import("@games/crime-or-die/room").then((m) => m.crimeOrDie),
  "mine-or-die": () => import("@games/mine-or-die").then((m) => m.mineOrDie),
  blackjack: () => import("@games/blackjack").then((m) => m.blackjack),
  "fast-poker": () => import("@games/fast-poker").then((m) => m.fastPoker),
  roulette: () => import("@games/roulette").then((m) => m.roulette),
  "tin-crooks": () => import("@games/tin-crooks").then((m) => m.tinCrooks),
  "two-dice": () => import("@games/two-dice").then((m) => m.twoDice),
  "three-dice": () => import("@games/three-dice").then((m) => m.threeDice),
  "money-wheel": () => import("@games/money-wheel").then((m) => m.moneyWheel),
  baccarat: () => import("@games/baccarat").then((m) => m.baccarat),
  "boxed-in": () => import("@games/boxed-in").then((m) => m.boxedIn),
  ohno: () => import("@games/ohno").then((m) => m.ohno),
  "tic-tac-toe": () => import("@games/tic-tac-toe").then((m) => m.ticTacToe),
};

export const games = catalog.map((entry) => ({ ...entry, load: loaders[entry.slug] }));

export const findGame = (slug: string) => games.find((g) => g.slug === slug);
