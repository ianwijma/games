import type { AnyGameModule } from "@games/react";
import { catalog, type Slug } from "./catalog";
import { type DevSlug, devCatalog } from "./dev-catalog";

type AnyModule = AnyGameModule;

/**
 * The registry: how to load each game in `catalog.ts`. Import this only from client components.
 * Every game has its own dynamic import, so its code lives in its own chunk. Games in
 * `dev-catalog.ts` have an optional loader: it exists under `next dev` and in PR previews only, so a release build
 * drops the import (and the game's code) altogether.
 */
const loaders: Record<Slug, () => Promise<AnyModule>> &
  Partial<Record<DevSlug, () => Promise<AnyModule>>> = {
  "boxed-in": () => import("@games/boxed-in").then((m) => m.boxedIn),
  ohno: () => import("@games/ohno").then((m) => m.ohno),
  "tic-tac-toe": () => import("@games/tic-tac-toe").then((m) => m.ticTacToe),
  ...(process.env.NEXT_PUBLIC_DEV_GAMES === "1"
    ? { "mine-or-die": () => import("@games/mine-or-die").then((m) => m.mineOrDie) }
    : {}),
};

export const games = [...catalog, ...devCatalog].flatMap((entry) => {
  const load = loaders[entry.slug];
  return load ? [{ ...entry, load }] : [];
});

export const findGame = (slug: string) => games.find((g) => g.slug === slug);
